// src/lib/storage/localDisk.test.ts
// LocalDiskStorage 단위 테스트 — fs mock 사용, 실제 파일시스템 접근 없음
import { describe, it, expect, vi, beforeEach } from "vitest";

// node:fs/promises default export를 mock — localDisk.ts가 default import 사용
vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs/promises")>();
  const mockMkdirFn = vi.fn().mockResolvedValue(undefined);
  const mockWriteFileFn = vi.fn().mockResolvedValue(undefined);
  const mockUnlinkFn = vi.fn().mockResolvedValue(undefined);
  return {
    ...actual,
    default: {
      ...actual,
      mkdir: mockMkdirFn,
      writeFile: mockWriteFileFn,
      unlink: mockUnlinkFn,
    },
    mkdir: mockMkdirFn,
    writeFile: mockWriteFileFn,
    unlink: mockUnlinkFn,
  };
});

import fs from "node:fs/promises";
import { LocalDiskStorage } from "./localDisk";

const mockMkdir = fs.mkdir as ReturnType<typeof vi.fn>;
const mockWriteFile = fs.writeFile as ReturnType<typeof vi.fn>;
const mockUnlink = fs.unlink as ReturnType<typeof vi.fn>;

// 유효한 UUID v4 — put 결과의 key에 사용되는 형식 검증용
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe("LocalDiskStorage.put", () => {
  let storage: LocalDiskStorage;

  beforeEach(() => {
    vi.clearAllMocks();
    // 테스트용 baseDir / publicPath 지정 — 실제 디렉터리 불필요
    storage = new LocalDiskStorage({
      baseDir: "/fake/uploads",
      publicPath: "/uploads/",
    });
  });

  // put: mkdir이 recursive: true로 호출되는지 확인
  it("put: baseDir에 대해 mkdir을 recursive:true로 호출한다", async () => {
    const buffer = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

    await storage.put({ buffer, mime: "image/png", ext: "png" });

    expect(mockMkdir).toHaveBeenCalledTimes(1);
    expect(mockMkdir).toHaveBeenCalledWith("/fake/uploads", { recursive: true });
  });

  // put: writeFile이 baseDir + UUID 파일명으로 호출되는지 확인
  it("put: writeFile을 <baseDir>/<uuid>.<ext> 경로로 호출한다", async () => {
    const buffer = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

    await storage.put({ buffer, mime: "image/png", ext: "png" });

    expect(mockWriteFile).toHaveBeenCalledTimes(1);
    const calledPath = mockWriteFile.mock.calls[0][0] as string;
    // 경로에 uploads 디렉터리명이 포함되는지 확인 (슬래시 방향은 OS별로 다름)
    expect(calledPath).toContain("uploads");
    // UUID.ext 형식의 파일명인지 확인
    expect(calledPath).toMatch(/[0-9a-f-]{36}\.png$/);
    // 버퍼가 그대로 전달되는지 확인
    expect(mockWriteFile.mock.calls[0][1]).toBe(buffer);
  });

  // put: StoredImage 반환 형식 검증
  it("put: StoredImage { url, key, mime, size }를 올바르게 반환한다", async () => {
    const buffer = Buffer.from(new Uint8Array(100));

    const result = await storage.put({ buffer, mime: "image/png", ext: "png" });

    // url 형식: /uploads/<uuid>.png
    expect(result.url).toMatch(/^\/uploads\/[0-9a-f-]{36}\.png$/);
    // key 형식: <uuid>.png
    expect(result.key).toMatch(/^[0-9a-f-]{36}\.png$/);
    // uuid 부분만 추출하여 형식 검증
    const uuidPart = result.key.replace(/\.png$/, "");
    expect(uuidPart).toMatch(UUID_REGEX);
    // mime이 그대로 반환되는지 확인
    expect(result.mime).toBe("image/png");
    // size가 buffer.length와 일치하는지 확인
    expect(result.size).toBe(100);
  });

  // put: 서로 다른 호출에서 uuid가 고유한지 확인
  it("put: 호출할 때마다 고유한 key를 생성한다", async () => {
    const buffer = Buffer.from([0x01]);

    const result1 = await storage.put({ buffer, mime: "image/webp", ext: "webp" });
    const result2 = await storage.put({ buffer, mime: "image/webp", ext: "webp" });

    expect(result1.key).not.toBe(result2.key);
  });

  // put: jpg 확장자 처리 확인
  it("put: jpeg mime에 jpg 확장자를 사용한다", async () => {
    const buffer = Buffer.from([0xff, 0xd8, 0xff]);

    const result = await storage.put({ buffer, mime: "image/jpeg", ext: "jpg" });

    expect(result.url).toMatch(/\.jpg$/);
    expect(result.key).toMatch(/\.jpg$/);
    expect(result.mime).toBe("image/jpeg");
  });
});

