// src/components/SearchBar.test.tsx
// SearchBar 컴포넌트 단위 테스트
// 주의: SearchBar 는 서버 컴포넌트이나 Vitest+jsdom 환경에서 일반 함수처럼 렌더 가능
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { SearchBar } from "./SearchBar";

// lucide-react 아이콘을 단순 span 으로 대체 (jsdom 렌더 단순화)
vi.mock("lucide-react", () => ({
  Search: () => <span aria-hidden="true" data-testid="search-icon" />,
}));

// shadcn Input 을 일반 input 으로 대체
vi.mock("@/components/ui/input", () => ({
  Input: (props: React.InputHTMLAttributes<HTMLInputElement>) => (
    <input {...props} />
  ),
}));

describe("SearchBar", () => {
  // ─────────────────────────────
  // form 기본 속성
  // ─────────────────────────────

  it("form 의 method 속성은 'get' 이다", () => {
    const { container } = render(
      <SearchBar initialQ="" action="/" />
    );
    const form = container.querySelector("form");
    expect(form?.getAttribute("method")).toBe("get");
  });

  it("form 의 action 속성은 props 그대로 반영된다", () => {
    const { container } = render(
      <SearchBar initialQ="" action="/admin/solutions" />
    );
    const form = container.querySelector("form");
    expect(form?.getAttribute("action")).toBe("/admin/solutions");
  });

  // ─────────────────────────────
  // 검색 input 기본값
  // ─────────────────────────────

  it("input 의 defaultValue 는 initialQ 값이다", () => {
    render(<SearchBar initialQ="react" action="/" />);

    const input = screen.getByRole("searchbox", { name: "솔루션 검색" });
    // defaultValue 는 DOM 에서 value 속성으로 확인 가능
    expect((input as HTMLInputElement).defaultValue).toBe("react");
  });

  it("initialQ 가 빈 문자열이면 input defaultValue 도 빈 문자열이다", () => {
    render(<SearchBar initialQ="" action="/" />);

    const input = screen.getByRole("searchbox", { name: "솔루션 검색" });
    expect((input as HTMLInputElement).defaultValue).toBe("");
  });

  // ─────────────────────────────
  // hidden 필드 검증
  // ─────────────────────────────

  it("page hidden input 의 value 는 '1' 이다", () => {
    const { container } = render(
      <SearchBar initialQ="" action="/" />
    );
    const pageInput = container.querySelector("input[name='page'][type='hidden']");
    expect(pageInput).toBeInTheDocument();
    expect((pageInput as HTMLInputElement)?.value).toBe("1");
  });

  it("initialTags 제공 시 tags hidden input 이 존재하고 값이 일치한다", () => {
    const { container } = render(
      <SearchBar initialQ="" action="/" initialTags="react,3d" />
    );
    const tagsInput = container.querySelector("input[name='tags'][type='hidden']");
    expect(tagsInput).toBeInTheDocument();
    expect((tagsInput as HTMLInputElement)?.value).toBe("react,3d");
  });

  it("initialTags 미제공(빈 문자열) 시 tags hidden input 이 렌더되지 않는다", () => {
    const { container } = render(
      <SearchBar initialQ="" action="/" initialTags="" />
    );
    // initialTags 가 빈 문자열이면 조건부 렌더에서 제외됨
    const tagsInput = container.querySelector("input[name='tags'][type='hidden']");
    expect(tagsInput).toBeNull();
  });

  // ─────────────────────────────
  // sort hidden field 보존
  // ─────────────────────────────

  it("sort='name' 제공 시 sort hidden input 이 존재하고 값이 'name' 이다", () => {
    const { container } = render(
      <SearchBar initialQ="" action="/" sort="name" />
    );
    const sortInput = container.querySelector("input[name='sort'][type='hidden']");
    expect(sortInput).toBeInTheDocument();
    expect((sortInput as HTMLInputElement)?.value).toBe("name");
  });

  it("sort 미제공 시 sort hidden input 이 렌더되지 않는다", () => {
    const { container } = render(
      <SearchBar initialQ="" action="/" />
    );
    const sortInput = container.querySelector("input[name='sort'][type='hidden']");
    // sort prop 이 없으면 hidden field 를 렌더하지 않음
    expect(sortInput).toBeNull();
  });

  // ─────────────────────────────
  // category hidden field 보존
  // ─────────────────────────────

  it("category='developer-tools' 제공 시 category hidden input 이 존재하고 값이 일치한다", () => {
    const { container } = render(
      <SearchBar initialQ="" action="/" category="developer-tools" />
    );
    const catInput = container.querySelector("input[name='category'][type='hidden']");
    expect(catInput).toBeInTheDocument();
    expect((catInput as HTMLInputElement)?.value).toBe("developer-tools");
  });

  it("category 미제공 시 category hidden input 이 렌더되지 않는다", () => {
    const { container } = render(
      <SearchBar initialQ="" action="/" />
    );
    const catInput = container.querySelector("input[name='category'][type='hidden']");
    expect(catInput).toBeNull();
  });
});
