"use client";
// src/components/MarkdownLivePreview.tsx
// 어드민 폼의 라이브 미리보기 전용 동기 Markdown 렌더러.
// MarkdownRenderer(SSR + shiki async)는 클라이언트 컴포넌트 안에서 호출 불가하므로,
// 분할/미리보기 탭에서는 본 lite 버전을 사용한다.
//
// 차이점
// - shiki / rehype-pretty-code 미적용 (코드블록은 plain). 공개 상세 페이지에서는 shiki 적용된 버전 표시.
// - sanitize 정책(ADR-0010)·링크/이미지 가드는 동일.
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import type { Options as SanitizeSchema } from "rehype-sanitize";
import { cn } from "@/lib/utils";
import { withBase } from "@/lib/basePath";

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
            if (
              typeof src !== "string" ||
              !/^(https:\/\/|\/uploads\/)/i.test(src)
            ) {
              return null;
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
