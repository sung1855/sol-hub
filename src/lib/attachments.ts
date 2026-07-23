// src/lib/attachments.ts
// 첨부파일 공유 상수 (ADR-0021) — 업로드 라우트·validator·클라이언트 매니저가 함께 사용.
// 서버/클라 공용이므로 순수 상수만 둔다("use client"/server-only import 금지).

// 최대 첨부 크기 — 50MB
export const MAX_ATTACHMENT_SIZE = 50 * 1024 * 1024;

// 허용 MIME → 저장 확장자. 실행 가능 확장자 완전 차단(화이트리스트, SECURITY_NOTES §5).
// office가 application/zip로 감지돼도 zip이 허용 집합이라 통과(다운로드명은 DB 원본명 사용).
export const ATTACHMENT_EXT = new Map<string, string>([
  ["application/pdf", "pdf"],
  ["application/zip", "zip"],
  ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", "docx"],
  ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "xlsx"],
  ["application/vnd.openxmlformats-officedocument.presentationml.presentation", "pptx"],
  ["image/png", "png"],
  ["image/jpeg", "jpg"],
  ["image/webp", "webp"],
]);

export const ALLOWED_ATTACHMENT_MIME = new Set(ATTACHMENT_EXT.keys());

// 저장 key(uuid.ext) 검증 정규식
export const ATTACHMENT_KEY_REGEX =
  /^[a-f0-9-]{36}\.(pdf|zip|docx|xlsx|pptx|png|jpg|jpeg|webp)$/i;

// 파일 선택 input accept 속성
export const ATTACHMENT_ACCEPT = [
  ".pdf",
  ".zip",
  ".docx",
  ".xlsx",
  ".pptx",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ...ALLOWED_ATTACHMENT_MIME,
].join(",");
