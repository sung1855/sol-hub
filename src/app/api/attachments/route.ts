// src/app/api/attachments/route.ts
// POST /api/attachments — 첨부파일 원시 업로드 (관리자 전용, ADR-0021)
// /api/uploads 패턴 복제: 미들웨어 matcher 제외 → 핸들러에서 auth+rate limit 직접.
// magic bytes 화이트리스트 검증, 50MB 제한, UUID 파일명, jail check.
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { hasRole } from "@/lib/authGuard";
import { getImageStorage } from "@/lib/storage";
import { audit } from "@/lib/logger";
import { checkRateLimit } from "@/lib/rateLimit";
import {
  MAX_ATTACHMENT_SIZE,
  ALLOWED_ATTACHMENT_MIME,
  ATTACHMENT_EXT,
} from "@/lib/attachments";

// file-type / fs 사용 — Node.js 런타임 강제
export const runtime = "nodejs";

const UPLOADS_LIMIT = 20;
const UPLOADS_WINDOW_MS = 60 * 60 * 1000;

function getIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "unknown"
  );
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!hasRole(session, "SUPERADMIN", "ADMIN", "EDITOR")) {
    return NextResponse.json(
      { error: { code: "unauthorized", message: "인증이 필요합니다." } },
      { status: 401 }
    );
  }

  const ip = getIp(req);
  const rl = await checkRateLimit(`attachments:${ip}`, UPLOADS_LIMIT, UPLOADS_WINDOW_MS);
  if (!rl.ok) {
    audit("rate_limit.exceeded", { ip, endpoint: "/api/attachments" });
    return NextResponse.json(
      { error: { code: "too_many_requests", message: "요청이 너무 많습니다. 잠시 후 다시 시도하세요." } },
      { status: 429, headers: { "Retry-After": String(Math.ceil(rl.resetMs / 1000)) } }
    );
  }

  // Content-Length 선제 차단
  const contentLength = req.headers.get("content-length");
  if (contentLength) {
    const length = Number.parseInt(contentLength, 10);
    if (Number.isFinite(length) && length > MAX_ATTACHMENT_SIZE + 64 * 1024) {
      return NextResponse.json(
        { error: { code: "file_too_large", message: "파일 크기는 50MB 이하여야 합니다." } },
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

  if (file.size > MAX_ATTACHMENT_SIZE) {
    return NextResponse.json(
      { error: { code: "file_too_large", message: "파일 크기는 50MB 이하여야 합니다." } },
      { status: 413 }
    );
  }
  if (file.size === 0) {
    return NextResponse.json(
      { error: { code: "empty_file", message: "빈 파일은 업로드할 수 없습니다." } },
      { status: 400 }
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());

  // Magic bytes 검증 — 확장자 스푸핑 방지
  const { fileTypeFromBuffer } = await import("file-type");
  const detected = await fileTypeFromBuffer(buffer);

  if (!detected || !ALLOWED_ATTACHMENT_MIME.has(detected.mime)) {
    return NextResponse.json(
      {
        error: {
          code: "invalid_file",
          message:
            "허용되지 않는 파일 형식입니다. PDF, Word/Excel/PowerPoint, ZIP, 이미지(PNG/JPEG/WebP)만 가능합니다.",
        },
      },
      { status: 400 }
    );
  }

  const ext = ATTACHMENT_EXT.get(detected.mime)!;

  const storage = getImageStorage();
  const stored = await storage.put({ buffer, mime: detected.mime, ext });

  audit("attachment.upload", {
    adminId: session.user.id,
    mime: detected.mime,
    size: file.size,
    key: stored.key,
    url: stored.url,
  });

  // 원본 파일명은 클라이언트가 File.name으로 보유 → DB 생성 시 함께 전송
  return NextResponse.json(
    { data: { url: stored.url, key: stored.key, mime: detected.mime, size: file.size } },
    { status: 201 }
  );
}
