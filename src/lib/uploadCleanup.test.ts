// src/lib/uploadCleanup.test.ts
// deleteUploadFile 단위 테스트 — 실제 파일시스템 없이 fs.unlink mock 사용
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// node:fs/promises 전체를 mock — unlink만 필요
vi.mock("node:fs/promises", () => ({
  default: { unlink: vi.fn() },
  unlink: vi.fn(),
}));

import { deleteUploadFile } from "./uploadCleanup";
import fsPromises from "node:fs/promises";

const mockUnlink = fsPromises.unlink as ReturnType<typeof vi.fn>;

// 유효한 UUID v4 형식 (소문자 16진수 + 하이픈, 36자)
const VALID_UUID = "550e8400-e29b-41d4-a716-446655440000";
const VALID_URL = `/uploads/${VALID_UUID}.png`;

describe("deleteUploadFile", () => {
  // 각 테스트 전 mock 상태 초기화
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // console 출력 억제 (테스트 로그 오염 방지)
  const consoleSpy = {
    log: vi.spyOn(console, "log").mockImplementation(() => {}),
    error: vi.spyOn(console, "error").mockImplementation(() => {}),
  };

  afterEach(() => {
    consoleSpy.log.mockClear();
    consoleSpy.error.mockClear();
  });

  // 케이스 1: null → unlink 호출 없음
  it("null 이면 unlink 를 호출하지 않는다", async () => {
    await deleteUploadFile(null);
    expect(mockUnlink).not.toHaveBeenCalled();
  });

  // 케이스 1: undefined → unlink 호출 없음
  it("undefined 이면 unlink 를 호출하지 않는다", async () => {
    await deleteUploadFile(undefined);
    expect(mockUnlink).not.toHaveBeenCalled();
  });

  // 케이스 1: 빈 문자열 → unlink 호출 없음
  it("빈 문자열이면 unlink 를 호출하지 않는다", async () => {
    await deleteUploadFile("");
    expect(mockUnlink).not.toHaveBeenCalled();
  });

  // 케이스 2: 외부 URL → unlink 호출 없음
  it("외부 URL(https://) 이면 unlink 를 호출하지 않는다", async () => {
    await deleteUploadFile("https://example.com/x.png");
    expect(mockUnlink).not.toHaveBeenCalled();
  });

  // 케이스 3: 잘못된 UUID (12345.png) → 정규식 불일치 → unlink 호출 없음
  it("UUID 형식이 맞지 않으면 unlink 를 호출하지 않는다", async () => {
    await deleteUploadFile("/uploads/12345.png");
    expect(mockUnlink).not.toHaveBeenCalled();
  });

  // 케이스 4: 유효한 UUID.png → unlink가 정확한 절대 경로로 호출됨
  it("유효한 /uploads/<uuid>.png 이면 unlink 를 올바른 경로로 호출한다", async () => {
    mockUnlink.mockResolvedValue(undefined);

    await deleteUploadFile(VALID_URL);

    expect(mockUnlink).toHaveBeenCalledTimes(1);
    // 절대 경로에 uploads 디렉터리와 파일명이 포함되어야 함
    const calledPath = mockUnlink.mock.calls[0][0] as string;
    expect(calledPath).toContain("public");
    expect(calledPath).toContain("uploads");
    expect(calledPath).toContain(`${VALID_UUID}.png`);
  });

  // 케이스 4: 유효한 UUID.webp → 확장자 다양성 확인
  it("유효한 /uploads/<uuid>.webp 이면 unlink 를 호출한다", async () => {
    mockUnlink.mockResolvedValue(undefined);

    await deleteUploadFile(`/uploads/${VALID_UUID}.webp`);
    expect(mockUnlink).toHaveBeenCalledTimes(1);
  });

  // 케이스 5: ENOENT → throw 없음, console.log에 result=missing
  it("unlink 가 ENOENT 를 throw 해도 함수가 throw 하지 않고 result=missing 을 로깅한다", async () => {
    const enoentErr = Object.assign(new Error("no such file"), {
      code: "ENOENT",
    });
    mockUnlink.mockRejectedValue(enoentErr);

    // throw가 없어야 함
    await expect(deleteUploadFile(VALID_URL)).resolves.toBeUndefined();

    // console.log에 result=missing 포함
    const logCalls = consoleSpy.log.mock.calls.flat().join(" ");
    expect(logCalls).toContain("result=missing");
  });

  // 케이스 6: EACCES → throw 없음, console.error 한 번 호출
  it("unlink 가 EACCES 를 throw 해도 함수가 throw 하지 않고 console.error 를 호출한다", async () => {
    const eaccesErr = Object.assign(new Error("permission denied"), {
      code: "EACCES",
    });
    mockUnlink.mockRejectedValue(eaccesErr);

    await expect(deleteUploadFile(VALID_URL)).resolves.toBeUndefined();

    // console.error 가 정확히 1번 호출되어야 함
    expect(consoleSpy.error).toHaveBeenCalledTimes(1);
    const errorArg = consoleSpy.error.mock.calls[0].join(" ");
    expect(errorArg).toContain("result=error");
  });

  // 케이스 7: 경로 traversal 시도 — 정규식에서 거부 → unlink 호출 없음
  it("경로 traversal 패턴(/uploads/../../etc/passwd.png)은 정규식에서 거부된다", async () => {
    await deleteUploadFile("/uploads/../../etc/passwd.png");
    expect(mockUnlink).not.toHaveBeenCalled();
  });

  // 케이스 7 추가: %2F 인코딩 우회 시도 → 정규식에서 거부
  it("URL 인코딩 traversal 시도(%2F 포함)는 정규식에서 거부된다", async () => {
    await deleteUploadFile("/uploads/%2F..%2Fetc%2Fpasswd.png");
    expect(mockUnlink).not.toHaveBeenCalled();
  });
});
