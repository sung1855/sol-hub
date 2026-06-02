// src/lib/rateLimit.ts
// 슬라이딩 윈도우 rate limiter
// 환경변수 UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN 둘 다 설정 시
// → Upstash Redis 분산 rate limit (멀티 인스턴스 공유 카운터)
// 미설정 시 → 인메모리 슬라이딩 윈도우 (단일 인스턴스 fallback)
// SECURITY_NOTES §3.1, ADR-0017

import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

/** checkRateLimit 반환 타입 */
export type RateLimitResult = {
  ok: boolean;
  remaining: number;
  /** 다음 요청 가능까지 남은 밀리초 (ok=false 시 의미 있음) */
  resetMs: number;
};

// ──────────────────────────────────────────
// Upstash 드라이버 상태
// 두 환경변수가 모두 있어야 Upstash 활성화.
// 하나만 있으면 안전하게 in-memory fallback.
//
// 주의: 환경변수 체크 및 Redis/Ratelimit 인스턴스 초기화는
// checkRateLimit() 첫 호출 시점에 lazy하게 수행한다.
// 이유: 모듈 로드 시점에 env가 확정되지 않는 테스트 환경 대응 + 초기화 실패 격리.
// ──────────────────────────────────────────

// lazy 초기화 결과 캐시
let _redis: Redis | null | undefined; // undefined = 미초기화
// (limit, windowMs) 조합별 Ratelimit 인스턴스 캐시 — 중복 생성 방지
const limiterCache = new Map<string, Ratelimit>();

/**
 * Upstash Redis 클라이언트를 lazy하게 초기화하고 반환한다.
 * 환경변수가 미설정이거나 하나만 있으면 null을 반환한다 (in-memory fallback 신호).
 */
function getRedis(): Redis | null {
  if (_redis !== undefined) return _redis;

  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (url && token) {
    _redis = new Redis({ url, token });
  } else {
    // 환경변수 미설정 또는 하나만 있는 경우 → in-memory fallback
    _redis = null;
  }
  return _redis;
}

/**
 * Upstash Ratelimit 인스턴스를 (limit, windowMs) 단위로 1회 생성 후 재사용한다.
 * windowMs를 초 단위로 변환해 slidingWindow에 전달한다.
 */
function getUpstashLimiter(redis: Redis, limit: number, windowMs: number): Ratelimit {
  const cacheKey = `${limit}:${windowMs}`;
  const cached = limiterCache.get(cacheKey);
  if (cached) return cached;

  const windowSeconds = Math.ceil(windowMs / 1000);
  const limiter = new Ratelimit({
    redis,
    // sol-hub 전용 prefix — 동일 Redis 인스턴스의 다른 앱과 키 충돌 방지
    prefix: "sol-hub:rl",
    limiter: Ratelimit.slidingWindow(limit, `${windowSeconds}s`),
  });

  limiterCache.set(cacheKey, limiter);
  return limiter;
}

// ──────────────────────────────────────────
// 인메모리 드라이버
// Edge runtime 호환: 순수 JS(Map)만 사용, Node API 없음
// ──────────────────────────────────────────

/**
 * 슬라이딩 윈도우 카운터
 * key별로 최근 히트 timestamp 배열을 유지하며, windowMs 이전 항목을 자동 만료
 */
const buckets = new Map<string, number[]>();

/** Map 최대 키 수 — 초과 시 가장 오래된 절반 정리 */
const MAX_BUCKETS = 10_000;

/**
 * 인메모리 슬라이딩 윈도우 — 카운터를 증가시키지 않고 현재 상태만 확인한다(peek).
 * 정상 사용자가 자주 로그인해도 카운터에 영향이 없도록, 호출부가 성공 분기에서
 * 사전 확인용으로 사용한다.
 */
function peekInMemory(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  const cutoff = now - windowMs;
  const arr = (buckets.get(key) ?? []).filter((t) => t > cutoff);
  if (arr.length >= limit) {
    const oldest = arr[0];
    return { ok: false, remaining: 0, resetMs: oldest + windowMs - now };
  }
  return { ok: true, remaining: limit - arr.length, resetMs: windowMs };
}

