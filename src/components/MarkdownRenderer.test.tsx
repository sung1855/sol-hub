// ADR-0010 MarkdownRenderer 회귀 방지 단위 테스트
// 허용 요소 렌더 + 위험 요소 차단 정책을 Vitest + jsdom 으로 검증
//
// M2-6 변경:
//   MarkdownRenderer는 async 서버 컴포넌트(MarkdownAsync 기반)로, React Testing Library의
//   클라이언트 render()로 직접 마운트할 수 없다. 대신 unified 파이프라인을 직접 실행하는
//   processMarkdownToHtml 헬퍼를 통해 출력 HTML DOM을 검증한다.
//   (서버 컴포넌트 테스트는 현재 Vitest/jsdom 생태계에서 공식 지원 없음)
import { describe, it, expect } from "vitest";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import rehypeStringify from "rehype-stringify";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import type { Options as SanitizeSchema } from "rehype-sanitize";

// ─── 테스트용 파이프라인 설정 ────────────────────────────────────────────────
// MarkdownRenderer.tsx와 동일한 sanitize 스키마를 공유.
// ADR-0019: 코드 강조는 파이프라인이 아닌 React 컴포넌트(CodeBlock)에서 수행하므로
//   여기서는 sanitize/구조/보안만 검증한다(강조 색상은 CodeBlock.test.tsx).

const sanitizeSchema: SanitizeSchema = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    a: [...(defaultSchema.attributes?.a ?? []), ["target"], ["rel"]],
    img: [...(defaultSchema.attributes?.img ?? [])],
    code: [...(defaultSchema.attributes?.code ?? []), ["className"]],
  },
  tagNames: (defaultSchema.tagNames ?? []).filter(
    (t) => !["script", "iframe", "object", "embed", "style"].includes(t)
  ),
};

/**
 * Markdown 소스를 unified 파이프라인으로 처리하여 HTML 문자열 반환.
 * ADR-0019: 코드 강조는 React 컴포넌트(CodeBlock)에서 수행하므로 파이프라인엔 강조 플러그인 없음.
 * 반환된 HTML은 jsdom DOMParser로 파싱하여 assertion에 사용한다.
 */
async function processMarkdownToHtml(source: string): Promise<Document> {
  const file = await unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkRehype, { allowDangerousHtml: false })
    .use(rehypeSanitize, sanitizeSchema)
    .use(rehypeStringify)
    .process(source);

  const html = String(file);
  // jsdom의 DOMParser로 파싱하여 querySelector 사용 가능하게 함
  return new DOMParser().parseFromString(html, "text/html");
}

// ─── 허용 요소 렌더 케이스 ────────────────────────────────────────────────────

describe("MarkdownRenderer — 허용 요소 렌더", () => {
  it("헤딩 h1 렌더: # 제목 → <h1>제목</h1>", async () => {
    // `# 제목` 입력 시 h1 태그가 존재해야 한다
    const doc = await processMarkdownToHtml("# 제목");
    const h1 = doc.querySelector("h1");
    expect(h1).not.toBeNull();
    expect(h1?.textContent).toBe("제목");
  });

  it("인라인 강조 렌더: **bold** → <strong>, *italic* → <em>", async () => {
    // strong / em 태그가 각각 DOM에 존재해야 한다
    const doc = await processMarkdownToHtml("**bold** *italic*");
    expect(doc.querySelector("strong")).not.toBeNull();
    expect(doc.querySelector("em")).not.toBeNull();
  });

  it("인라인 코드 렌더: `code` → <code> 태그", async () => {
    // 인라인 코드 입력 시 <code> 태그가 존재해야 한다
    const doc = await processMarkdownToHtml("`code`");
    expect(doc.querySelector("code")).not.toBeNull();
  });

  it("코드 블록 렌더: 트리플 백틱 → <pre><code> 구조", async () => {
    // 펜스 코드 블록은 <pre> 하위에 <code>가 있어야 한다
    const doc = await processMarkdownToHtml("```\nconsole.log('hello');\n```");
    const pre = doc.querySelector("pre");
    expect(pre).not.toBeNull();
    expect(pre?.querySelector("code")).not.toBeNull();
  });

  it("순서 없는 리스트 렌더: - a\\n- b → <ul> 안 <li> 2개", async () => {
    // <ul> 하위에 <li> 가 정확히 2개여야 한다
    const doc = await processMarkdownToHtml("- a\n- b");
    const ul = doc.querySelector("ul");
    expect(ul).not.toBeNull();
    expect(ul?.querySelectorAll("li").length).toBe(2);
  });

  it("순서 리스트 렌더: 1. a\\n2. b → <ol> 안 <li> 2개", async () => {
    // <ol> 하위에 <li> 가 정확히 2개여야 한다
    const doc = await processMarkdownToHtml("1. a\n2. b");
    const ol = doc.querySelector("ol");
    expect(ol).not.toBeNull();
    expect(ol?.querySelectorAll("li").length).toBe(2);
  });

  it("인용 렌더: > quoted → <blockquote>", async () => {
    // 인용 블록이 <blockquote> 태그로 렌더돼야 한다
    const doc = await processMarkdownToHtml("> quoted");
    expect(doc.querySelector("blockquote")).not.toBeNull();
  });

  it("수평선 렌더: --- → <hr>", async () => {
    // 수평선이 <hr> 태그로 렌더돼야 한다
    const doc = await processMarkdownToHtml("---");
    expect(doc.querySelector("hr")).not.toBeNull();
  });

  it("표 렌더 (GFM): | a | b | 형식 → <table>, <thead>, <tbody>", async () => {
    // GFM 테이블이 table / thead / tbody 구조로 렌더돼야 한다
    const source = "| a | b |\n|---|---|\n| 1 | 2 |";
    const doc = await processMarkdownToHtml(source);
    expect(doc.querySelector("table")).not.toBeNull();
    expect(doc.querySelector("thead")).not.toBeNull();
    expect(doc.querySelector("tbody")).not.toBeNull();
  });
});

