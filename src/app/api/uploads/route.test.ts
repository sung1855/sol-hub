// src/app/api/uploads/route.test.ts
// POST /api/uploads 핸들러 단위 테스트
// @vitest-environment node
// 환경 노트: jsdom 환경에서 NextRequest.formData() 결과가 File instanceof 검사를 통과하지 못함
//   → @vitest-environment node docblock 으로 파일 단위 환경을 node 로 전환

import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

// ─── auth mock ───────────────────────────────────────────────
vi.mock("@/lib/auth", () => ({
  auth: vi.fn().mockResolvedValue(null),
}));

// ─── storage mock (ADR-0015) ─────────────────────────────────
// 직접 fs.writeFile 대신 getImageStorage().put()을 사용하므로 storage를 mock
const mockPut = vi.fn();
vi.mock("@/lib/storage", () => ({
  getImageStorage: vi.fn(() => ({ put: mockPut })),
}));

// ─── file-type mock ──────────────────────────────────────────
// 핸들러가 dynamic import("file-type") 사용 — vi.mock 으로 정적 교체
vi.mock("file-type", () => ({
  fileTypeFromBuffer: vi.fn(),
}));

// mock 설정 후 임포트
import { POST } from "./route";
import { auth } from "@/lib/auth";
import * as fileType from "file-type";

const mockAuth = auth as ReturnType<typeof vi.fn>;
const mockFileTypeFromBuffer = fileType.fileTypeFromBuffer as ReturnType<typeof vi.fn>;

// 관리자 세션 mock 헬퍼
function mockAdminSession() {
  mockAuth.mockResolvedValue({
    user: { id: "admin-id-1", email: "admin@example.com", role: "ADMIN" },
  });
}

// 최소 PNG magic bytes
const PNG_MAGIC = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// FormData + File 을 포함한 NextRequest 생성 헬퍼
function makeUploadRequest(file: File | null): NextRequest {
  const fd = new FormData();
  if (file) fd.append("file", file);
  return new NextRequest("http://test/api/uploads", {
    method: "POST",
    body: fd,
  });
}

// Content-Length 헤더만 지정한 NextRequest 생성 헬퍼 (formData 파싱 불필요 확인용)
function makeRequestWithContentLength(contentLength: number): NextRequest {
  return new NextRequest("http://test/api/uploads", {
    method: "POST",
    headers: {
      "content-type": "multipart/form-data; boundary=boundary",
      "content-length": String(contentLength),
    },
    body: "--boundary--",
  });
}

