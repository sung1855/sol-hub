// ADR-0010 — react-markdown + rehype-sanitize 기반 Markdown 렌더러 (서버 컴포넌트)
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import type { Options as SanitizeSchema } from "rehype-sanitize";
import { cn } from "@/lib/utils";

// ADR-0010 허용 노드 / 차단 노드 정책 반영
// defaultSchema(GitHub schema) 기준으로 위험 태그 명시적 차단 + 프로토콜 화이트리스트 유지
const sanitizeSchema: SanitizeSchema = {
  ...defaultSchema,
  // a / img 속성 화이트리스트 강화
  attributes: {
    ...defaultSchema.attributes,
    a: [
      ...(defaultSchema.attributes?.a ?? []),
      // target, rel은 react-markdown components.a 커스텀에서 직접 주입 — sanitize 허용만 선언
      ["target"],
      ["rel"],
    ],
    img: [
      ...(defaultSchema.attributes?.img ?? []),
    ],
  },
  // script / iframe / object / embed / style 명시적 차단 (defaultSchema에 이미 없지만 defense in depth)
  tagNames: (defaultSchema.tagNames ?? []).filter(
    (t) => !["script", "iframe", "object", "embed", "style"].includes(t)
  ),
  // href / src 프로토콜은 defaultSchema의 protocols 정의 그대로 사용
  // (http, https, mailto 등 화이트리스트 — javascript: / data: 자동 차단)
};

// 외부 링크 판별 (http:// 또는 https://로 시작하면 외부로 간주)
function isExternalUrl(href: string | undefined): boolean {
  if (!href) return false;
  return /^https?:\/\//i.test(href);
}

// prose 스타일 클래스 — ADR-0010 §스타일링 (typography 미사용, 직접 정의)
// Tailwind v4 arbitrary descendant variant ([&_태그]:) 사용
// 다크 변형 추가 — DESIGN_SYSTEM §1.2 / ADR-0013
const proseClass =
  "text-base text-slate-700 dark:text-slate-300 leading-relaxed" +
  // 헤딩 — 다크에서 밝은 색
  " [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:mt-8 [&_h1]:mb-4 [&_h1]:text-slate-900 dark:[&_h1]:text-slate-50" +
  " [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:mt-6 [&_h2]:mb-3 [&_h2]:text-slate-900 dark:[&_h2]:text-slate-50" +
  " [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:mt-5 [&_h3]:mb-2 [&_h3]:text-slate-900 dark:[&_h3]:text-slate-50" +
  " [&_p]:my-3" +
  // strong — 다크에서 밝은 강조
  " [&_strong]:font-semibold [&_strong]:text-slate-900 dark:[&_strong]:text-slate-50" +
  " [&_em]:italic" +
  // 링크 — indigo는 라이트·다크 동일 (ADR-0013 브랜드 일관성)
  " [&_a]:text-indigo-600 [&_a]:underline [&_a]:underline-offset-2 hover:[&_a]:text-indigo-700" +
  " [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:my-3" +
  " [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:my-3" +
  " [&_li]:my-1" +
  // blockquote — 다크 보더/텍스트
  " [&_blockquote]:border-l-4 [&_blockquote]:border-slate-300 dark:[&_blockquote]:border-slate-600 [&_blockquote]:pl-4 [&_blockquote]:italic [&_blockquote]:text-slate-600 dark:[&_blockquote]:text-slate-400 [&_blockquote]:my-4" +
  // 인라인 코드 — 다크 배경/텍스트
  " [&_code]:bg-slate-100 dark:[&_code]:bg-slate-800 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded [&_code]:text-sm [&_code]:font-mono [&_code]:text-slate-800 dark:[&_code]:text-slate-200" +
  // 코드 블록 — 다크 배경
  " [&_pre]:bg-slate-100 dark:[&_pre]:bg-slate-800 [&_pre]:p-4 [&_pre]:rounded-lg [&_pre]:overflow-x-auto [&_pre]:my-4" +
  " [&_pre_code]:bg-transparent [&_pre_code]:p-0" +
  // 구분선 — 다크 보더
  " [&_hr]:border-slate-200 dark:[&_hr]:border-slate-700 [&_hr]:my-6" +
  // 표 — 다크 보더/헤더 배경
  " [&_table]:w-full [&_table]:my-4 [&_table]:border-collapse" +
  " [&_th]:border [&_th]:border-slate-300 dark:[&_th]:border-slate-600 [&_th]:bg-slate-50 dark:[&_th]:bg-slate-800 [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:font-semibold" +
  " [&_td]:border [&_td]:border-slate-300 dark:[&_td]:border-slate-600 [&_td]:px-3 [&_td]:py-2";

interface Props {
  source: string;
  className?: string;
}

export function MarkdownRenderer({ source, className }: Props) {
  return (
    <div className={cn(proseClass, className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[[rehypeSanitize, sanitizeSchema]]}
        components={{
          // 링크 — 외부 URL 자동 target=_blank / rel=noopener noreferrer 주입
          a: ({ href, children, ...rest }) => {
            const external = isExternalUrl(href);
            // 추가 런타임 가드 — sanitize 우회 방지 (javascript: / data: 등 차단)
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
          // 이미지 — ADR-0010: https:// 또는 /uploads/ 출처만 허용
          img: ({ src, alt, ...rest }) => {
            if (
              typeof src !== "string" ||
              !/^(https:\/\/|\/uploads\/)/i.test(src)
            ) {
              // 허용되지 않는 출처 — 렌더 생략
              return null;
            }
            // Markdown 컨텐츠는 width/height 메타 없음 — next/image LCP 최적화 효과 미미
            return (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                {...rest}
                src={src}
                alt={alt ?? ""}
                loading="lazy"
                className="rounded-lg my-4"
              />
            );
          },
        }}
      >
        {source}
      </ReactMarkdown>
    </div>
  );
}
