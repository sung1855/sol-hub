// src/app/api/uploads/route.ts
// POST /api/uploads — 썸네일 이미지 업로드 (관리자 전용)
// SECURITY_NOTES §5: MIME 화이트리스트, magic bytes 검증, 2MB 제한, UUID 파일명, jail check
// ADR-0015: 직접 writeFile 대신 getImageStorage().put() 사용
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { hasRole } from "@/lib/authGuard";
import { getImageStorage } from "@/lib/storage";
import { audit } from "@/lib/logger";
import { checkRateLimit } from "@/lib/rateLimit";

// Edge에서는 file-type 및 fs 모듈 사용 불가 — Node.js 런타임 강제 지정
export const runtime = "nodejs";

// 업로드 rate limit (SECURITY_NOTES §3.2) — 20회 / 1시간.
// 미들웨어(Edge)는 대용량 multipart 바디 통과 시 파싱이 깨질 수 있어
// /api/uploads는 matcher에서 제외하고, rate limit을 본 Node 핸들러에서 직접 수행한다.
const UPLOADS_LIMIT = 20;
const UPLOADS_WINDOW_MS = 60 * 60 * 1000;

// 실제 IP 추출 (proxy.ts getIp와 동일 정책)
function getIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "unknown"
  );
}

// SECURITY_NOTES §5 — MIME 화이트리스트 (이미지 + 영상)
const ALLOWED_MIME = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "video/mp4",
  "video/webm",
]);

// 영상 MIME 집합 — 크기 상한 분기에 사용
const VIDEO_MIME = new Set(["video/mp4", "video/webm"]);

// MIME → 확장자 매핑 (실행 가능 확장자 완전 차단)
const ALLOWED_EXT = new Map<string, string>([
  ["image/png", "png"],
  ["image/jpeg", "jpg"],
  ["image/webp", "webp"],
  ["video/mp4", "mp4"],
  ["video/webm", "webm"],
]);

// SECURITY_NOTES §5: 종류별 최대 업로드 크기 — 이미지 2MB, 영상 20MB
const MAX_IMAGE_SIZE = 2 * 1024 * 1024;
const MAX_VIDEO_SIZE = 20 * 1024 * 1024;
// 절대 상한(가장 큰 허용치) — Content-Length / 사전 크기 차단의 coarse gate
const MAX_SIZE = MAX_VIDEO_SIZE;

export async function POST(req: NextRequest) {
  // 세션 이중 가드 (미들웨어 통과 후에도 재확인)
  // D1: role enum 갱신 — SUPERADMIN/ADMIN/EDITOR 모두 업로드 허용
  const session = await auth();
  if (!hasRole(session, "SUPERADMIN", "ADMIN", "EDITOR")) {
    return NextResponse.json(
      { error: { code: "unauthorized", message: "인증이 필요합니다." } },
      { status: 401 }
    );
  }

  // IP 기반 rate limit (미들웨어 대신 핸들러에서 수행 — 위 주석 참조)
  const ip = getIp(req);
  const rl = await checkRateLimit(`uploads:${ip}`, UPLOADS_LIMIT, UPLOADS_WINDOW_MS);
  if (!rl.ok) {
    audit("rate_limit.exceeded", { ip, endpoint: "/api/uploads" });
    return NextResponse.json(
      { error: { code: "too_many_requests", message: "요청이 너무 많습니다. 잠시 후 다시 시도하세요." } },
      { status: 429, headers: { "Retry-After": String(Math.ceil(rl.resetMs / 1000)) } }
    );
  }

  // formData 파싱 전 Content-Length 선제 차단 (메모리 압박 방어, WARN-1)
  // multipart 헤더 오버헤드를 감안해 MAX_SIZE + 64KB 를 임계치로 사용
  const contentLength = req.headers.get("content-length");
  if (contentLength) {
    const length = Number.parseInt(contentLength, 10);
    if (Number.isFinite(length) && length > MAX_SIZE + 64 * 1024) {
      return NextResponse.json(
        { error: { code: "file_too_large", message: "파일 크기 상한을 초과했습니다. (영상 최대 20MB)" } },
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

  // 크기 사전 검사 — 절대 상한(20MB) coarse gate. 종류별 정밀 검사는 MIME 감지 후.
  if (file.size > MAX_SIZE) {
    return NextResponse.json(
      { error: { code: "file_too_large", message: "파일 크기 상한을 초과했습니다. (영상 최대 20MB)" } },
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
          message:
            "허용되지 않는 파일 형식입니다. 이미지(PNG, JPEG, WebP) 또는 영상(MP4, WebM)만 가능합니다.",
        },
      },
      { status: 400 }
    );
  }

  // 종류별 크기 정밀 검사 — magic bytes로 확정된 MIME 기준 (클라이언트 타입 신뢰 안 함)
  const isVideo = VIDEO_MIME.has(detected.mime);
  const perTypeMax = isVideo ? MAX_VIDEO_SIZE : MAX_IMAGE_SIZE;
  if (file.size > perTypeMax) {
    return NextResponse.json(
      {
        error: {
          code: "file_too_large",
          message: isVideo
            ? "영상 파일은 20MB 이하여야 합니다."
            : "이미지 파일은 2MB 이하여야 합니다.",
        },
      },
      { status: 413 }
    );
  }

  // 확장자 결정 (MIME 기반 — 클라이언트 제공 확장자 무시)
  const ext = ALLOWED_EXT.get(detected.mime)!;

  // ADR-0015: getImageStorage().put()으로 저장 위임
  // 어댑터는 신뢰된 입력만 받음 — MIME/크기/magic bytes 검증은 이미 완료됨
  const storage = getImageStorage();
  const stored = await storage.put({ buffer, mime: detected.mime, ext });

  // 감사 로그 (SECURITY_NOTES §7.3) — 파일 내용 절대 로깅 금지
  audit("upload", {
    adminId: session.user.id,
    mime: detected.mime,
    size: file.size,
    key: stored.key,
    url: stored.url,
  });

  return NextResponse.json({ data: { url: stored.url } }, { status: 201 });
}
