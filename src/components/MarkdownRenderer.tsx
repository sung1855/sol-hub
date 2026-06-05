// ADR-0010 — react-markdown + rehype-sanitize 기반 Markdown 렌더러 (서버 컴포넌트)
// M2-6: shiki + rehype-pretty-code 신택스 하이라이팅 추가
// M2-10: @tailwindcss/typography prose 클래스 도입 — arbitrary descendant variant 제거
// 처리 순서: rehypePrettyCode(shiki 색상 span 생성) → rehypeSanitize(허용 속성 필터링)
import { MarkdownAsync } from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import type { Options as SanitizeSchema } from "rehype-sanitize";
import rehypePrettyCode from "rehype-pretty-code";
import type { Options as PrettyCodeOptions } from "rehype-pretty-code";
import { cn } from "@/lib/utils";
import { withBase } from "@/lib/basePath";

// shiki 이중 테마 설정 — github-light (라이트) / github-dark (다크)
// dual theme 출력 시 --shiki-light / --shiki-dark CSS 변수로 색상을 인라인 주입
// globals.css의 shiki dual-theme CSS로 .dark 클래스에서 다크 색상 활성화
const prettyCodeOptions: PrettyCodeOptions = {
  // 라이트·다크 이중 테마 — rehype-pretty-code dual theme 패턴
  theme: {
    light: "github-light",
    dark: "github-dark",
  },
  // 테마 배경색 유지 (shiki-light-bg / shiki-dark-bg 변수 출력)
  keepBackground: true,
  // 미지원 언어는 plaintext 폴백
  defaultLang: "plaintext",
};

// ADR-0010 허용 노드 / 차단 노드 정책 반영
// defaultSchema(GitHub schema) 기준으로 위험 태그 명시적 차단 + 프로토콜 화이트리스트 유지
// M2-6: shiki가 생성하는 인라인 style / data-* 속성 허용 추가
//        (shiki inline style은 color 값만 — 외부 fetch/스크립트 없음, 위험 낮음)
const sanitizeSchema: SanitizeSchema = {
  ...defaultSchema,
  // a / img / shiki 관련 속성 화이트리스트 강화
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
    // shiki가 색상 span에 style 속성을 주입 — color 값만이므로 허용
    span: [
      ...(defaultSchema.attributes?.span ?? []),
      ["style"],
      ["className"],
    ],
    // 코드 블록 메타데이터 — rehype-pretty-code data-language / data-theme 등
    code: [
      ...(defaultSchema.attributes?.code ?? []),
      ["style"],
      ["className"],
      ["data-language"],
      ["data-theme"],
    ],
    pre: [
      ...(defaultSchema.attributes?.pre ?? []),
      ["style"],
      ["className"],
      ["data-language"],
      ["data-theme"],
    ],
    // rehype-pretty-code가 <figure> 래퍼를 생성하는 경우를 대비
    figure: [
      ...(defaultSchema.attributes?.figure ?? []),
      ["data-rehype-pretty-code-figure"],
      ["className"],
    ],
  },
  // tagNames: figure를 허용 태그 목록에 추가 (defaultSchema에 없을 수 있음)
  tagNames: [
    ...(defaultSchema.tagNames ?? []).filter(
      // script / iframe / object / embed / style 명시적 차단 (defense in depth)
      (t) => !["script", "iframe", "object", "embed", "style"].includes(t)
    ),
    // rehype-pretty-code 래퍼 태그 — 아직 없으면 추가
    ...(!( defaultSchema.tagNames ?? []).includes("figure") ? ["figure"] : []),
  ],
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

// M2-6: rehype-pretty-code는 비동기 플러그인 — async 서버 컴포넌트로 선언
// MarkdownAsync를 사용하여 await 지원 (react-markdown v10 API)
export async function MarkdownRenderer({ source, className }: Props) {
  return (
    <div className={cn(proseClass, className)}>
      <MarkdownAsync
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[
          // 순서 중요: pretty-code 먼저(shiki 색상 span 생성) → sanitize 나중(허용 속성 필터)
          // sanitize 스키마에 span/code/pre의 style/data-* 속성 허용 추가됨 (위 sanitizeSchema 참조)
          [rehypePrettyCode, prettyCodeOptions],
          [rehypeSanitize, sanitizeSchema],
        ]}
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