describe("LocalDiskStorage.delete", () => {
  let storage: LocalDiskStorage;

  beforeEach(() => {
    vi.clearAllMocks();
    storage = new LocalDiskStorage({
      baseDir: "/fake/uploads",
      publicPath: "/uploads/",
    });
  });

  // delete: 유효한 key에 대해 unlink가 호출되는지 확인
  it("유효한 key (<uuid>.png) 이면 unlink를 올바른 경로로 호출한다", async () => {
    const validKey = "550e8400-e29b-41d4-a716-446655440000.png";

    await storage.delete(validKey);

    expect(mockUnlink).toHaveBeenCalledTimes(1);
    const calledPath = mockUnlink.mock.calls[0][0] as string;
    // 경로에 uploads 디렉터리명이 포함되는지 확인 (슬래시 방향은 OS별로 다름)
    expect(calledPath).toContain("uploads");
    expect(calledPath).toContain(validKey);
  });

  // delete: webp 확장자도 처리 가능한지 확인
  it("유효한 key (<uuid>.webp) 이면 unlink를 호출한다", async () => {
    const validKey = "550e8400-e29b-41d4-a716-446655440000.webp";

    await storage.delete(validKey);

    expect(mockUnlink).toHaveBeenCalledTimes(1);
  });

  // delete: 정규식 불일치 key는 noop
  it("정규식 불일치 key (12345.png) 이면 unlink를 호출하지 않는다", async () => {
    await storage.delete("12345.png");

    expect(mockUnlink).not.toHaveBeenCalled();
  });

  // delete: 외부 URL은 정규식에서 거부 → noop
  it("외부 URL 형식의 key는 unlink를 호출하지 않는다", async () => {
    await storage.delete("https://example.com/image.png");

    expect(mockUnlink).not.toHaveBeenCalled();
  });

  // delete: path traversal 시도 → 정규식에서 거부 → noop
  it("경로 traversal 패턴은 정규식에서 거부되어 unlink를 호출하지 않는다", async () => {
    await storage.delete("../../etc/passwd.png");

    expect(mockUnlink).not.toHaveBeenCalled();
  });

  // delete: 빈 문자열 → 정규식 불일치 → noop
  it("빈 문자열은 unlink를 호출하지 않는다", async () => {
    await storage.delete("");

    expect(mockUnlink).not.toHaveBeenCalled();
  });

  // delete: ENOENT → throw 없이 무시
  it("unlink가 ENOENT를 throw해도 함수가 throw하지 않는다", async () => {
    const validKey = "550e8400-e29b-41d4-a716-446655440000.jpg";
    const enoentErr = Object.assign(new Error("no such file"), { code: "ENOENT" });
    mockUnlink.mockRejectedValueOnce(enoentErr);

    await expect(storage.delete(validKey)).resolves.toBeUndefined();
  });

  // delete: ENOENT 이외의 에러는 throw 전파
  it("ENOENT 외 에러(EACCES)는 throw로 전파한다", async () => {
    const validKey = "550e8400-e29b-41d4-a716-446655440000.png";
    const eaccesErr = Object.assign(new Error("permission denied"), { code: "EACCES" });
    mockUnlink.mockRejectedValueOnce(eaccesErr);

    await expect(storage.delete(validKey)).rejects.toThrow("permission denied");
  });
});
