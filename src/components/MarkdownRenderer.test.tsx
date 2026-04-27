// ADR-0010 MarkdownRenderer 회귀 방지 단위 테스트
// 허용 요소 렌더 + 위험 요소 차단 정책을 Vitest + jsdom 으로 검증
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { MarkdownRenderer } from "./MarkdownRenderer";

// ─── 헬퍼 ────────────────────────────────────────────────────────────────────

/** 렌더 결과의 container 엘리먼트를 바로 반환하는 래퍼 */
function renderMd(source: string) {
  return render(<MarkdownRenderer source={source} />);
}

// ─── 허용 요소 렌더 케이스 ────────────────────────────────────────────────────

describe("MarkdownRenderer — 허용 요소 렌더", () => {
  it("헤딩 h1 렌더: # 제목 → <h1>제목</h1>", () => {
    // `# 제목` 입력 시 role=heading level=1 노드가 존재해야 한다
    renderMd("# 제목");
    expect(screen.getByRole("heading", { level: 1, name: "제목" })).toBeInTheDocument();
  });

  it("인라인 강조 렌더: **bold** → <strong>, *italic* → <em>", () => {
    // strong / em 태그가 각각 DOM에 존재해야 한다
    const { container } = renderMd("**bold** *italic*");
    expect(container.querySelector("strong")).toBeInTheDocument();
    expect(container.querySelector("em")).toBeInTheDocument();
  });

  it("인라인 코드 렌더: `code` → <code> 태그", () => {
    // 인라인 코드 입력 시 <code> 태그가 존재해야 한다
    const { container } = renderMd("`code`");
    expect(container.querySelector("code")).toBeInTheDocument();
  });

  it("코드 블록 렌더: 트리플 백틱 → <pre><code> 구조", () => {
    // 펜스 코드 블록은 <pre> 하위에 <code>가 있어야 한다
    const { container } = renderMd("```\nconsole.log('hello');\n```");
    const pre = container.querySelector("pre");
    expect(pre).toBeInTheDocument();
    expect(pre?.querySelector("code")).toBeInTheDocument();
  });

  it("순서 없는 리스트 렌더: - a\\n- b → <ul> 안 <li> 2개", () => {
    // <ul> 하위에 <li> 가 정확히 2개여야 한다
    const { container } = renderMd("- a\n- b");
    const ul = container.querySelector("ul");
    expect(ul).toBeInTheDocument();
    expect(ul?.querySelectorAll("li").length).toBe(2);
  });

  it("순서 리스트 렌더: 1. a\\n2. b → <ol> 안 <li> 2개", () => {
    // <ol> 하위에 <li> 가 정확히 2개여야 한다
    const { container } = renderMd("1. a\n2. b");
    const ol = container.querySelector("ol");
    expect(ol).toBeInTheDocument();
    expect(ol?.querySelectorAll("li").length).toBe(2);
  });

  it("인용 렌더: > quoted → <blockquote>", () => {
    // 인용 블록이 <blockquote> 태그로 렌더돼야 한다
    const { container } = renderMd("> quoted");
    expect(container.querySelector("blockquote")).toBeInTheDocument();
  });

  it("수평선 렌더: --- → <hr>", () => {
    // 수평선이 <hr> 태그로 렌더돼야 한다
    const { container } = renderMd("---");
    expect(container.querySelector("hr")).toBeInTheDocument();
  });

  it("표 렌더 (GFM): | a | b | 형식 → <table>, <thead>, <tbody>", () => {
    // GFM 테이블이 table / thead / tbody 구조로 렌더돼야 한다
    const source = "| a | b |\n|---|---|\n| 1 | 2 |";
    const { container } = renderMd(source);
    expect(container.querySelector("table")).toBeInTheDocument();
    expect(container.querySelector("thead")).toBeInTheDocument();
    expect(container.querySelector("tbody")).toBeInTheDocument();
  });
});

// ─── 보안 케이스 (ADR-0010 차단 정책) ─────────────────────────────────────────

