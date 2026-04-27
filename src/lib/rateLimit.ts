// src/lib/rateLimit.ts
// 인메모리 슬라이딩 윈도우 rate limiter — SECURITY_NOTES §3.1
// Edge runtime 호환: 순수 JS(Map)만 사용, Node API 없음
// M3+에서 @upstash/ratelimit + Upstash Redis로 교체 예정 (멀티 인스턴스 대응)

/** checkRateLimit 반환 타입 */
export type RateLimitResult = {
  ok: boolean;
  remaining: number;
  /** 다음 요청 가능까지 남은 밀리초 (ok=false 시 의미 있음) */
  resetMs: number;
};

/**
 * 슬라이딩 윈도우 카운터
 * key별로 최근 히트 timestamp 배열을 유지하며, windowMs 이전 항목을 자동 만료
 */
const buckets = new Map<string, number[]>();

/** Map 최대 키 수 — 초과 시 가장 오래된 절반 정리 */
const MAX_BUCKETS = 10_000;

/**
 * @param key      식별 키 (IP, IP+email 합성 등)
 * @param limit    윈도우 내 허용 최대 요청 수
 * @param windowMs 윈도우 크기 (밀리초)
 */
export function checkRateLimit(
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
