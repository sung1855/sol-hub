import { test, expect } from "@playwright/test";

// 메인 페이지 E2E — 카드 그리드 및 네비게이션 검증
test.describe("홈 페이지 스모크", () => {
  test("페이지가 정상 로드되고 h1 요소가 존재한다", async ({ page }) => {
    // 메인 페이지 접속
    await page.goto("/");

    // HTTP 200 응답 확인
    const response = await page.request.get("/");
    expect(response.status()).toBe(200);

    // h1 태그가 화면에 표시되는지 확인
    const heading = page.locator("h1");
    await expect(heading).toBeVisible();
  });

  test("페이지 타이틀이 비어있지 않다", async ({ page }) => {
    await page.goto("/");

    // 문서 타이틀이 설정되어 있는지 확인
    const title = await page.title();
    expect(title.length).toBeGreaterThan(0);
  });

  test("시드 데이터 3건이 모두 카드로 표시된다", async ({ page }) => {
    await page.goto("/");

    // 시드된 3개 솔루션 타이틀이 화면에 모두 보여야 함
    await expect(page.getByText("3D Planner")).toBeVisible();
    await expect(page.getByText("Kanban Lite")).toBeVisible();
    await expect(page.getByText("Diagram Studio")).toBeVisible();
  });

  test("카드 클릭 시 상세 페이지로 이동하고 H1이 일치한다", async ({ page }) => {
    await page.goto("/");

    // 3D Planner 카드 링크 클릭 — aria-label로 식별
    await page.getByRole("link", { name: /3D Planner 상세 보기/ }).click();

    // /solutions/3d-planner 로 이동 확인
    await expect(page).toHaveURL("/solutions/3d-planner");

    // H1이 올바른 타이틀을 표시하는지 확인
    await expect(page.locator("h1")).toHaveText("3D Planner");
  });

  test("헤더의 sol-hub 로고 클릭 시 홈으로 복귀한다", async ({ page }) => {
    // 상세 페이지에서 출발
    await page.goto("/solutions/3d-planner");

    // 헤더 로고 클릭
    await page.getByRole("link", { name: "sol-hub" }).click();

    // 홈(/) 으로 복귀 확인
    await expect(page).toHaveURL("/");
    await expect(page.locator("h1")).toBeVisible();
  });
});