describe("MarkdownRenderer — 보안 차단 정책 (ADR-0010)", () => {
  it("케이스 10: <script> 차단 — DOM에 <script> 노드가 0개여야 한다", () => {
    // raw HTML <script> 태그는 escape 또는 제거되어야 한다
    const { container } = renderMd("Hello <script>alert(1)</script> World");
    expect(container.querySelectorAll("script").length).toBe(0);
  });

  it("케이스 11: <iframe> 차단 — DOM에 <iframe> 노드가 0개여야 한다", () => {
    // raw HTML <iframe> 태그는 escape 또는 제거되어야 한다
    const { container } = renderMd(
      'Hello <iframe src="https://evil.example.com"></iframe> World'
    );
    expect(container.querySelectorAll("iframe").length).toBe(0);
  });

  it("케이스 12: onclick 인라인 이벤트 차단 — <a>에 onclick 속성이 없어야 한다", () => {
    // onclick 속성은 sanitize 후 제거돼야 한다
    const { container } = renderMd(
      '<a href="/" onclick="alert(1)">x</a>'
    );
    const anchor = container.querySelector("a");
    // onclick 속성이 아예 없어야 한다
    // getAttribute 는 속성 없으면 null, 엘리먼트 없으면 undefined — 둘 다 falsy 이므로 toBeFalsy() 사용
    expect(anchor?.getAttribute("onclick") ?? null).toBeNull();
  });

  it("케이스 13: javascript: href 차단 — <a> href가 '#' 이어야 한다", () => {
    // Markdown 링크에 javascript: 프로토콜이 들어오면 '#' 으로 폴백해야 한다
    const { container } = renderMd("[x](javascript:alert(1))");
    const anchor = container.querySelector("a");
    expect(anchor?.getAttribute("href")).toBe("#");
  });

  it("케이스 14: data: href 차단 — <a> href가 '#' 이어야 한다", () => {
    // data: URI 링크는 '#' 으로 폴백해야 한다
    const { container } = renderMd("[x](data:text/html,<h1>xss</h1>)");
    const anchor = container.querySelector("a");
    expect(anchor?.getAttribute("href")).toBe("#");
  });

  it("케이스 15: 외부 링크 자동 보호 — target=_blank, rel에 noopener noreferrer 포함", () => {
    // http(s):// 링크는 target=_blank 와 rel=noopener noreferrer 가 자동 주입돼야 한다
    const { container } = renderMd("[ext](https://example.com)");
    const anchor = container.querySelector("a");
    expect(anchor?.getAttribute("target")).toBe("_blank");
    const rel = anchor?.getAttribute("rel") ?? "";
    expect(rel).toContain("noopener");
    expect(rel).toContain("noreferrer");
  });

  it("케이스 16: 내부 링크는 target 없음 — /admin 링크에 target=_blank 없어야 한다", () => {
    // 상대 경로 내부 링크는 외부 링크 보호 속성 없이 그대로 렌더돼야 한다
    const { container } = renderMd("[in](/admin)");
    const anchor = container.querySelector("a");
    // target 속성이 없거나 _blank 가 아니어야 한다
    expect(anchor?.getAttribute("target")).not.toBe("_blank");
  });

  it("케이스 17: 이미지 https:// 출처 허용 — <img> 가 렌더돼야 한다", () => {
    // https:// 이미지는 허용되어 <img> 태그가 존재해야 한다
    const { container } = renderMd("![](https://cdn.example.com/x.png)");
    expect(container.querySelectorAll("img").length).toBeGreaterThan(0);
  });

  it("케이스 18: 이미지 /uploads/ 출처 허용 — <img> 가 렌더돼야 한다", () => {
    // /uploads/ 경로 이미지는 허용되어 <img> 태그가 존재해야 한다
    const { container } = renderMd("![](/uploads/abc.png)");
    expect(container.querySelectorAll("img").length).toBeGreaterThan(0);
  });

  it("케이스 19: 이미지 http:// 출처 거부 — <img> 가 0개여야 한다", () => {
    // http:// (비 HTTPS) 이미지는 렌더 생략되어 <img> 가 없어야 한다
    const { container } = renderMd("![](http://attacker.example/x.png)");
    expect(container.querySelectorAll("img").length).toBe(0);
  });

  it("케이스 20: 이미지 javascript: 출처 거부 — <img> 가 0개여야 한다", () => {
    // javascript: src 이미지는 렌더 생략되어 <img> 가 없어야 한다
    const { container } = renderMd("![](javascript:alert)");
    expect(container.querySelectorAll("img").length).toBe(0);
  });
});
