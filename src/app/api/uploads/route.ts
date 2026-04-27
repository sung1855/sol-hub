// src/app/api/uploads/route.ts
// POST /api/uploads — 썸네일 이미지 업로드 (관리자 전용)
// SECURITY_NOTES §5: MIME 화이트리스트, magic bytes 검증, 2MB 제한, UUID 파일명, jail check
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import path from "node:path";
import { mkdir, writeFile } from "node:fs/promises";
import crypto from "node:crypto";

// Edge에서는 file-type 및 fs 모듈 사용 불가 — Node.js 런타임 강제 지정
export const runtime = "nodejs";

// SECURITY_NOTES §5 — MIME 화이트리스트 (png, jpeg, webp만 허용)
const ALLOWED_MIME = new Set(["image/png", "image/jpeg", "image/webp"]);

// MIME → 확장자 매핑 (실행 가능 확장자 완전 차단)
const ALLOWED_EXT = new Map<string, string>([
  ["image/png", "png"],
  ["image/jpeg", "jpg"],
  ["image/webp", "webp"],
]);

// SECURITY_NOTES §5: 최대 업로드 크기 2MB
const MAX_SIZE = 2 * 1024 * 1024;

export async function POST(req: NextRequest) {
  // 세션 이중 가드 (미들웨어 통과 후에도 재확인)
  const session = await auth();
  if (!session?.user || (session.user as { role?: string }).role !== "admin") {
    return NextResponse.json(
      { error: { code: "unauthorized", message: "인증이 필요합니다." } },
      { status: 401 }
    );
  }

  // formData 파싱 전 Content-Length 선제 차단 (메모리 압박 방어, WARN-1)
  // multipart 헤더 오버헤드를 감안해 MAX_SIZE + 64KB 를 임계치로 사용
  const contentLength = req.headers.get("content-length");
  if (contentLength) {
    const length = Number.parseInt(contentLength, 10);
    if (Number.isFinite(length) && length > MAX_SIZE + 64 * 1024) {
      return NextResponse.json(
        { error: { code: "file_too_large", message: "파일 크기는 2MB 이하여야 합니다." } },
        { status: 413 }
      );
    }
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json(
      { error: { code: "invalid_form", message: "multipart/form-data 파싱에 실패했습니다." } },
      { status: 400 }
    );
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: { code: "missing_file", message: "파일이 필요합니다." } },
      { status: 400 }
    );
  }

  // 크기 사전 검사 (magic bytes 읽기 전에 조기 차단)
  if (file.size > MAX_SIZE) {
    return NextResponse.json(
      { error: { code: "file_too_large", message: "파일 크기는 2MB 이하여야 합니다." } },
      { status: 413 }
    );
  }

  // 빈 파일 차단
  if (file.size === 0) {
    return NextResponse.json(
      { error: { code: "empty_file", message: "빈 파일은 업로드할 수 없습니다." } },
      { status: 400 }
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());

  // Magic bytes 검증 (SECURITY_NOTES §5) — 확장자 스푸핑 방지
  // file-type은 ESM-only이므로 dynamic import 사용
  const { fileTypeFromBuffer } = await import("file-type");
  const detected = await fileTypeFromBuffer(buffer);

  if (!detected || !ALLOWED_MIME.has(detected.mime)) {
    return NextResponse.json(
      {
        error: {
          code: "invalid_image",
          message: "허용되지 않는 이미지 형식입니다. PNG, JPEG, WEBP만 가능합니다.",
        },
      },
      { status: 400 }
    );
  }

  // 확장자 결정 (MIME 기반 — 클라이언트 제공 확장자 무시)
  const ext = ALLOWED_EXT.get(detected.mime)!;

  // UUID 파일명 생성 (SECURITY_NOTES §5 — 예측 불가 정규화 파일명)
  const filename = `${crypto.randomUUID()}.${ext}`;

  const uploadsDir = path.join(process.cwd(), "public", "uploads");
  const filePath = path.join(uploadsDir, filename);

  // Jail check — 정규화 후 uploads 디렉터리 안인지 확인 (SECURITY_NOTES §5 path traversal 방지)
  const resolvedPath = path.resolve(filePath);
  const resolvedDir = path.resolve(uploadsDir);
  if (!resolvedPath.startsWith(resolvedDir + path.sep)) {
    // 정상 UUID 파일명에서는 발생하지 않지만, 방어적 코딩
    return NextResponse.json(
      { error: { code: "invalid_path", message: "잘못된 경로입니다." } },
      { status: 400 }
    );
  }

  // uploads 디렉터리 없으면 자동 생성
  await mkdir(uploadsDir, { recursive: true });
  await writeFile(filePath, buffer);

  const url = `/uploads/${filename}`;

  // 감사 로그 (SECURITY_NOTES §7.3) — 파일 내용 절대 로깅 금지
  console.log(
    `[audit] ${new Date().toISOString()} upload adminId=${session.user.id} mime=${detected.mime} size=${file.size} url=${url}`
  );

  return NextResponse.json({ data: { url } }, { status: 201 });
}
