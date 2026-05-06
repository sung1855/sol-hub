// src/components/CategoryFilter.test.tsx
// CategoryFilter 컴포넌트 단위 테스트
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { CategoryFilter } from "./CategoryFilter";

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

// 기본 테스트용 카테고리 목록
const defaultCategories = [
  { slug: "developer-tools", name: "개발 도구" },
  { slug: "graphics-3d", name: "그래픽/3D" },
  { slug: "productivity", name: "생산성" },
];

// 기본 query props
const defaultQuery = {};

describe("CategoryFilter", () => {
  // ─────────────────────────────
  // 빈 카테고리 목록
  // ─────────────────────────────

  it("categories=[] 이면 '전체' 칩만 렌더된다", () => {
    render(
      <CategoryFilter
        categories={[]}
        selected={null}
        baseUrl="/"
        query={defaultQuery}
      />
    );

    // 전체 칩은 항상 표시
    const allLink = screen.getByRole("link", { name: "전체 카테고리" });
    expect(allLink).toBeInTheDocument();

    // 추가 카테고리 칩이 없어야 한다
    const links = screen.getAllByRole("link");
    expect(links.length).toBe(1);
  });

  // ─────────────────────────────
  // 선택 스타일 검증
  // ─────────────────────────────

  it("selected=null 일 때 '전체' 칩에 bg-indigo-600 클래스가 포함된다", () => {
    render(
      <CategoryFilter
        categories={defaultCategories}
        selected={null}
        baseUrl="/"
        query={defaultQuery}
      />
    );

    const allLink = screen.getByRole("link", { name: "전체 카테고리" });
    expect(allLink.className).toContain("bg-indigo-600");
  });

  it("selected='developer-tools' 일 때 개발 도구 칩에 bg-indigo-600 클래스가 포함된다", () => {
    render(
      <CategoryFilter
        categories={defaultCategories}
        selected="developer-tools"
        baseUrl="/"
        query={defaultQuery}
      />
    );

    const catLink = screen.getByRole("link", { name: "개발 도구 카테고리 필터 해제" });
    expect(catLink.className).toContain("bg-indigo-600");
  });

  it("선택된 카테고리가 있으면 '전체' 칩에는 bg-indigo-600 클래스가 없다", () => {
    render(
      <CategoryFilter
        categories={defaultCategories}
        selected="developer-tools"
        baseUrl="/"
        query={defaultQuery}
      />
    );

    const allLink = screen.getByRole("link", { name: "전체 카테고리" });
    expect(allLink.className).not.toContain("bg-indigo-600");
  });

  // ─────────────────────────────
  // URL 생성 검증
  // ─────────────────────────────

  it("'전체' 클릭 href: category 파라미터가 없는 URL (page=1만)", () => {
    render(
      <CategoryFilter
        categories={defaultCategories}
        selected="developer-tools"
        baseUrl="/"
        query={defaultQuery}
      />
    );

    const allLink = screen.getByRole("link", { name: "전체 카테고리" });
    const href = allLink.getAttribute("href") ?? "";

    expect(href).not.toContain("category=");
    expect(href).toContain("page=1");
  });

  it("미선택 카테고리 클릭 href: category=<slug> 파라미터와 page=1 포함", () => {
    render(
      <CategoryFilter
        categories={defaultCategories}
        selected={null}
        baseUrl="/"
        query={defaultQuery}
      />
    );

    const devLink = screen.getByRole("link", { name: "개발 도구 카테고리 필터 적용" });
    const href = devLink.getAttribute("href") ?? "";

    expect(href).toContain("category=developer-tools");
    expect(href).toContain("page=1");
  });

  it("선택된 카테고리 재클릭 href: category 파라미터 제거 (전체로 복귀)", () => {
    render(
      <CategoryFilter
        categories={defaultCategories}
        selected="developer-tools"
        baseUrl="/"
        query={defaultQuery}
      />
    );

    const devLink = screen.getByRole("link", { name: "개발 도구 카테고리 필터 해제" });
    const href = devLink.getAttribute("href") ?? "";

    // 선택된 카테고리 재클릭 시 category 파라미터가 제거돼야 한다
    expect(href).not.toContain("category=");
  });

  it("카테고리 클릭 시 page=1 로 리셋된다", () => {
    render(
      <CategoryFilter
        categories={defaultCategories}
        selected={null}
        baseUrl="/"
        query={defaultQuery}
      />
    );

    const prodLink = screen.getByRole("link", { name: "생산성 카테고리 필터 적용" });
    const href = prodLink.getAttribute("href") ?? "";

    expect(href).toContain("page=1");
  });

  // ─────────────────────────────
  // q/tags/sort 보존 검증
  // ─────────────────────────────

  it("query.q 제공 시 카테고리 링크 href에 q 파라미터가 보존된다", () => {
    render(
      <CategoryFilter
        categories={defaultCategories}
        selected={null}
        baseUrl="/"
        query={{ q: "react" }}
      />
    );

    const devLink = screen.getByRole("link", { name: "개발 도구 카테고리 필터 적용" });
    const href = devLink.getAttribute("href") ?? "";

    expect(href).toContain("q=react");
  });

  it("query.tags 제공 시 카테고리 링크 href에 tags 파라미터가 보존된다", () => {
    render(
      <CategoryFilter
        categories={defaultCategories}
        selected={null}
        baseUrl="/"
        query={{ tags: "typescript,react" }}
      />
    );

    const devLink = screen.getByRole("link", { name: "개발 도구 카테고리 필터 적용" });
    const href = devLink.getAttribute("href") ?? "";

    expect(href).toContain("tags=typescript%2Creact");
  });

  it("query.sort='name' 제공 시 카테고리 링크 href에 sort=name이 보존된다", () => {
    render(
      <CategoryFilter
        categories={defaultCategories}
        selected={null}
        baseUrl="/"
        query={{ sort: "name" }}
      />
    );

    const devLink = screen.getByRole("link", { name: "개발 도구 카테고리 필터 적용" });
    const href = devLink.getAttribute("href") ?? "";

    expect(href).toContain("sort=name");
  });

  it("query.sort='recent' 이면 sort 파라미터가 URL에 포함되지 않는다", () => {
    render(
      <CategoryFilter
        categories={defaultCategories}
        selected={null}
        baseUrl="/"
        query={{ sort: "recent" }}
      />
    );

    const devLink = screen.getByRole("link", { name: "개발 도구 카테고리 필터 적용" });
    const href = devLink.getAttribute("href") ?? "";

    expect(href).not.toContain("sort=recent");
  });

  // ─────────────────────────────
  // aria-pressed 검증
  // ─────────────────────────────

  it("selected=null 일 때 전체 칩의 aria-pressed='true'", () => {
    render(
      <CategoryFilter
        categories={defaultCategories}
        selected={null}
        baseUrl="/"
        query={defaultQuery}
      />
    );

    const allLink = screen.getByRole("link", { name: "전체 카테고리" });
    expect(allLink.getAttribute("aria-pressed")).toBe("true");
  });

  it("선택된 카테고리 칩의 aria-pressed='true'", () => {
    render(
      <CategoryFilter
        categories={defaultCategories}
        selected="graphics-3d"
        baseUrl="/"
        query={defaultQuery}
      />
    );

    const graphicLink = screen.getByRole("link", { name: "그래픽/3D 카테고리 필터 해제" });
    expect(graphicLink.getAttribute("aria-pressed")).toBe("true");
  });
});
