// src/components/CodeBlock.test.tsx
// CodeBlock 렌더 단위 테스트 — 언어 라벨 / 신호등 / 줄번호 / 구문 강조 출력
import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { CodeBlock } from "./CodeBlock";

describe("CodeBlock", () => {
  const java = "public class A {\n  int x = 1;\n}";

  it("언어 라벨을 헤더에 표시한다", () => {
    const { container } = render(<CodeBlock language="java" value={java} />);
    expect(container.textContent).toContain("java");
  });

  it("신호등 점 3개를 렌더한다", () => {
    const { container } = render(<CodeBlock language="java" value={java} />);
    expect(container.querySelectorAll(".rounded-full").length).toBe(3);
  });

  it("코드 텍스트와 줄번호를 렌더한다", () => {
    const { container } = render(<CodeBlock language="java" value={java} />);
    // 코드 본문이 강조되어 텍스트로 존재
    expect(container.textContent).toContain("public");
    expect(container.textContent).toContain("class");
    // showLineNumbers → 줄번호 1,2,3
    const lineNumbers = container.querySelectorAll(
      ".react-syntax-highlighter-line-number"
    );
    expect(lineNumbers.length).toBe(3);
  });

  it("구문 강조 색상 span(token)을 생성한다", () => {
    const { container } = render(<CodeBlock language="java" value={java} />);
    // Prism이 token span에 inline color style을 주입
    const colored = container.querySelector("code span[style*='color']");
    expect(colored).not.toBeNull();
  });

  it("언어 미지정도 안전하게 렌더된다", () => {
    const { container } = render(<CodeBlock value={"plain text\nsecond line"} />);
    expect(container.textContent).toContain("plain text");
  });
});
