// src/components/SortSelect.test.tsx
// SortSelect 컴포넌트 단위 테스트 — form 구조, hidden 필드, select 초기값
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { SortSelect } from "./SortSelect";

describe("SortSelect", () => {
  // ─────────────────────────────
  // form 기본 속성
  // ─────────────────────────────

  it("form 의 method 속성은 'get' 이다", () => {
    const { container } = render(
      <SortSelect initial="recent" baseUrl="/" q="" tags="" />
    );
    const form = container.querySelector("form");
    expect(form?.getAttribute("method")).toBe("get");
  });

  it("form 의 action 속성은 baseUrl 그대로 반영된다", () => {
    const { container } = render(
      <SortSelect initial="recent" baseUrl="/admin/solutions" q="" tags="" />
    );
    const form = container.querySelector("form");
    expect(form?.getAttribute("action")).toBe("/admin/solutions");
  });

  // ─────────────────────────────
  // select 초기값
  // ─────────────────────────────

  it("initial='recent' 이면 select 의 defaultValue 는 'recent' 이다", () => {
    render(<SortSelect initial="recent" baseUrl="/" q="" tags="" />);
    const select = screen.getByRole("combobox", { name: "정렬 순서 선택" });
    expect((select as HTMLSelectElement).value).toBe("recent");
  });

  it("initial='name' 이면 select 의 defaultValue 는 'name' 이다", () => {
    render(<SortSelect initial="name" baseUrl="/" q="" tags="" />);
    const select = screen.getByRole("combobox", { name: "정렬 순서 선택" });
    expect((select as HTMLSelectElement).value).toBe("name");
  });

  // ─────────────────────────────
  // hidden 필드 — 다른 상태 보존
  // ─────────────────────────────

  it("page hidden input 의 value 는 '1' 이다", () => {
    const { container } = render(
      <SortSelect initial="recent" baseUrl="/" q="" tags="" />
    );
    const pageInput = container.querySelector("input[name='page'][type='hidden']");
    expect(pageInput).toBeInTheDocument();
    expect((pageInput as HTMLInputElement)?.value).toBe("1");
  });

  it("q='hello' 제공 시 q hidden input 이 존재하고 값이 'hello' 이다", () => {
    const { container } = render(
      <SortSelect initial="recent" baseUrl="/" q="hello" tags="" />
    );
    const qInput = container.querySelector("input[name='q'][type='hidden']");
    expect(qInput).toBeInTheDocument();
    expect((qInput as HTMLInputElement)?.value).toBe("hello");
  });

  it("q='' 제공 시 q hidden input 이 렌더되지 않는다", () => {
    const { container } = render(
      <SortSelect initial="recent" baseUrl="/" q="" tags="" />
    );
    const qInput = container.querySelector("input[name='q'][type='hidden']");
    expect(qInput).toBeNull();
  });

  it("tags='react,3d' 제공 시 tags hidden input 이 존재하고 값이 일치한다", () => {
    const { container } = render(
      <SortSelect initial="recent" baseUrl="/" q="" tags="react,3d" />
    );
    const tagsInput = container.querySelector("input[name='tags'][type='hidden']");
    expect(tagsInput).toBeInTheDocument();
    expect((tagsInput as HTMLInputElement)?.value).toBe("react,3d");
  });

  it("tags='' 제공 시 tags hidden input 이 렌더되지 않는다", () => {
    const { container } = render(
      <SortSelect initial="recent" baseUrl="/" q="" tags="" />
    );
    const tagsInput = container.querySelector("input[name='tags'][type='hidden']");
    expect(tagsInput).toBeNull();
  });

  // ─────────────────────────────
  // 옵션 목록
  // ─────────────────────────────

  it("'최신순' 과 '이름순' 옵션이 존재한다", () => {
    render(<SortSelect initial="recent" baseUrl="/" q="" tags="" />);
    const select = screen.getByRole("combobox", { name: "정렬 순서 선택" });
    const options = Array.from((select as HTMLSelectElement).options).map(
      (o) => o.textContent
    );
    expect(options).toContain("최신순");
    expect(options).toContain("이름순");
  });
});
