// ADR-0010 — react-markdown + rehype-sanitize 기반 Markdown 렌더러 (서버 컴포넌트)
// M2-6: shiki + rehype-pretty-code 신택스 하이라이팅 추가
// M2-10: @tailwindcss/typography prose 클래스 도입 — arbitrary descendant variant 제거
// 처리 순서: rehypePrettyCode(shiki 색상 span 생성) → rehypeSanitize(허용 속성 필터링)
import { MarkdownAsync } from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import type { Options as SanitizeSchema } from "rehype-sanitize";
import { cn } from "@/lib/utils";
import { withBase } from "@/lib/basePath";
import { getYouTubeId, isVideoUrl } from "@/lib/markdownMedia";
import { YouTubeEmbed, VideoEmbed } from "@/components/MediaEmbed";
import { CodeBlock } from "@/components/CodeBlock";

// ADR-0010 허용 노드 / 차단 노드 정책 반영
// defaultSchema(GitHub schema) 기준으로 위험 태그 명시적 차단 + 프로토콜 화이트리스트 유지
// ADR-0019: 코드 강조는 sanitize 이후 React 컴포넌트(CodeBlock, react-syntax-highlighter)에서 수행.
//   파이프라인은 코드 텍스트 + language-* 클래스만 보존하면 됨(아래 code/pre 오버라이드 참조).
const sanitizeSchema: SanitizeSchema = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    a: [
      ...(defaultSchema.attributes?.a ?? []),
      // target, rel은 react-markdown components.a 커스텀에서 직접 주입 — sanitize 허용만 선언
      ["target"],
      ["rel"],
    ],
    img: [...(defaultSchema.attributes?.img ?? [])],
    // 코드 블록 언어 인식용 className(language-*) 보존 — CodeBlock 오버라이드가 사용.
    // ADR-0019: 강조 색상은 sanitize 이후 컴포넌트에서 주입하므로 style/data-* 허용 불필요(보안 강화).
    code: [...(defaultSchema.attributes?.code ?? []), ["className"]],
  },
  // script / iframe / object / embed / style 명시적 차단 (defense in depth)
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

// prose 스타일 클래스 — M2-10: @tailwindcss/typography prose 클래스로 단순화
// prose: 기본 타이포그래피 스타일, dark:prose-invert: 다크 모드 자동 반전
// 브랜드 링크 색상: prose-a:text-indigo-600 / hover:prose-a:text-indigo-700 (ADR-0013)
// prose-slate: slate 톤 베이스 팔레트
// shiki 코드블록 충돌 방지:
//   - prose-pre:bg-transparent: shiki가 inline style로 배경색을 주입하므로 prose default 제거
//   - prose-pre:p-0: padding을 0으로 리셋 후 globals.css shiki 스타일에 위임
//   - not-prose는 미사용 — shiki figure 래퍼 없이 <pre> 직접 출력 시 충돌 없음
const proseClass =
  "prose prose-slate dark:prose-invert" +
  // 링크 색상 — indigo-600 브랜드 일관성 (ADR-0013)
  " prose-a:text-indigo-600 hover:prose-a:text-indigo-700" +
  // shiki dual-theme 코드블록 충돌 방지 — prose가 주입하는 pre 배경/패딩 제거
  // globals.css의 shiki CSS 변수(--shiki-light-bg / --shiki-dark-bg)가 실제 배경색 담당
  " prose-pre:bg-transparent prose-pre:p-0" +
  // pre 안 code — shiki inline style 우선 적용되도록 prose 기본 배경 리셋
  " prose-code:before:content-none prose-code:after:content-none";

interface Props {
  source: string;
  className?: string;
}

export async function MarkdownRenderer({ source, className }: Props) {
  return (
    <div className={cn(proseClass, className)}>
      <MarkdownAsync
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[[rehypeSanitize, sanitizeSchema]]}
        components={{
          // 코드 블록 — language-* 클래스가 있거나 줄바꿈 포함 시 CodeBlock(Prism oneDark)로 렌더.
          // 인라인 코드는 기본 <code> 유지.
          code: ({ className: cls, children }) => {
            const text = String(children ?? "");
            const match = /language-(\w+)/.exec(cls || "");
            const isBlock = !!match || text.includes("\n");
            if (!isBlock) {
              return <code className={cls}>{children}</code>;
            }
            return <CodeBlock language={match?.[1]} value={text.replace(/\n$/, "")} />;
          },
          // 코드 블록 래퍼 <pre>는 CodeBlock이 자체 컨테이너를 가지므로 제거(이중 pre 방지)
          pre: ({ children }) => <>{children}</>,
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
          // 이미지/미디어 — ![](url) 토큰을 출처·종류에 따라 변환
          // (YouTube → iframe 임베드, 영상 파일 → <video>, 그 외 → <img>)
          img: ({ src, alt, ...rest }) => {
            if (typeof src !== "string") return null;
            // YouTube URL → privacy-enhanced 임베드
            const ytId = getYouTubeId(src);
            if (ytId) return <YouTubeEmbed id={ytId} title={alt || undefined} />;
            // ADR-0010: https:// 또는 /uploads/ 출처만 허용
            if (!/^(https:\/\/|\/uploads\/)/i.test(src)) {
              // 허용되지 않는 출처 — 렌더 생략
              return null;
            }
            // 영상 파일(mp4/webm/mov) → <video>
            if (isVideoUrl(src)) {
              return <VideoEmbed src={src} title={alt || undefined} />;
            }
            // Markdown 컨텐츠는 width/height 메타 없음 — next/image LCP 최적화 효과 미미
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
      </MarkdownAsync>
    </div>
  );
}
