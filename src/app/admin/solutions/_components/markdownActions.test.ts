// src/app/admin/solutions/_components/markdownActions.test.ts
// Markdown 텍스트 변형 헬퍼 단위 테스트
import { describe, it, expect } from "vitest";
import {
  wrapSelection,
  prefixLines,
  insertBlock,
  insertLink,
  insertTable,
  insertImage,
} from "./markdownActions";

describe("wrapSelection", () => {
  it("선택 텍스트를 마커로 감싸고 내부를 선택한다", () => {
    // "hello world" 에서 "world"(6~11) 선택 → **world**, 내부 'world' 선택
    const r = wrapSelection("hello world", 6, 11, "**");
    expect(r.value).toBe("hello **world**");
    expect(r.value.slice(r.selectionStart, r.selectionEnd)).toBe("world");
  });

  it("선택이 없으면 placeholder 를 넣고 그 부분을 선택한다", () => {
    const r = wrapSelection("", 0, 0, "**", "텍스트");
    expect(r.value).toBe("**텍스트**");
    expect(r.value.slice(r.selectionStart, r.selectionEnd)).toBe("텍스트");
  });
});

describe("prefixLines", () => {
  it("선택한 한 줄 앞에 prefix 를 붙인다", () => {
    const r = prefixLines("title", 0, 5, "## ");
    expect(r.value).toBe("## title");
  });

  it("여러 줄 각각에 prefix 를 붙인다", () => {
    const v = "a\nb\nc";
    const r = prefixLines(v, 0, v.length, "- ");
    expect(r.value).toBe("- a\n- b\n- c");
  });

  it("순서 목록은 줄 번호를 동적으로 매긴다", () => {
    const v = "a\nb\nc";
    const r = prefixLines(v, 0, v.length, (i) => `${i + 1}. `);
    expect(r.value).toBe("1. a\n2. b\n3. c");
  });

  it("선택이 커서 한 점이어도 그 줄 전체에 적용된다", () => {
    const v = "foo\nbar";
    // 두번째 줄 'bar' 의 중간(5) 커서
    const r = prefixLines(v, 5, 5, "> ");
    expect(r.value).toBe("foo\n> bar");
  });
});

describe("insertBlock", () => {
  it("선택 텍스트를 before/after 로 감싼다", () => {
    const r = insertBlock("code", 0, 4, "```\n", "\n```");
    expect(r.value).toBe("```\ncode\n```");
  });

  it("선택이 없으면 placeholder 를 채우고 선택한다", () => {
    const r = insertBlock("", 0, 0, "```\n", "\n```", "코드");
    expect(r.value).toBe("```\n코드\n```");
    expect(r.value.slice(r.selectionStart, r.selectionEnd)).toBe("코드");
  });
});

describe("insertLink", () => {
  it("선택 텍스트를 라벨로 쓰고 url 자리를 선택한다", () => {
    const r = insertLink("click here", 0, 5);
    expect(r.value).toBe("[click](https://) here");
    expect(r.value.slice(r.selectionStart, r.selectionEnd)).toBe("https://");
  });

  it("선택이 없으면 텍스트 placeholder 라벨을 넣는다", () => {
    const r = insertLink("", 0, 0);
    expect(r.value).toBe("[텍스트](https://)");
    expect(r.value.slice(r.selectionStart, r.selectionEnd)).toBe("https://");
  });
});

describe("insertTable", () => {
  it("문서 시작에 표 골격을 삽입한다", () => {
    const r = insertTable("", 0, 0);
    expect(r.value).toContain("| 제목1 | 제목2 |");
    expect(r.value).toContain("| --- | --- |");
  });

  it("직전 문자가 줄바꿈이 아니면 개행을 추가한다", () => {
    const r = insertTable("text", 4, 4);
    expect(r.value.startsWith("text\n|")).toBe(true);
  });
});

describe("insertImage", () => {
  it("커서 위치에 이미지 토큰을 삽입하고 커서를 토큰 끝으로 옮긴다", () => {
    const r = insertImage("hello world", 5, 5, "/uploads/x.png");
    expect(r.value).toBe("hello![](/uploads/x.png) world");
    expect(r.selectionStart).toBe(r.selectionEnd);
    expect(r.value.slice(0, r.selectionStart)).toBe("hello![](/uploads/x.png)");
  });
});
