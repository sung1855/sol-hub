// src/components/CodeBlock.tsx
// 코드 블록 렌더 — macOS 창 헤더(언어 라벨 + 신호등) + Prism oneDark + 줄번호.
// markdown.develop-on.co.kr 미리보기 스타일 참고. react-syntax-highlighter(Prism) 사용.
// 공개 페이지(MarkdownRenderer, RSC)와 어드민 미리보기(MarkdownLivePreview, client) 공용.
// highlighting은 sanitize 이후 컴포넌트에서 수행 — 입력은 코드 텍스트뿐이라 안전(ADR-0010 유지).
import { PrismLight as SyntaxHighlighter } from "react-syntax-highlighter";
import { oneDark } from "react-syntax-highlighter/dist/esm/styles/prism";

// 언어 등록 — PrismLight는 등록한 언어만 강조(미등록은 plain). 자주 쓰는 언어 큐레이션.
import bash from "react-syntax-highlighter/dist/esm/languages/prism/bash";
import javascript from "react-syntax-highlighter/dist/esm/languages/prism/javascript";
import typescript from "react-syntax-highlighter/dist/esm/languages/prism/typescript";
import jsx from "react-syntax-highlighter/dist/esm/languages/prism/jsx";
import tsx from "react-syntax-highlighter/dist/esm/languages/prism/tsx";
import json from "react-syntax-highlighter/dist/esm/languages/prism/json";
import java from "react-syntax-highlighter/dist/esm/languages/prism/java";
import python from "react-syntax-highlighter/dist/esm/languages/prism/python";
import go from "react-syntax-highlighter/dist/esm/languages/prism/go";
import rust from "react-syntax-highlighter/dist/esm/languages/prism/rust";
import c from "react-syntax-highlighter/dist/esm/languages/prism/c";
import cpp from "react-syntax-highlighter/dist/esm/languages/prism/cpp";
import csharp from "react-syntax-highlighter/dist/esm/languages/prism/csharp";
import php from "react-syntax-highlighter/dist/esm/languages/prism/php";
import ruby from "react-syntax-highlighter/dist/esm/languages/prism/ruby";
import kotlin from "react-syntax-highlighter/dist/esm/languages/prism/kotlin";
import swift from "react-syntax-highlighter/dist/esm/languages/prism/swift";
import sql from "react-syntax-highlighter/dist/esm/languages/prism/sql";
import yaml from "react-syntax-highlighter/dist/esm/languages/prism/yaml";
import css from "react-syntax-highlighter/dist/esm/languages/prism/css";
import scss from "react-syntax-highlighter/dist/esm/languages/prism/scss";
import markup from "react-syntax-highlighter/dist/esm/languages/prism/markup";
import markdown from "react-syntax-highlighter/dist/esm/languages/prism/markdown";
import diff from "react-syntax-highlighter/dist/esm/languages/prism/diff";

// 별칭 → Prism 언어명 정규화
const ALIASES: Record<string, string> = {
  js: "javascript",
  ts: "typescript",
  py: "python",
  rb: "ruby",
  kt: "kotlin",
  cs: "csharp",
  "c++": "cpp",
  sh: "bash",
  shell: "bash",
  zsh: "bash",
  yml: "yaml",
  html: "markup",
  xml: "markup",
  md: "markdown",
};

const LANGS: Record<string, unknown> = {
  bash, javascript, typescript, jsx, tsx, json, java, python, go, rust,
  c, cpp, csharp, php, ruby, kotlin, swift, sql, yaml, css, scss, markup,
  markdown, diff,
};
for (const [name, def] of Object.entries(LANGS)) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  SyntaxHighlighter.registerLanguage(name, def as any);
}

interface Props {
  value: string;
  language?: string;
}

export function CodeBlock({ value, language }: Props) {
  const lang = language ? (ALIASES[language.toLowerCase()] ?? language.toLowerCase()) : "text";

  return (
    <div className="my-4 overflow-hidden rounded-lg border border-slate-700/60 shadow-lg">
      {/* 헤더 — 언어 라벨(좌) + 신호등(우) */}
      <div
        className="flex items-center justify-between px-4 py-2"
        style={{ background: "#21252b", borderBottom: "1px solid rgba(255,255,255,0.06)" }}
      >
        <span
          className="text-[11px] font-semibold uppercase tracking-[0.15em]"
          style={{ color: "rgb(232,195,106)", fontFamily: "var(--font-mono, monospace)" }}
        >
          {language || "code"}
        </span>
        <div className="flex items-center gap-1.5" aria-hidden="true">
          <span className="h-3 w-3 rounded-full" style={{ background: "rgb(255,95,87)" }} />
          <span className="h-3 w-3 rounded-full" style={{ background: "rgb(254,188,46)" }} />
          <span className="h-3 w-3 rounded-full" style={{ background: "rgb(40,200,64)" }} />
        </div>
      </div>

      {/* 코드 — Prism oneDark + 줄번호 */}
      <SyntaxHighlighter
        language={lang}
        style={oneDark}
        showLineNumbers
        wrapLongLines={false}
        customStyle={{
          margin: 0,
          borderRadius: 0,
          padding: "1.25rem",
          background: "#282c34",
          fontSize: "0.85rem",
          lineHeight: 1.7,
        }}
        codeTagProps={{
          style: { fontFamily: "var(--font-mono, monospace)", fontSize: "0.85rem" },
        }}
        lineNumberStyle={{
          minWidth: "2.5em",
          paddingRight: "1.5em",
          textAlign: "right",
          userSelect: "none",
          color: "rgb(92,99,112)",
          fontStyle: "italic",
          fontSize: "0.75rem",
        }}
      >
        {value}
      </SyntaxHighlighter>
    </div>
  );
}
