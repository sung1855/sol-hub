"use client";
// src/components/MarkdownLivePreview.tsx
// 어드민 폼의 라이브 미리보기 전용 동기 Markdown 렌더러.
// MarkdownRenderer(SSR async)는 클라이언트 컴포넌트 안에서 호출 불가하므로
// 분할/미리보기 탭에서는 본 동기 버전을 사용한다.
//
// ADR-0019: 코드 강조는 공개 페이지와 동일하게 CodeBlock(react-syntax-highlighter, sync)으로
//   처리 → 미리보기가 실제 출력과 일치. sanitize 정책(ADR-0010)·링크/이미지 가드는 동일.
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import type { Options as SanitizeSchema } from "rehype-sanitize";
import { cn } from "@/lib/utils";
import { withBase } from "@/lib/basePath";
import { getYouTubeId, isVideoUrl } from "@/lib/markdownMedia";
import { YouTubeEmbed, VideoEmbed } from "@/components/MediaEmbed";
import { CodeBlock } from "@/components/CodeBlock";

// shiki 미사용이라 inline style/data-* 화이트리스트는 필요 없음.
// 단, prose-* 스타일 일관성을 위해 className 정도만 허용.
const sanitizeSchema: SanitizeSchema = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    a: [...(defaultSchema.attributes?.a ?? []), ["target"], ["rel"]],
  },
  tagNames: (defaultSchema.tagNames ?? []).filter(
    (t) => !["script", "iframe", "object", "embed", "style"].includes(t)
  ),
};

// 외부 링크 판별
function isExternalUrl(href: string | undefined): boolean {
  if (!href) return false;
  return /^https?:\/\//i.test(href);
}

// MarkdownRenderer와 동일한 prose 스타일을 사용해 분할 모드에서 시각이 일관되도록.
const proseClass =
  "prose prose-slate dark:prose-invert" +
  " prose-a:text-indigo-600 hover:prose-a:text-indigo-700" +
  " prose-pre:bg-slate-100 dark:prose-pre:bg-slate-800";

interface Props {
  source: string;
  className?: string;
}

export function MarkdownLivePreview({ source, className }: Props) {
  return (
    <div className={cn(proseClass, className)}>
      <Markdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[[rehypeSanitize, sanitizeSchema]]}
        components={{
          // 코드 블록 — 공개 페이지와 동일한 CodeBlock(Prism oneDark). 인라인 코드는 기본 유지.
          code: ({ className: cls, children }) => {
            const text = String(children ?? "");
            const match = /language-(\w+)/.exec(cls || "");
            const isBlock = !!match || text.includes("\n");
            if (!isBlock) {
              return <code className={cls}>{children}</code>;
            }
            return <CodeBlock language={match?.[1]} value={text.replace(/\n$/, "")} />;
          },
          pre: ({ children }) => <>{children}</>,
          a: ({ href, children, ...rest }) => {
            const external = isExternalUrl(href);
            const safeHref =
              href && /^(https?:\/\/|mailto:|\/|#)/i.test(href) ? href : "#";
            return external ? (
              <a
                {...rest}
                href={safeHref}
                target="_blank"
                rel="noopener noreferrer"
              >
                {children}
              </a>
            ) : (
              <a {...rest} href={safeHref}>
                {children}
              </a>
            );
          },
          img: ({ src, alt, ...rest }) => {
            if (typeof src !== "string") return null;
            // YouTube URL → 임베드
            const ytId = getYouTubeId(src);
            if (ytId) return <YouTubeEmbed id={ytId} title={alt || undefined} />;
            if (!/^(https:\/\/|\/uploads\/)/i.test(src)) {
              return null;
            }
            // 영상 파일 → <video>
            if (isVideoUrl(src)) {
              return <VideoEmbed src={src} title={alt || undefined} />;
            }
            return (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                {...rest}
                src={src.startsWith("/") ? withBase(src) : src}
                alt={alt ?? ""}
                loading="lazy"
                className="rounded-lg my-4"
              />
            );
          },
        }}
      >
        {source}
      </Markdown>
    </div>
  );
}
