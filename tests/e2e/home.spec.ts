import { test, expect } from "@playwright/test";

// 메인 페이지 스모크 테스트 — scaffold 기본 페이지 확인
// F2/F4에서 실제 솔루션 카드 UI로 교체되면 tester가 이 파일을 업데이트할 예정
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
});
