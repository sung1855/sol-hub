// src/lib/uploadCleanup.test.ts
// deleteUploadFile 단위 테스트 — getImageStorage mock 사용 (ADR-0015 갱신)
import { describe, it, expect, vi, beforeEach } from "vitest";

// getImageStorage를 mock — 실제 fs 접근 없이 delete 동작만 검증
const mockDelete = vi.fn().mockResolvedValue(undefined);
vi.mock("@/lib/storage", () => ({
  getImageStorage: vi.fn(() => ({ delete: mockDelete })),
}));

// logger mock — vi.mock 팩토리 내에서 함수를 직접 생성해 hoisting 문제 방지
vi.mock("@/lib/logger", () => ({
  audit: vi.fn(),
  logger: {
    error: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    debug: vi.fn(),
  },
}));

import { deleteUploadFile } from "./uploadCleanup";
// mock 모듈에서 직접 import — vi.fn() 인스턴스 참조
import { audit, logger } from "@/lib/logger";

// 유효한 UUID v4 형식 (소문자 16진수 + 하이픈, 36자)
const VALID_UUID = "550e8400-e29b-41d4-a716-446655440000";
const VALID_URL = `/uploads/${VALID_UUID}.png`;

// mock 함수 타입 단언
const mockAudit = audit as ReturnType<typeof vi.fn>;
const mockLoggerError = logger.error as ReturnType<typeof vi.fn>;

describe("deleteUploadFile", () => {
  // 각 테스트 전 mock 상태 초기화
  beforeEach(() => {
    vi.clearAllMocks();
    mockDelete.mockResolvedValue(undefined);
  });

  // 케이스 1: null → delete 호출 없음
  it("null 이면 unlink 를 호출하지 않는다", async () => {
    await deleteUploadFile(null);
    expect(mockDelete).not.toHaveBeenCalled();
  });

  // 케이스 1: undefined → delete 호출 없음
  it("undefined 이면 unlink 를 호출하지 않는다", async () => {
    await deleteUploadFile(undefined);
    expect(mockDelete).not.toHaveBeenCalled();
  });

  // 케이스 1: 빈 문자열 → delete 호출 없음
  it("빈 문자열이면 unlink 를 호출하지 않는다", async () => {
    await deleteUploadFile("");
    expect(mockDelete).not.toHaveBeenCalled();
  });

  // 케이스 2: 외부 URL → delete 호출 없음
  it("외부 URL(https://) 이면 unlink 를 호출하지 않는다", async () => {
    await deleteUploadFile("https://example.com/x.png");
    expect(mockDelete).not.toHaveBeenCalled();
  });

  // 케이스 3: 잘못된 UUID (12345.png) → 정규식 불일치 → delete 호출 없음
  it("UUID 형식이 맞지 않으면 unlink 를 호출하지 않는다", async () => {
    await deleteUploadFile("/uploads/12345.png");
    expect(mockDelete).not.toHaveBeenCalled();
  });

  // 케이스 4: 유효한 UUID.png → delete가 올바른 key로 호출됨
  it("유효한 /uploads/<uuid>.png 이면 unlink 를 올바른 경로로 호출한다", async () => {
    await deleteUploadFile(VALID_URL);

    expect(mockDelete).toHaveBeenCalledTimes(1);
    // key는 /uploads/ prefix 제거된 "<uuid>.png" 형식이어야 함
    const calledKey = mockDelete.mock.calls[0][0] as string;
    expect(calledKey).toBe(`${VALID_UUID}.png`);
  });

  // 케이스 4: 유효한 UUID.webp → 확장자 다양성 확인
  it("유효한 /uploads/<uuid>.webp 이면 unlink 를 호출한다", async () => {
    await deleteUploadFile(`/uploads/${VALID_UUID}.webp`);
    expect(mockDelete).toHaveBeenCalledTimes(1);
    expect(mockDelete.mock.calls[0][0]).toBe(`${VALID_UUID}.webp`);
  });

  // 케이스 5: ENOENT → throw 없음, audit("upload.cleanup", { result: "missing" }) 호출
  it("unlink 가 ENOENT 를 throw 해도 함수가 throw 하지 않고 audit 에 result=missing 을 기록한다", async () => {
    const enoentErr = Object.assign(new Error("no such file"), {
      code: "ENOENT",
    });
    mockDelete.mockRejectedValueOnce(enoentErr);

    // throw가 없어야 함
    await expect(deleteUploadFile(VALID_URL)).resolves.toBeUndefined();

    // audit에 result=missing 포함 확인
    expect(mockAudit).toHaveBeenCalledWith(
      "upload.cleanup",
      expect.objectContaining({ result: "missing" })
    );
  });

  // 케이스 6: EACCES → throw 없음, logger.error 한 번 호출
  it("unlink 가 EACCES 를 throw 해도 함수가 throw 하지 않고 logger.error 를 호출한다", async () => {
    const eaccesErr = Object.assign(new Error("permission denied"), {
      code: "EACCES",
    });
    mockDelete.mockRejectedValueOnce(eaccesErr);

    await expect(deleteUploadFile(VALID_URL)).resolves.toBeUndefined();

    // logger.error 가 정확히 1번 호출되어야 함
    expect(mockLoggerError).toHaveBeenCalledTimes(1);
    // result=error 포함 확인
    const firstCallArg = mockLoggerError.mock.calls[0][0] as Record<string, unknown>;
    expect(firstCallArg).toMatchObject({ result: "error" });
  });

  // 케이스 7: 경로 traversal 시도 — 정규식에서 거부 → delete 호출 없음
  it("경로 traversal 패턴(/uploads/../../etc/passwd.png)은 정규식에서 거부된다", async () => {
    await deleteUploadFile("/uploads/../../etc/passwd.png");
    expect(mockDelete).not.toHaveBeenCalled();
  });

  // 케이스 7 추가: %2F 인코딩 우회 시도 → 정규식에서 거부
  it("URL 인코딩 traversal 시도(%2F 포함)는 정규식에서 거부된다", async () => {
    await deleteUploadFile("/uploads/%2F..%2Fetc%2Fpasswd.png");
    expect(mockDelete).not.toHaveBeenCalled();
  });
});
