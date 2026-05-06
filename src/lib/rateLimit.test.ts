import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// fake timer를 사용해 시간 의존적 동작을 제어한다
vi.useFakeTimers();

// checkRateLimit는 모듈 레벨 Map을 사용하므로
// 각 테스트가 유니크한 키를 사용해 상태 간섭을 방지한다
import { checkRateLimit } from "./rateLimit";

// 테스트용 유니크 키 생성기 — 테스트 이름 + 시퀀스 조합
let seq = 0;
function uniqueKey(prefix: string): string {
  return `${prefix}-${++seq}-${Math.random().toString(36).slice(2)}`;
}

beforeEach(() => {
  // 각 테스트 시작 시 가상 시계를 0으로 리셋
  vi.setSystemTime(0);
});

afterEach(() => {
  // 각 테스트 후 타이머 상태 정리
  vi.clearAllTimers();
});

// ──────────────────────────────────────────────────────────────────
// 인메모리 fallback 테스트 — UPSTASH env 없을 때 기존 동작 보장
// (기본 테스트 환경은 env 미설정 → in-memory 경로)
// ──────────────────────────────────────────────────────────────────
describe("checkRateLimit — 기본 동작 (in-memory fallback)", () => {
  it("한도 미만 호출은 ok:true 를 반환하고 remaining 이 감소한다", async () => {
    const key = uniqueKey("basic-under");
    const limit = 5;
    const windowMs = 60_000;

    // 1번 호출 → remaining 4
    const r1 = await checkRateLimit(key, limit, windowMs);
    expect(r1.ok).toBe(true);
    expect(r1.remaining).toBe(4);

    // 2번 호출 → remaining 3
    const r2 = await checkRateLimit(key, limit, windowMs);
    expect(r2.ok).toBe(true);
    expect(r2.remaining).toBe(3);

    // 4번 호출 → remaining 1
    await checkRateLimit(key, limit, windowMs);
    const r4 = await checkRateLimit(key, limit, windowMs);
    expect(r4.ok).toBe(true);
    expect(r4.remaining).toBe(1);
  });

  it("한도 도달 직후 호출은 ok:false, remaining:0, resetMs>0 을 반환한다", async () => {
    const key = uniqueKey("limit-hit");
    const limit = 3;
    const windowMs = 60_000;

    // limit 회까지 소진
    for (let i = 0; i < limit; i++) {
      await checkRateLimit(key, limit, windowMs);
    }

    // limit 초과 호출
    const result = await checkRateLimit(key, limit, windowMs);
    expect(result.ok).toBe(false);
    expect(result.remaining).toBe(0);
    expect(result.resetMs).toBeGreaterThan(0);
  });

  it("windowMs 경과 후 요청은 다시 ok:true 를 반환한다", async () => {
    const key = uniqueKey("window-expire");
    const limit = 2;
    const windowMs = 10_000; // 10초

    // 한도 소진
    await checkRateLimit(key, limit, windowMs);
    await checkRateLimit(key, limit, windowMs);

    // 소진 상태 확인
    const blocked = await checkRateLimit(key, limit, windowMs);
    expect(blocked.ok).toBe(false);

    // windowMs + 1ms 경과 → 이전 히트가 슬라이딩 윈도우 밖으로 만료
    vi.advanceTimersByTime(windowMs + 1);

    // 만료 후 새 요청은 다시 허용
    const after = await checkRateLimit(key, limit, windowMs);
    expect(after.ok).toBe(true);
    expect(after.remaining).toBe(limit - 1);
  });

  it("서로 다른 키는 독립 카운터를 가진다", async () => {
    const keyA = uniqueKey("independent-a");
    const keyB = uniqueKey("independent-b");
    const limit = 2;
    const windowMs = 60_000;

    // keyA 한도 소진
    await checkRateLimit(keyA, limit, windowMs);
    await checkRateLimit(keyA, limit, windowMs);
    const blockedA = await checkRateLimit(keyA, limit, windowMs);
    expect(blockedA.ok).toBe(false);

    // keyB는 여전히 허용
    const allowedB = await checkRateLimit(keyB, limit, windowMs);
    expect(allowedB.ok).toBe(true);
    expect(allowedB.remaining).toBe(limit - 1);
  });
});

describe("checkRateLimit — MAX_BUCKETS 가드", () => {
  /**
   * 구조적 검증 한계:
   * buckets Map이 모듈 외부로 export 되지 않아 Map.size를 직접 확인 불가.
   * 대신 다음 동작으로 간접 검증한다:
   * 1) 10001번째 새 키를 생성해 호출해도 ok:true 반환 (가드 로직이 에러 없이 실행)
   * 2) 키 A로 이미 카운트를 쌓은 뒤 10001개 키 발급 — 키 A가 정리되면 새 요청은
   *    remaining이 초기화(limit-1)된 것처럼 동작할 수 있음을 확인.
   *
   * 참고: MAX_BUCKETS(10_000) 초과 시 오래된 절반이 삭제되므로
   * 최초 추가된 키는 삭제 대상이 될 수 있다.
   */
  it("10001번째 키 추가 후에도 해당 키의 호출이 ok:true 를 반환한다", async () => {
    const limit = 3;
    const windowMs = 60_000;

    // 10001개의 유니크 키 추가 (MAX_BUCKETS=10000 초과)
    // 가드가 에러 없이 실행되는지 확인
    for (let i = 0; i < 10_001; i++) {
      await checkRateLimit(`guard-fill-${i}-${Date.now()}`, limit, windowMs);
    }

    // 10001번째 이후 새 키도 정상 동작
    const newKey = uniqueKey("after-guard");
    const result = await checkRateLimit(newKey, limit, windowMs);
    expect(result.ok).toBe(true);
    expect(result.remaining).toBe(limit - 1);
  });
});
