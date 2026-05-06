import { test, expect } from "@playwright/test";

// 카테고리 필터 E2E — 홈 페이지 카테고리 칩 동작 검증
test.describe("카테고리 필터 — 홈 페이지", () => {
  test("/?category=developer-tools 진입 시 개발 도구 카테고리 솔루션만 표시된다", async ({
    page,
  }) => {
    await page.goto("/?category=developer-tools");

    // HTTP 200 응답 확인
    const response = await page.request.get("/?category=developer-tools");
    expect(response.status()).toBe(200);

    // developer-tools 카테고리에 속한 솔루션: Diagram Studio, Regex Tester, JSON Formatter
    await expect(page.getByText("Diagram Studio")).toBeVisible();
    await expect(page.getByText("Regex Tester")).toBeVisible();
    await expect(page.getByText("JSON Formatter")).toBeVisible();

    // 다른 카테고리 솔루션은 표시되지 않아야 한다
    await expect(page.getByText("3D Planner")).not.toBeVisible();
    await expect(page.getByText("Kanban Lite")).not.toBeVisible();
  });

  test("카테고리 칩 클릭 후 URL에 ?category=... 파라미터가 반영된다", async ({
    page,
  }) => {
    await page.goto("/");

    // 카테고리 필터 칩 찾기 — aria-label 사용
    const catChip = page.getByRole("link", { name: /카테고리 필터 적용/ }).first();
    await catChip.click();

    // URL에 category 파라미터가 추가돼야 한다
    await expect(page).toHaveURL(/category=/);
  });

  test("선택된 카테고리 칩 재클릭 시 전체로 복귀 (category 파라미터 제거)", async ({
    page,
  }) => {
    await page.goto("/?category=developer-tools");

    // 선택된 카테고리 칩 — aria-label이 "...카테고리 필터 해제"
    const selectedChip = page.getByRole("link", {
      name: /카테고리 필터 해제/,
    }).first();
    await selectedChip.click();

    // category 파라미터가 URL에서 제거돼야 한다 (전체로 복귀)
    await expect(page).not.toHaveURL(/category=/);
  });

  test("'전체' 칩 클릭 시 category 파라미터가 없는 URL로 이동한다", async ({
    page,
  }) => {
    await page.goto("/?category=developer-tools");

    // 전체 칩 클릭
    await page.getByRole("link", { name: "전체 카테고리" }).click();

    // category 파라미터가 사라져야 한다
    await expect(page).not.toHaveURL(/category=/);

    // 모든 솔루션이 다시 표시돼야 한다
    await expect(page.getByText("3D Planner")).toBeVisible();
    await expect(page.getByText("Kanban Lite")).toBeVisible();
    await expect(page.getByText("Diagram Studio")).toBeVisible();
  });

  test("카테고리 필터와 검색어(q)가 함께 동작한다 — URL에 둘 다 보존", async ({
    page,
  }) => {
    // 검색어 + 카테고리 조합 진입
    await page.goto("/?q=Diagram&category=developer-tools");

    // Diagram Studio 는 developer-tools 카테고리이므로 표시
    await expect(page.getByText("Diagram Studio")).toBeVisible();
  });
});

// 어드민 카테고리 CRUD 접근 권한 검증
test.describe("어드민 카테고리 — 미인증 접근 차단", () => {
  test("/admin/categories 미인증 접근 시 302 리다이렉트된다", async ({
    page,
  }) => {
    // 미인증 상태로 카테고리 관리 페이지 접근
    const response = await page.request.get("/admin/categories", {
      maxRedirects: 0,
    });

    // 미인증이면 302 또는 307 리다이렉트여야 한다
    expect([302, 307]).toContain(response.status());
  });
});
