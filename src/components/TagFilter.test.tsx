// src/components/TagFilter.test.tsx
// TagFilter 컴포넌트 단위 테스트 — 선택 스타일, 토글 URL, 초기화 링크 검증
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { TagFilter } from "./TagFilter";

// next/link 를 단순 <a> 로 대체하여 jsdom 환경에서 렌더 가능하게 함
vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

// 테스트 기본 props — 할 일 지시에 명시된 시나리오
const defaultProps = {
  allTags: ["3d", "react", "kanban"],
  selectedTags: ["react"],
  baseUrl: "/",
  q: "",
};

describe("TagFilter", () => {
  // ─────────────────────────────
  // allTags 비어있으면 렌더 없음
  // ─────────────────────────────

  it("allTags=[] 이면 아무것도 렌더되지 않는다", () => {
    const { container } = render(
      <TagFilter allTags={[]} selectedTags={[]} baseUrl="/" q="" />
    );
    expect(container.firstChild).toBeNull();
  });

  // ─────────────────────────────
  // 선택 스타일 검증
  // ─────────────────────────────

  it("선택된 태그('react') 칩에 bg-indigo-600 클래스가 포함된다", () => {
    render(<TagFilter {...defaultProps} />);

    // aria-pressed="true" 인 react 태그 링크를 찾아 스타일 검증
    const reactLink = screen.getByRole("link", {
      name: "react 태그 필터 해제",
    });
    expect(reactLink.className).toContain("bg-indigo-600");
  });

  it("미선택 태그('3d') 칩에 bg-indigo-600 클래스가 없다", () => {
    render(<TagFilter {...defaultProps} />);

    const tag3dLink = screen.getByRole("link", {
      name: "3d 태그 필터 추가",
    });
    expect(tag3dLink.className).not.toContain("bg-indigo-600");
  });

  it("선택된 태그에는 aria-pressed='true' 속성이 있다", () => {
    render(<TagFilter {...defaultProps} />);

    const reactLink = screen.getByRole("link", {
      name: "react 태그 필터 해제",
    });
    // 불리언 속성이므로 문자열 비교
    expect(reactLink.getAttribute("aria-pressed")).toBe("true");
  });

  // ─────────────────────────────
  // 클릭 href 검증 — 토글 로직
  // ─────────────────────────────

  it("선택된 태그('react') 클릭 href: tags 파라미터가 비어있거나 없는 URL로 이동", () => {
    render(<TagFilter {...defaultProps} />);

    const reactLink = screen.getByRole("link", {
      name: "react 태그 필터 해제",
    });
    const href = reactLink.getAttribute("href") ?? "";

    // react 를 해제하면 tags 가 빈 상태여야 한다
    // (빈 배열이면 buildUrl은 tags 파라미터를 포함하지 않음)
    expect(href).not.toContain("tags=react");
  });

  it("미선택 태그('3d') 클릭 href: 기존 선택된 'react' 와 결합한 tags 파라미터 URL", () => {
    render(<TagFilter {...defaultProps} />);

    const tag3dLink = screen.getByRole("link", {
      name: "3d 태그 필터 추가",
    });
    const href = tag3dLink.getAttribute("href") ?? "";

    // 3d 를 추가하면 react,3d 조합이 tags 에 포함돼야 한다
    expect(href).toContain("tags=");
    expect(href).toContain("react");
    expect(href).toContain("3d");
  });

  it("미선택 태그('kanban') 클릭 href: page=1 으로 리셋된다", () => {
    render(<TagFilter {...defaultProps} />);

    const kanbanLink = screen.getByRole("link", {
      name: "kanban 태그 필터 추가",
    });
    const href = kanbanLink.getAttribute("href") ?? "";

    // 태그 변경 시 항상 1페이지로 리셋돼야 한다
    expect(href).toContain("page=1");
  });

  // ─────────────────────────────
  // 초기화 링크 검증
  // ─────────────────────────────

  it("선택된 태그가 있으면 '초기화' 링크가 표시된다", () => {
    render(<TagFilter {...defaultProps} />);

    const resetLink = screen.getByRole("link", { name: "모든 태그 필터 초기화" });
    expect(resetLink).toBeInTheDocument();
  });

  it("선택된 태그가 없으면 '초기화' 링크가 표시되지 않는다", () => {
    render(
      <TagFilter
        allTags={["3d", "react"]}
        selectedTags={[]}
        baseUrl="/"
        q=""
      />
    );

    const resetLink = screen.queryByRole("link", { name: "모든 태그 필터 초기화" });
    expect(resetLink).toBeNull();
  });

  it("초기화 링크 href: tags 파라미터 없이 q 만 보존된다", () => {
    render(
      <TagFilter
        allTags={["react", "3d"]}
        selectedTags={["react"]}
        baseUrl="/"
        q="hello"
      />
    );

    const resetLink = screen.getByRole("link", { name: "모든 태그 필터 초기화" });
    const href = resetLink.getAttribute("href") ?? "";

    // q 는 보존되고 tags 는 없어야 한다
    expect(href).toContain("q=hello");
    expect(href).not.toContain("tags=");
  });

  it("초기화 링크 href: q 도 없으면 page=1 파라미터만 포함된다", () => {
    render(<TagFilter {...defaultProps} />);

    const resetLink = screen.getByRole("link", { name: "모든 태그 필터 초기화" });
    const href = resetLink.getAttribute("href") ?? "";

    // q 가 없고 tags 가 비어있으면 page=1 만 파라미터로 존재
    expect(href).not.toContain("q=");
    expect(href).not.toContain("tags=");
    expect(href).toContain("page=1");
  });

  // ─────────────────────────────
  // sort 보존 케이스
  // ─────────────────────────────

  it("sort='name' 제공 시 태그 토글 링크 href 에 sort=name 이 포함된다", () => {
    render(
      <TagFilter
        allTags={["react", "3d"]}
        selectedTags={[]}
        baseUrl="/"
        q=""
        sort="name"
      />
    );

    // 미선택 태그 추가 시 sort 가 보존돼야 한다
    const reactLink = screen.getByRole("link", { name: "react 태그 필터 추가" });
    const href = reactLink.getAttribute("href") ?? "";
    expect(href).toContain("sort=name");
  });

  it("sort='recent'(기본) 제공 시 태그 토글 링크 href 에 sort 파라미터가 없다", () => {
    render(
      <TagFilter
        allTags={["react"]}
        selectedTags={[]}
        baseUrl="/"
        q=""
        sort="recent"
      />
    );

    const reactLink = screen.getByRole("link", { name: "react 태그 필터 추가" });
    const href = reactLink.getAttribute("href") ?? "";
    // sort=recent 는 기본값이므로 URL 에서 생략됨
    expect(href).not.toContain("sort=recent");
  });

  // ─────────────────────────────
  // category 보존 케이스
  // ─────────────────────────────

  it("category='developer-tools' 제공 시 태그 토글 링크 href 에 category 가 보존된다", () => {
    render(
      <TagFilter
        allTags={["react", "3d"]}
        selectedTags={[]}
        baseUrl="/"
        q=""
        category="developer-tools"
      />
    );

    const reactLink = screen.getByRole("link", { name: "react 태그 필터 추가" });
    const href = reactLink.getAttribute("href") ?? "";
    expect(href).toContain("category=developer-tools");
  });

  it("category 미제공 시 태그 토글 링크 href 에 category 파라미터가 없다", () => {
    render(
      <TagFilter
        allTags={["react"]}
        selectedTags={[]}
        baseUrl="/"
        q=""
      />
    );

    const reactLink = screen.getByRole("link", { name: "react 태그 필터 추가" });
    const href = reactLink.getAttribute("href") ?? "";
    expect(href).not.toContain("category=");
  });
});
