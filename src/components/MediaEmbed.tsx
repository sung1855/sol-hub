// src/components/MediaEmbed.tsx
// 마크다운 본문의 YouTube 임베드 / 영상 파일 렌더 컴포넌트.
// MarkdownRenderer(서버)와 MarkdownLivePreview(클라이언트) 양쪽에서 재사용.
// "use client" 불필요 — 훅 없는 순수 프레젠테이션 컴포넌트.
//
// 보안: markdown은 sanitize가 허용하는 ![](url) 토큰만 담고, 렌더 시점에
// 이 컴포넌트로 변환한다. iframe src는 추출한 video id로 직접 구성하므로
// 임의 src 주입 불가(ADR-0010 정책 유지 — sanitize 스키마 변경 없음).
import { youTubeEmbedUrl } from "@/lib/markdownMedia";
import { withBase } from "@/lib/basePath";

// 마크다운은 ![](url)을 <p> 안의 <img>로 만든다. 래퍼는 phrasing content인
// <span>(display:block)을 사용해 <p> 내부 무효 중첩(hydration 오류)을 피한다.
export function YouTubeEmbed({ id, title }: { id: string; title?: string }) {
  return (
    <span className="relative my-4 block aspect-video overflow-hidden rounded-lg bg-black">
      <iframe
        src={youTubeEmbedUrl(id)}
        title={title || "YouTube 동영상"}
        loading="lazy"
        allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowFullScreen
        className="absolute inset-0 h-full w-full border-0"
      />
    </span>
  );
}

export function VideoEmbed({ src, title }: { src: string; title?: string }) {
  // /uploads/ 상대 경로는 basePath 적용, https://는 그대로
  const resolved = src.startsWith("/") ? withBase(src) : src;
  return (
    <video
      src={resolved}
      controls
      preload="metadata"
      title={title}
      className="my-4 max-w-full rounded-lg"
    />
  );
}