/**
 * 인메모리 슬라이딩 윈도우로 rate limit을 확인한다.
 * @param key      식별 키 (IP, IP+email 합성 등)
 * @param limit    윈도우 내 허용 최대 요청 수
 * @param windowMs 윈도우 크기 (밀리초)
 */
function checkInMemory(
  key: string,
  limit: number,
  windowMs: number
): RateLimitResult {
  const now = Date.now();
  const cutoff = now - windowMs;

  // 윈도우 밖 항목 제거 (자동 만료)
  const arr = (buckets.get(key) ?? []).filter((t) => t > cutoff);

  if (arr.length >= limit) {
    // 가장 오래된 히트가 만료될 때까지 대기 시간
    const oldest = arr[0];
    return { ok: false, remaining: 0, resetMs: oldest + windowMs - now };
  }

  // 현재 요청 기록
  arr.push(now);
  buckets.set(key, arr);

  // Map size 가드 — 비정상적 키 증가 방어 (예: IP 스푸핑 다량 유입)
  // 1만 키 초과 시 가장 오래된 히트를 가진 키부터 절반 정리
  if (buckets.size > MAX_BUCKETS) {
    const entries = Array.from(buckets.entries())
      .map(([k, v]) => [k, v[0] ?? 0] as const)
      .sort((a, b) => a[1] - b[1]);
    for (let i = 0; i < entries.length / 2; i++) {
      buckets.delete(entries[i][0]);
    }
  }

  return { ok: true, remaining: limit - arr.length, resetMs: windowMs };
}

// ──────────────────────────────────────────
// 공개 인터페이스
// ──────────────────────────────────────────

/**
 * 슬라이딩 윈도우 rate limit 확인.
 * Upstash env 설정 시 분산 Redis 어댑터를 사용하고,
 * 미설정 시 인메모리 fallback으로 동작한다.
 *
 * Breaking change (ADR-0017): 동기 → 비동기 시그니처.
 * 호출부는 반드시 await를 사용해야 한다.
 *
 * @param key      식별 키 (IP, IP+email 합성 등)
 * @param limit    윈도우 내 허용 최대 요청 수
 * @param windowMs 윈도우 크기 (밀리초)
 */
export async function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): Promise<RateLimitResult> {
  // Upstash 드라이버 (lazy 초기화 — 첫 호출 시 env 읽음)
  const redis = getRedis();
  if (redis !== null) {
    const limiter = getUpstashLimiter(redis, limit, windowMs);
    const result = await limiter.limit(key);
    return {
      ok: result.success,
      remaining: result.remaining,
      // result.reset은 Unix 밀리초 — 현재 시각까지의 차이가 남은 대기 시간
      resetMs: Math.max(0, result.reset - Date.now()),
    };
  }

  // 인메모리 fallback
  return checkInMemory(key, limit, windowMs);
}

/**
 * rate limit "조회만" — 카운터를 증가시키지 않고 현재 한도 초과 여부만 반환한다.
 * Upstash 환경에서는 정확한 peek API가 없어 동일 키의 최근 상태를 추정할 수 없으므로,
 * fallback으로 항상 ok=true를 반환한다(보수적 — 실제 차단은 실패 분기의 consume에 위임).
 *
 * 사용 시점: 정상 사용자의 성공 경로에서 차단 여부만 확인하고, 실제 카운터 증가는
 * 실패 분기에서만 발생시켜 정상 로그인이 카운터를 소진하지 않도록 한다.
 */
export async function peekRateLimit(
  key: string,
  limit: number,
  windowMs: number
): Promise<RateLimitResult> {
  const redis = getRedis();
  if (redis !== null) {
    // Upstash Ratelimit은 increment 없는 peek API 미제공.
    // 안전한 fallback: 보수적으로 항상 통과(consume 단계에서 실제 차단).
    return { ok: true, remaining: limit, resetMs: windowMs };
  }
  return peekInMemory(key, limit, windowMs);
}
