import { test, expect } from "@playwright/test";

// 솔루션 상세 페이지 E2E — 직접 진입, 외부 링크, 네비게이션, 404 검증
test.describe("솔루션 상세 페이지", () => {
  test("직접 진입 시 H1이 솔루션 타이틀과 일치한다", async ({ page }) => {
    await page.goto("/solutions/3d-planner");

    // 페이지 H1이 "3D Planner" 임을 확인
    await expect(page.locator("h1")).toHaveText("3D Planner");
  });

  test("'프로젝트 열기' 링크가 존재하고 보안 속성이 올바르다", async ({ page }) => {
    await page.goto("/solutions/3d-planner");

    // "프로젝트 열기" 텍스트를 포함한 외부 링크 찾기
    const externalLink = page.getByRole("link", { name: /프로젝트 열기/ });
    await expect(externalLink).toBeVisible();

    // target="_blank" 확인
    await expect(externalLink).toHaveAttribute("target", "_blank");

    // rel에 noopener 와 noreferrer 가 모두 포함되어야 함
    const rel = await externalLink.getAttribute("rel");
    expect(rel).toContain("noopener");
    expect(rel).toContain("noreferrer");
  });

  test("'목록으로' 링크 클릭 시 홈(/)으로 이동한다", async ({ page }) => {
    await page.goto("/solutions/3d-planner");

    // "목록으로" 텍스트가 있는 링크 클릭
    await page.getByRole("link", { name: /목록으로/ }).click();

    // 홈으로 복귀 확인
    await expect(page).toHaveURL("/");
  });

  test("존재하지 않는 slug 접근 시 404 응답을 반환한다", async ({ page }) => {
    // page.goto 반환값으로 HTTP 상태 확인
    const response = await page.goto("/solutions/missing-slug");
    expect(response?.status()).toBe(404);
  });
});
