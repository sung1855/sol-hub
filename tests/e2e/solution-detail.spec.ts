import { test, expect } from "@playwright/test";

// 솔루션 상세 페이지 E2E — 직접 진입, 외부 링크, 네비게이션, 404 검증
// + ADR-0010 Markdown 렌더러 회귀 케이스 (strong 렌더, 위험 토큰 부재)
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

  // ─── ADR-0010 Markdown 렌더러 회귀 케이스 ──────────────────────────────────

  test("ADR-0010 회귀: description의 **Bold** Markdown이 <strong>으로 렌더된다", async ({
    page,
  }) => {
    await page.goto("/solutions/3d-planner");

    // 시드 데이터의 description에 **Bold** 표기 포함 — <strong> 노드가 1개 이상 보여야 한다
    // 특정 텍스트에 의존하지 않고 "어떤 strong 노드든 존재"로 일반화
    const strongLocator = page.locator("strong").first();
    await expect(strongLocator).toBeVisible();
  });

  test("ADR-0010 회귀: description 컨테이너 안에 인라인 <script> 태그가 없다", async ({
    page,
  }) => {
    await page.goto("/solutions/3d-planner");

    // main/article 범위를 좁혀 Next.js 자체 인라인 script와 분리하여 검사
    // MarkdownRenderer 가 렌더하는 description 영역은 article 또는 main 안에 위치
    const article = page.locator("article, main, [role='main']").first();

    // description 컨테이너 내부의 <script> 태그 수
    const inlineScriptCount = await article.locator("script").count();
    expect(inlineScriptCount).toBe(0);
  });
});
