// src/lib/rateLimit.upstash.test.ts
// Upstash 드라이버 분기 단위 테스트
// @upstash/ratelimit + @upstash/redis 를 mock해 실제 Redis 없이 검증한다.
// ADR-0017

import { describe, it, expect, vi, beforeEach } from "vitest";

// ──────────────────────────────────────────────────────────────────
// 모듈 최상단 mock 선언 — vi.mock 은 hoisting 되어 import 보다 먼저 실행된다.
// 테스트 파일 전체에서 @upstash/* 는 이 mock 구현체로 대체된다.
// ──────────────────────────────────────────────────────────────────

// mock limit 함수를 테스트 간 공유할 수 있도록 모듈 스코프에 정의
const mockLimitFn = vi.fn();

vi.mock("@upstash/ratelimit", () => {
  // Ratelimit 클래스 mock — new Ratelimit({...}) → { limit: mockLimitFn }
  class MockRatelimit {
    limit: typeof mockLimitFn;
    constructor() {
      this.limit = mockLimitFn;
    }
    // slidingWindow static 메서드 — 생성자 인자 검증 없이 stub 반환
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    static slidingWindow(limit: number, window: string) {
      return "slidingWindow-stub";
    }
  }
  return { Ratelimit: MockRatelimit };
});

vi.mock("@upstash/redis", () => {
  // Redis 클래스 mock — new Redis({...}) → 빈 객체 (실제 네트워크 호출 없음)
  class MockRedis {
    constructor(opts: { url: string; token: string }) {
      // 생성 성공만 확인 (opts 사용 안 함 — mock 전용 stub)
      void opts;
    }
  }
  return { Redis: MockRedis };
});

// ──────────────────────────────────────────────────────────────────
// 환경변수 주입 — vi.mock 호이스팅 이후, import 이전에 실행된다
// process.env를 직접 설정하면 rateLimit.ts 의 getRedis() lazy 초기화 시 참조됨
// ──────────────────────────────────────────────────────────────────
process.env.UPSTASH_REDIS_REST_URL = "https://test.upstash.io";
process.env.UPSTASH_REDIS_REST_TOKEN = "test-token";

// mock + env 설정 후 대상 모듈 임포트
import { checkRateLimit } from "./rateLimit";

beforeEach(() => {
  // 각 테스트 전 mock 호출 기록 초기화
  mockLimitFn.mockReset();
});

describe("checkRateLimit — Upstash 드라이버 (env 설정 시)", () => {
  it("성공 응답을 올바르게 매핑한다 (ok:true)", async () => {
    // Upstash limit 함수가 성공 응답을 반환하도록 설정
    const futureReset = Date.now() + 60_000;
    mockLimitFn.mockResolvedValueOnce({
      success: true,
      remaining: 9,
      reset: futureReset,
    });

    const result = await checkRateLimit("test-key", 10, 60_000);

    expect(result.ok).toBe(true);
    expect(result.remaining).toBe(9);
    // resetMs = result.reset - Date.now() ≈ 60_000ms
    expect(result.resetMs).toBeGreaterThan(0);
    expect(result.resetMs).toBeLessThanOrEqual(60_000);
    // mock 함수가 올바른 키로 호출됐는지 확인
    expect(mockLimitFn).toHaveBeenCalledWith("test-key");
    expect(mockLimitFn).toHaveBeenCalledTimes(1);
  });

  it("초과 응답을 올바르게 매핑한다 (ok:false)", async () => {
    // Upstash limit 함수가 초과(차단) 응답을 반환하도록 설정
    const futureReset = Date.now() + 30_000;
    mockLimitFn.mockResolvedValueOnce({
      success: false,
      remaining: 0,
      reset: futureReset,
    });

    const result = await checkRateLimit("blocked-key", 5, 30_000);

    expect(result.ok).toBe(false);
    expect(result.remaining).toBe(0);
    expect(result.resetMs).toBeGreaterThan(0);
    expect(result.resetMs).toBeLessThanOrEqual(30_000);
  });

  it("연속 호출 시 limit 함수가 매번 호출된다", async () => {
    // 동일 (limit, windowMs) 조합의 인스턴스를 재사용하므로
    // 두 번 호출 시 mockLimitFn 이 2회 호출돼야 한다
    mockLimitFn.mockResolvedValue({
      success: true,
      remaining: 8,
      reset: Date.now() + 60_000,
    });

    await checkRateLimit("key-a", 10, 60_000);
    await checkRateLimit("key-b", 10, 60_000);

    expect(mockLimitFn).toHaveBeenCalledTimes(2);
  });
});
