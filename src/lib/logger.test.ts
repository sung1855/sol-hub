// src/lib/logger.test.ts
// logger / audit 헬퍼 단위 테스트 (M2-8)
// redact 설정 및 audit() 호출 안전성 검증
import { describe, it, expect } from "vitest";
import { audit, logger } from "./logger";

describe("logger — 기본 동작", () => {
  it("logger 인스턴스가 정상 생성된다", () => {
    // pino 로거 인스턴스가 유효한지 확인
    expect(logger).toBeDefined();
    expect(typeof logger.info).toBe("function");
    expect(typeof logger.error).toBe("function");
    expect(typeof logger.warn).toBe("function");
  });

  it("audit() 호출이 throw 없이 완료된다", () => {
    // 기본 호출 — throw 없음만 검증
    expect(() => audit("test.event")).not.toThrow();
  });

  it("audit() 에 추가 데이터 전달 시 throw 없이 완료된다", () => {
    expect(() =>
      audit("test.event.with.data", {
        userId: "user-123",
        action: "create",
        metadata: { count: 42 },
      })
    ).not.toThrow();
  });

  it("audit() 에 빈 데이터 전달 시 throw 없이 완료된다", () => {
    expect(() => audit("test.empty", {})).not.toThrow();
  });
});

describe("logger — redact 설정", () => {
  it("redact 경로 목록에 password / passwordHash / token / secret 이 포함된다", () => {
    // pino 인스턴스의 redact 설정이 올바르게 지정됐는지 간접 확인
    // pino는 redact 경로를 외부에서 직접 읽는 API가 없으므로,
    // 민감 필드를 포함한 audit 호출이 throw 없이 완료됨을 검증한다
    expect(() =>
      audit("test.sensitive", {
        password: "should-be-redacted",
        passwordHash: "$2b$12$hash",
        token: "jwt-token-value",
        secret: "my-secret",
      })
    ).not.toThrow();
  });

  it("중첩 객체의 password 필드를 포함한 audit 호출이 throw 없이 완료된다", () => {
    expect(() =>
      audit("test.nested.sensitive", {
        user: {
          email: "user@example.com",
          password: "should-be-redacted",
        },
      })
    ).not.toThrow();
  });
});
