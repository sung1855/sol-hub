// src/components/Pagination.test.tsx
// Pagination 컴포넌트 단위 테스트 — 렌더 조건, 링크 URL, 상태 스타일 검증
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { Pagination } from "./Pagination";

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

describe("Pagination", () => {
  // ─────────────────────────────
  // 단일 페이지 — 렌더 없음
  // ─────────────────────────────

  it("pageCount=1 이면 null 을 반환하여 아무것도 렌더되지 않는다", () => {
    const { container } = render(
      <Pagination page={1} pageCount={1} baseUrl="/" query={{}} />
    );
    // nav 요소가 존재하지 않아야 한다
    expect(container.querySelector("nav")).toBeNull();
  });

  // ─────────────────────────────
  // 첫 페이지 — prev disabled, next 활성, 현재 페이지 강조
  // ─────────────────────────────

  it("pageCount=5, page=1: 이전 버튼은 비활성 span, 다음 버튼은 활성 링크로 렌더된다", () => {
    render(<Pagination page={1} pageCount={5} baseUrl="/" query={{}} />);

    // aria-disabled="true" 인 이전 span이 존재해야 한다
    const prevSpan = screen.getByRole("navigation").querySelector(
      "span[aria-disabled='true'][aria-label='이전 페이지 (비활성)']"
    );
    expect(prevSpan).toBeInTheDocument();

    // 다음 페이지 링크가 존재해야 한다
    const nextLink = screen.getByRole("link", { name: "다음 페이지" });
    expect(nextLink).toBeInTheDocument();
  });

  it("pageCount=5, page=1: 1번 페이지 span 에 aria-current='page' 속성이 있다", () => {
    render(<Pagination page={1} pageCount={5} baseUrl="/" query={{}} />);

    // 현재 페이지 span은 aria-current="page" 를 가져야 한다
    const currentSpan = screen.getByRole("navigation").querySelector(
      "span[aria-current='page']"
    );
    expect(currentSpan).toBeInTheDocument();
    expect(currentSpan?.textContent).toBe("1");
  });

  it("pageCount=5, page=1: 1번 페이지 span 에 indigo bg 클래스가 포함된다", () => {
    render(<Pagination page={1} pageCount={5} baseUrl="/" query={{}} />);

    const currentSpan = screen.getByRole("navigation").querySelector(
      "span[aria-current='page']"
    );
    // ADR-0008 primary 색상(indigo-600)이 현재 페이지 강조에 사용돼야 한다
    expect(currentSpan?.className).toContain("bg-indigo-600");
  });

  // ─────────────────────────────
  // 중간 페이지 — ellipsis 등장
  // ─────────────────────────────

  it("pageCount=10, page=5: 이전/다음 버튼이 모두 활성 링크로 렌더된다", () => {
    render(<Pagination page={5} pageCount={10} baseUrl="/" query={{}} />);

    expect(screen.getByRole("link", { name: "이전 페이지" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "다음 페이지" })).toBeInTheDocument();
  });

  it("pageCount=10, page=5: 양 끝(1, 10)과 ±2 범위 밖에 생략 표시(…)가 등장한다", () => {
    render(<Pagination page={5} pageCount={10} baseUrl="/" query={{}} />);

    // aria-hidden 생략 span 이 최소 1개 이상 존재해야 한다
    const nav = screen.getByRole("navigation");
    const ellipsisList = nav.querySelectorAll("span[aria-hidden='true']");
    expect(ellipsisList.length).toBeGreaterThan(0);
  });

  // ─────────────────────────────
  // href URL 생성 정확성
  // ─────────────────────────────

  it("page=1, baseUrl='/', query={} 에서 2페이지 링크 href는 '/?page=2'", () => {
    render(<Pagination page={1} pageCount={5} baseUrl="/" query={{}} />);

    // 2페이지 링크가 올바른 href 를 가져야 한다
    const link2 = screen.getByRole("link", { name: "2페이지" });
    expect(link2).toHaveAttribute("href", "/?page=2");
  });

  it("query={q:'hello', tags:'react'} 에서 2페이지 링크에 q, tags 가 보존된다", () => {
    render(
      <Pagination
        page={1}
        pageCount={5}
        baseUrl="/"
        query={{ q: "hello", tags: "react" }}
      />
    );

    const link2 = screen.getByRole("link", { name: "2페이지" });
    const href = link2.getAttribute("href") ?? "";

    // page=2 와 q, tags 파라미터가 모두 포함돼야 한다
    expect(href).toContain("page=2");
    expect(href).toContain("q=hello");
    expect(href).toContain("tags=react");
  });

  it("page=3, pageCount=5: 다음 버튼 href는 '/?page=4'", () => {
    render(<Pagination page={3} pageCount={5} baseUrl="/" query={{}} />);

    const nextLink = screen.getByRole("link", { name: "다음 페이지" });
    expect(nextLink).toHaveAttribute("href", "/?page=4");
  });

  it("page=3, pageCount=5: 이전 버튼 href는 '/?page=2'", () => {
    render(<Pagination page={3} pageCount={5} baseUrl="/" query={{}} />);

    const prevLink = screen.getByRole("link", { name: "이전 페이지" });
    expect(prevLink).toHaveAttribute("href", "/?page=2");
  });

  it("query에 sort=name 포함 시 페이지 링크 href 에 sort=name 이 보존된다", () => {
    render(
      <Pagination
        page={1}
        pageCount={5}
        baseUrl="/"
        query={{ sort: "name" }}
      />
    );

    const link2 = screen.getByRole("link", { name: "2페이지" });
    const href = link2.getAttribute("href") ?? "";
    // sort=name 이 페이지 이동 후에도 보존돼야 한다
    expect(href).toContain("sort=name");
    expect(href).toContain("page=2");
  });

  // ─────────────────────────────
  // 마지막 페이지 — next disabled
  // ─────────────────────────────

  it("pageCount=5, page=5: 다음 버튼은 비활성 span 으로 렌더된다", () => {
    render(<Pagination page={5} pageCount={5} baseUrl="/" query={{}} />);

    const nextSpan = screen.getByRole("navigation").querySelector(
      "span[aria-disabled='true'][aria-label='다음 페이지 (비활성)']"
    );
    expect(nextSpan).toBeInTheDocument();
  });

  // ─────────────────────────────
  // category 보존 케이스
  // ─────────────────────────────

  it("query에 category='developer-tools' 포함 시 페이지 링크 href 에 category 가 보존된다", () => {
    render(
      <Pagination
        page={1}
        pageCount={5}
        baseUrl="/"
        query={{ category: "developer-tools" }}
      />
    );

    const link2 = screen.getByRole("link", { name: "2페이지" });
    const href = link2.getAttribute("href") ?? "";
    expect(href).toContain("category=developer-tools");
    expect(href).toContain("page=2");
  });
});