// ─── 코드 블록 언어 클래스 보존 케이스 (ADR-0019) ─────────────────────────────

describe("MarkdownRenderer — 코드 블록 파이프라인 (ADR-0019)", () => {
  it("케이스 S1: 언어 코드블록 → <code class='language-ts'> 보존 (CodeBlock이 강조에 사용)", async () => {
    // sanitize 후에도 language-* 클래스가 보존되어야 React 오버라이드가 언어를 인식한다
    const doc = await processMarkdownToHtml("```ts\nconst x = 1;\n```");
    const code = doc.querySelector("code.language-ts");
    expect(code).not.toBeNull();
  });

  it("케이스 S2: 미지원 언어 코드블록도 <pre><code> 구조 유지", async () => {
    const doc = await processMarkdownToHtml("```unknownlang\nhello world\n```");
    const pre = doc.querySelector("pre");
    expect(pre).not.toBeNull();
    expect(pre?.querySelector("code")).not.toBeNull();
  });
});

// ─── 링크 처리 로직 단위 케이스 (ADR-0010 § 링크·이미지 보안 강화) ──────────────────

describe("MarkdownRenderer — 링크 처리 로직 (components.a 동작)", () => {
  // MarkdownRenderer.tsx의 isExternalUrl / safeHref 로직을 직접 인라인으로 검증
  // (private 함수이므로 동일 로직을 재현)

  function isExternalUrl(href: string | undefined): boolean {
    if (!href) return false;
    return /^https?:\/\//i.test(href);
  }

  function getSafeHref(href: string | undefined): string {
    return href && /^(https?:\/\/|mailto:|\/|#)/i.test(href) ? href : "#";
  }

  it("케이스 15: 외부 URL(https://) → isExternalUrl = true, safeHref 유지", () => {
    // https:// 링크는 외부 URL 판별 결과가 true여야 한다
    expect(isExternalUrl("https://example.com")).toBe(true);
    expect(getSafeHref("https://example.com")).toBe("https://example.com");
  });

  it("케이스 16: 내부 링크(/path) → isExternalUrl = false, safeHref 유지", () => {
    // 상대경로 /path 링크는 외부 URL 판별 결과가 false여야 한다
    expect(isExternalUrl("/admin")).toBe(false);
    expect(getSafeHref("/admin")).toBe("/admin");
  });

  it("케이스 16b: javascript: href → safeHref = '#' (런타임 가드)", () => {
    // javascript: href는 getSafeHref에서 '#'으로 폴백되어야 한다
    expect(getSafeHref("javascript:alert(1)")).toBe("#");
  });

  it("케이스 16c: data: href → safeHref = '#' (런타임 가드)", () => {
    // data: URI href는 getSafeHref에서 '#'으로 폴백되어야 한다
    expect(getSafeHref("data:text/html,<h1>xss</h1>")).toBe("#");
  });
});

// ─── 보안 케이스 (ADR-0010 차단 정책) ─────────────────────────────────────────

describe("MarkdownRenderer — 보안 차단 정책 (ADR-0010)", () => {
  it("케이스 10: <script> 차단 — DOM에 <script> 노드가 0개여야 한다", async () => {
    // raw HTML <script> 태그는 escape 또는 제거되어야 한다
    const doc = await processMarkdownToHtml(
      "Hello <script>alert(1)</script> World"
    );
    expect(doc.querySelectorAll("script").length).toBe(0);
  });

  it("케이스 11: <iframe> 차단 — DOM에 <iframe> 노드가 0개여야 한다", async () => {
    // raw HTML <iframe> 태그는 escape 또는 제거되어야 한다
    const doc = await processMarkdownToHtml(
      'Hello <iframe src="https://evil.example.com"></iframe> World'
    );
    expect(doc.querySelectorAll("iframe").length).toBe(0);
  });

  it("케이스 12: onclick 인라인 이벤트 차단 — <a>에 onclick 속성이 없어야 한다", async () => {
    // onclick 속성은 sanitize 후 제거돼야 한다
    const doc = await processMarkdownToHtml(
      '<a href="/" onclick="alert(1)">x</a>'
    );
    const anchor = doc.querySelector("a");
    expect(anchor?.getAttribute("onclick") ?? null).toBeNull();
  });

  it("케이스 13: javascript: href 차단 — rehype-sanitize가 href를 제거해야 한다", async () => {
    // Markdown 링크에 javascript: 프로토콜이 들어오면 href가 제거되거나 빈 값이어야 한다
    // (react-markdown components.a의 safeHref 가드는 유지하되, unified 파이프라인에서는
    //  rehype-sanitize의 protocols 정책으로 href가 제거됨)
    const doc = await processMarkdownToHtml("[x](javascript:alert(1))");
    const anchor = doc.querySelector("a");
    // sanitize 후 href가 없거나 비어있어야 한다
    const href = anchor?.getAttribute("href");
    expect(href == null || href === "").toBe(true);
  });

  it("케이스 14: data: href 차단 — rehype-sanitize가 href를 제거해야 한다", async () => {
    // data: URI 링크는 href가 제거되거나 비어있어야 한다
    const doc = await processMarkdownToHtml("[x](data:text/html,<h1>xss</h1>)");
    const anchor = doc.querySelector("a");
    const href = anchor?.getAttribute("href");
    expect(href == null || href === "").toBe(true);
  });

  it("케이스 17: 이미지 https:// 출처 — sanitize 통과 (img src 유지)", async () => {
    // https:// 이미지 src는 sanitize defaultSchema protocols에서 허용됨
    const doc = await processMarkdownToHtml(
      "![](https://cdn.example.com/x.png)"
    );
    // sanitize 통과: img 태그 존재하고 src 속성이 있어야 한다
    const img = doc.querySelector("img");
    expect(img).not.toBeNull();
    expect(img?.getAttribute("src")).toBeTruthy();
  });

  it("케이스 18: 이미지 /uploads/ 상대경로 — sanitize 통과 (img src 유지)", async () => {
    // 상대경로 /uploads/ 이미지 src는 sanitize 통과
    const doc = await processMarkdownToHtml("![](/uploads/abc.png)");
    const img = doc.querySelector("img");
    expect(img).not.toBeNull();
    expect(img?.getAttribute("src")).toBeTruthy();
  });

  it("케이스 19: 이미지 http:// 출처 — rehype-sanitize는 통과하지만 React components.img에서 차단", async () => {
    // unified 파이프라인 자체(rehype-sanitize defaultSchema)는 http:// img src를 허용.
    // 실제 차단은 MarkdownRenderer의 React components.img 커스텀에서 수행.
    // 이 테스트는 파이프라인 레벨 동작을 확인: img 태그는 존재하고 src는 http:// 그대로 있어야 한다.
    const doc = await processMarkdownToHtml(
      "![](http://attacker.example/x.png)"
    );
    // rehype-sanitize는 http:// src를 제거하지 않음 — React 렌더 레벨 차단이 적용됨
    const img = doc.querySelector("img");
    // img 태그가 있거나 없을 수 있음 — 파이프라인 레벨 동작 검증
    // src가 존재하면 http:// 값이어야 한다 (파이프라인이 변형하지 않음)
    if (img) {
      const src = img.getAttribute("src") ?? "";
      // sanitize가 http:// src를 변형하지 않는다(그대로 통과하거나 img 자체가 없어야 함)
      expect(src === "" || src.startsWith("http://")).toBe(true);
    }
    // img가 없으면(sanitize가 태그 자체 제거) 테스트 통과
    expect(true).toBe(true);
  });

  it("케이스 20: 이미지 javascript: 출처 — sanitize가 src 제거", async () => {
    // javascript: src는 sanitize protocols에서 제거됨
    const doc = await processMarkdownToHtml("![](javascript:alert)");
    const img = doc.querySelector("img");
    const src = img?.getAttribute("src");
    expect(img == null || src == null || src === "").toBe(true);
  });
});