describe("POST /api/uploads", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // 기본 put mock: StoredImage 형식으로 응답
    mockPut.mockResolvedValue({
      url: "/uploads/00000000-0000-0000-0000-000000000000.png",
      key: "00000000-0000-0000-0000-000000000000.png",
      mime: "image/png",
      size: 8,
    });
  });

  // ─── 인증 ───────────────────────────────────────────────────
  it("auth() 가 null 이면 401 과 error.code='unauthorized' 를 반환한다", async () => {
    mockAuth.mockResolvedValue(null);

    const req = makeUploadRequest(
      new File([PNG_MAGIC], "test.png", { type: "image/png" })
    );

    const res = await POST(req);
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error.code).toBe("unauthorized");
  });

  // ─── 파일 누락 ──────────────────────────────────────────────
  it("file 필드가 없으면 400 과 error.code='missing_file' 를 반환한다", async () => {
    mockAdminSession();

    // file 없이 빈 FormData 전송
    const req = makeUploadRequest(null);

    const res = await POST(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe("missing_file");
  });

  // ─── Content-Length 선제 차단 (WARN-1) ─────────────────────
  it("Content-Length 가 MAX_SIZE+64KB 초과 시 formData 파싱 없이 413 을 반환한다", async () => {
    mockAdminSession();

    // MAX_SIZE(영상 20MB) + 64KB + 1 byte 를 Content-Length 로 지정
    const oversizedLength = 20 * 1024 * 1024 + 64 * 1024 + 1;
    const req = makeRequestWithContentLength(oversizedLength);

    const res = await POST(req);
    expect(res.status).toBe(413);
    const body = await res.json();
    expect(body.error.code).toBe("file_too_large");
  });

  // ─── 절대 상한 초과 (20MB) ──────────────────────────────────
  it("file.size > 20MB(절대 상한) 이면 magic bytes 검사 전 413 을 반환한다", async () => {
    mockAdminSession();

    // 20MB + 1 byte 파일 — 종류 무관 coarse gate 에서 차단
    const oversizedBuffer = new Uint8Array(20 * 1024 * 1024 + 1);
    const oversizedFile = new File([oversizedBuffer], "huge.mp4", {
      type: "video/mp4",
    });

    const req = makeUploadRequest(oversizedFile);

    const res = await POST(req);
    expect(res.status).toBe(413);
    const body = await res.json();
    expect(body.error.code).toBe("file_too_large");
  });

  // ─── 이미지 종류별 크기 초과 (2MB) ──────────────────────────
  it("이미지가 2MB 초과면 MIME 감지 후 413 을 반환한다", async () => {
    mockAdminSession();
    // png 로 감지되지만 2MB 초과 → 이미지 상한(2MB) 위반
    mockFileTypeFromBuffer.mockResolvedValue({ mime: "image/png", ext: "png" });

    const oversizedBuffer = new Uint8Array(2 * 1024 * 1024 + 1);
    const oversizedFile = new File([oversizedBuffer], "large.png", {
      type: "image/png",
    });

    const req = makeUploadRequest(oversizedFile);

    const res = await POST(req);
    expect(res.status).toBe(413);
    const body = await res.json();
    expect(body.error.code).toBe("file_too_large");
  });

  // ─── 정상 영상(mp4) 업로드 ──────────────────────────────────
  it("정상 MP4 업로드 시 201 과 /uploads/<uuid>.mp4 형식의 data.url 을 반환한다", async () => {
    mockAdminSession();

    mockFileTypeFromBuffer.mockResolvedValue({ mime: "video/mp4", ext: "mp4" });
    mockPut.mockResolvedValue({
      url: "/uploads/550e8400-e29b-41d4-a716-446655440002.mp4",
      key: "550e8400-e29b-41d4-a716-446655440002.mp4",
      mime: "video/mp4",
      size: 12,
    });

    // mp4 ftyp 박스 흉내 (실제 검증은 mock 이 대행)
    const mp4File = new File(
      [new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70])],
      "clip.mp4",
      { type: "video/mp4" }
    );
    const req = makeUploadRequest(mp4File);

    const res = await POST(req);
    expect(res.status).toBe(201);

    const body = await res.json();
    expect(body.data.url).toMatch(
      /^\/uploads\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.mp4$/
    );
  });

  // ─── magic bytes 불일치 ─────────────────────────────────────
  it("fileTypeFromBuffer 가 null 반환 시 400 과 error.code='invalid_image' 를 반환한다", async () => {
    mockAdminSession();

    // null 반환 = 파일 타입 감지 불가
    mockFileTypeFromBuffer.mockResolvedValue(null);

    const textFile = new File([Buffer.from("hello world")], "test.txt", {
      type: "text/plain",
    });

    const req = makeUploadRequest(textFile);

    const res = await POST(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe("invalid_image");
  });

  it("fileTypeFromBuffer 가 허용되지 않는 MIME(image/gif) 반환 시 400 과 error.code='invalid_image' 를 반환한다", async () => {
    mockAdminSession();

    // gif 는 허용 목록에 없음
    mockFileTypeFromBuffer.mockResolvedValue({ mime: "image/gif", ext: "gif" });

    const gifFile = new File([new Uint8Array([0x47, 0x49, 0x46])], "test.gif", {
      type: "image/gif",
    });

    const req = makeUploadRequest(gifFile);

    const res = await POST(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe("invalid_image");
  });

  // ─── 정상 PNG 업로드 ────────────────────────────────────────
  it("정상 PNG 업로드 시 201 과 /uploads/<uuid>.png 형식의 data.url 을 반환한다", async () => {
    mockAdminSession();

    // PNG 감지 결과 mock
    mockFileTypeFromBuffer.mockResolvedValue({ mime: "image/png", ext: "png" });
    // storage.put이 UUID url을 반환하도록 mock
    mockPut.mockResolvedValue({
      url: "/uploads/550e8400-e29b-41d4-a716-446655440000.png",
      key: "550e8400-e29b-41d4-a716-446655440000.png",
      mime: "image/png",
      size: 8,
    });

    const pngFile = new File([PNG_MAGIC], "photo.png", { type: "image/png" });
    const req = makeUploadRequest(pngFile);

    const res = await POST(req);
    expect(res.status).toBe(201);

    const body = await res.json();
    expect(body.data).toBeDefined();
    // UUID v4 형식 + .png 확장자 검증
    expect(body.data.url).toMatch(
      /^\/uploads\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.png$/
    );
  });

  // ─── 정상 JPEG 업로드 ───────────────────────────────────────
  it("정상 JPEG 업로드 시 201 과 /uploads/<uuid>.jpg 형식의 data.url 을 반환한다", async () => {
    mockAdminSession();

    mockFileTypeFromBuffer.mockResolvedValue({ mime: "image/jpeg", ext: "jpg" });
    // storage.put이 jpg url을 반환하도록 mock
    mockPut.mockResolvedValue({
      url: "/uploads/550e8400-e29b-41d4-a716-446655440001.jpg",
      key: "550e8400-e29b-41d4-a716-446655440001.jpg",
      mime: "image/jpeg",
      size: 4,
    });

    // JPEG magic bytes: 0xFF 0xD8 0xFF
    const jpgFile = new File(
      [new Uint8Array([0xff, 0xd8, 0xff, 0xe0])],
      "photo.jpg",
      { type: "image/jpeg" }
    );
    const req = makeUploadRequest(jpgFile);

    const res = await POST(req);
    expect(res.status).toBe(201);

    const body = await res.json();
    expect(body.data.url).toMatch(
      /^\/uploads\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$/
    );
  });

  // ─── storage.put 호출 검증 ──────────────────────────────────
  it("정상 업로드 시 getImageStorage().put이 올바른 인자로 호출된다", async () => {
    mockAdminSession();
    mockFileTypeFromBuffer.mockResolvedValue({ mime: "image/png", ext: "png" });
    mockPut.mockResolvedValue({
      url: "/uploads/abc.png",
      key: "abc.png",
      mime: "image/png",
      size: 8,
    });

    const pngFile = new File([PNG_MAGIC], "photo.png", { type: "image/png" });
    const req = makeUploadRequest(pngFile);

    await POST(req);

    // put이 1회 호출되고 mime/ext가 올바른지 확인
    expect(mockPut).toHaveBeenCalledTimes(1);
    const callArg = mockPut.mock.calls[0][0] as { buffer: Buffer; mime: string; ext: string };
    expect(callArg.mime).toBe("image/png");
    expect(callArg.ext).toBe("png");
    expect(Buffer.isBuffer(callArg.buffer)).toBe(true);
  });
});
