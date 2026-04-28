import { test, expect, type Page, type BrowserContext } from "@playwright/test";

// ──────────────────────────────────────────────────────────────────────────
// 슬러그 변경 E2E — 어드민에서 슬러그를 바꾸면 옛 URL이 새 URL로 리다이렉트되는지 검증
// 고정 slug: f3-rename → f3-rename-2 (afterAll 에서 삭제 정리)
// ──────────────────────────────────────────────────────────────────────────

const INITIAL_SLUG = "f3-rename";
const RENAMED_SLUG = "f3-rename-2";

// 로그인 헬퍼
async function performLogin(page: Page) {
  await page.goto("/admin/login");
  await page.waitForSelector("#email", { timeout: 15_000 });
  await page.fill("#email", "admin@example.com");
  await page.fill("#password", "change-me");
  await page.getByRole("button", { name: "로그인" }).click();
  // /admin 대시보드로 이동 확인
  await expect(page).toHaveURL(/\/admin$/, { timeout: 15_000 });
}

test.describe.serial("슬러그 변경 및 리다이렉트", () => {
  let sharedPage: Page;
  let sharedContext: BrowserContext;

  // 그룹 시작 시 한 번만 로그인
  test.beforeAll(async ({ browser }) => {
    sharedContext = await browser.newContext();
    sharedPage = await sharedContext.newPage();
    await performLogin(sharedPage);
  });

  // 그룹 종료 후 잔여 데이터 정리
  test.afterAll(async () => {
    try {
      // 이름이 바뀐 slug로 삭제 시도
      const res1 = await sharedPage.request.delete(`/api/solutions/${RENAMED_SLUG}`);
      if (res1.status() !== 204 && res1.status() !== 404) {
        console.warn(`[cleanup] DELETE ${RENAMED_SLUG} => ${res1.status()}`);
      }
    } catch {
      // 이미 삭제되었거나 없음 — 무시
    }
    try {
      // 원래 slug도 혹시 남아있으면 정리
      const res2 = await sharedPage.request.delete(`/api/solutions/${INITIAL_SLUG}`);
      if (res2.status() !== 204 && res2.status() !== 404) {
        console.warn(`[cleanup] DELETE ${INITIAL_SLUG} => ${res2.status()}`);
      }
    } catch {
      // 무시
    } finally {
      await sharedContext.close();
    }
  });

  // 1. 새 솔루션 생성 -----------------------------------------------
  test("새 솔루션을 생성하면 공개 URL에서 200 응답을 받는다", async () => {
    await sharedPage.goto("/admin/solutions/new");
    await sharedPage.waitForLoadState("networkidle");

    await sharedPage.fill("#slug", INITIAL_SLUG);
    await sharedPage.fill("#title", "F3 Rename 테스트");
    await sharedPage.fill("#summary", "슬러그 변경 테스트용 솔루션");
    await sharedPage.fill("#externalUrl", "https://example.com/f3-rename");

    await sharedPage.getByRole("button", { name: "등록" }).click();
    await expect(sharedPage).toHaveURL(/\/admin\/solutions$/, { timeout: 15_000 });
    await sharedPage.waitForLoadState("networkidle");

    // 공개 URL 접근 확인
    const response = await sharedPage.goto(`/solutions/${INITIAL_SLUG}`);
    expect(response?.status()).toBe(200);
  });

  // 2. 편집 페이지에서 슬러그 변경 -----------------------------------
  test("편집 폼에서 슬러그를 변경하면 새 URL에서 200 응답을 받는다", async () => {
    await sharedPage.goto(`/admin/solutions/${INITIAL_SLUG}/edit`);
    await sharedPage.waitForLoadState("networkidle");

    // 슬러그 입력란이 편집 가능한지 확인 (readonly/disabled 해제)
    const slugInput = sharedPage.locator("#slug");
    await expect(slugInput).toBeVisible();
    await expect(slugInput).not.toBeDisabled();

    // helper text 확인
    await expect(sharedPage.getByText("슬러그를 변경하면 이전 URL은 자동으로 새 슬러그로 리다이렉트됩니다.")).toBeVisible();

    // 슬러그 변경
    await slugInput.fill(RENAMED_SLUG);

    await sharedPage.getByRole("button", { name: "저장" }).click();
    await expect(sharedPage).toHaveURL(/\/admin\/solutions$/, { timeout: 15_000 });
    await sharedPage.waitForLoadState("networkidle");

    // 새 슬러그 URL에서 200 응답 확인
    const response = await sharedPage.goto(`/solutions/${RENAMED_SLUG}`);
    expect(response?.status()).toBe(200);
  });

  // 3. 옛 슬러그 리다이렉트 검증 -------------------------------------
  test("옛 슬러그 URL로 접근하면 새 슬러그 URL로 리다이렉트된다", async () => {
    // page.goto 는 리다이렉트를 자동으로 따라감
    // 최종 URL이 새 슬러그를 가리키는지 확인
    await sharedPage.goto(`/solutions/${INITIAL_SLUG}`);
    await sharedPage.waitForLoadState("networkidle");

    // 리다이렉트 후 최종 URL이 새 슬러그를 포함해야 함
    await expect(sharedPage).toHaveURL(new RegExp(`/solutions/${RENAMED_SLUG}`));
  });

  // 4. 솔루션 삭제 (정리) -------------------------------------------
  test("생성한 솔루션을 삭제하면 새 슬러그 URL에서 404 응답을 받는다", async () => {
    // API 직접 DELETE
    const res = await sharedPage.request.delete(`/api/solutions/${RENAMED_SLUG}`);
    expect(res.status()).toBe(204);

    // 삭제 후 공개 URL 404 확인
    const response = await sharedPage.goto(`/solutions/${RENAMED_SLUG}`);
    expect(response?.status()).toBe(404);
  });
});
