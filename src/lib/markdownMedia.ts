// src/lib/markdownMedia.ts
// 마크다운 본문 미디어(YouTube 임베드 / 영상 파일) 감지·정규화 헬퍼.
// 렌더러(MarkdownRenderer, MarkdownLivePreview)와 에디터(MarkdownEditor)가 공유한다.
// 순수 함수 + 상수만 — DOM/서버 의존 없음.

// YouTube video id 형식 — 11자 [A-Za-z0-9_-]
const YT_ID_RE = /^[A-Za-z0-9_-]{11}$/;

/**
 * 다양한 YouTube URL 형식에서 video id를 추출한다.
 * 지원: watch?v=, youtu.be/, /embed/, /shorts/, /v/, youtube-nocookie.com.
 * 유효한 id가 없으면 null.
 */
export function getYouTubeId(url: string): string | null {
  if (typeof url !== "string") return null;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const host = u.hostname.replace(/^www\./, "").replace(/^m\./, "");

  // youtu.be/<id>
  if (host === "youtu.be") {
    const id = u.pathname.slice(1).split("/")[0];
    return YT_ID_RE.test(id) ? id : null;
  }

  // youtube.com / youtube-nocookie.com
  if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (u.pathname === "/watch") {
      const v = u.searchParams.get("v");
      return v && YT_ID_RE.test(v) ? v : null;
    }
    const m = u.pathname.match(/^\/(?:embed|shorts|v)\/([A-Za-z0-9_-]{11})/);
    if (m) return m[1];
  }

  return null;
}

/** video id로 privacy-enhanced(youtube-nocookie) 임베드 URL을 만든다. */
export function youTubeEmbedUrl(id: string): string {
  return `https://www.youtube-nocookie.com/embed/${id}`;
}

/** watch URL로 정규화 — 에디터가 본문에 삽입하는 토큰용. */
export function youTubeWatchUrl(id: string): string {
  return `https://www.youtube.com/watch?v=${id}`;
}

// 허용 영상 확장자
const VIDEO_EXT_RE = /\.(mp4|webm|mov)(\?.*)?$/i;

/** URL이 영상 파일(mp4/webm/mov)을 가리키는지 판별. */
export function isVideoUrl(url: string): boolean {
  return typeof url === "string" && VIDEO_EXT_RE.test(url);
}

// ─── 업로드 검증 상수 (클라이언트 선검증용 — 서버 route.ts가 최종 검증) ──────────
export const IMAGE_MIME = new Set(["image/png", "image/jpeg", "image/webp"]);
export const VIDEO_MIME = new Set(["video/mp4", "video/webm"]);
// 이미지 2MB, 영상 20MB
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 20 * 1024 * 1024;

/** 에디터가 받아들이는 미디어 파일(이미지 또는 영상)인지. */
export function isAcceptedMediaFile(file: File): boolean {
  return IMAGE_MIME.has(file.type) || VIDEO_MIME.has(file.type);
}

/** 파일 종류별 최대 크기(byte). 허용되지 않는 타입이면 0. */
export function maxBytesForFile(file: File): number {
  if (IMAGE_MIME.has(file.type)) return MAX_IMAGE_BYTES;
  if (VIDEO_MIME.has(file.type)) return MAX_VIDEO_BYTES;
  return 0;
}
