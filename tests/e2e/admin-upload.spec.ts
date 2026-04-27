import { test, expect, type Page, type BrowserContext } from "@playwright/test";

// ──────────────────────────────────────────────────────────────────────────
// 썸네일 업로드 E2E — 관리자 솔루션 폼에서 이미지 업로드 검증
// 업로드된 파일은 public/uploads/<uuid>.png 로 디스크에 남음 (M1 정책: cleanup 없음)
// ──────────────────────────────────────────────────────────────────────────

// 1x1 최소 PNG (base64) — Playwright setInputFiles buffer 방식
const PNG_1X1_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

// auth-spec 검증 패턴
async function performLogin(page: Page) {
  await page.goto("/admin/login");
  await page.waitForSelector("#email", { timeout: 15_000 });
  await page.fill("#email", "admin@example.com");
  await page.fill("#password", "change-me");
  await page.getByRole("button", { name: "로그인" }).click();
  await expect(page).toHaveURL(/\/admin$/, { timeout: 15_000 });
}

test.describe("썸네일 업로드", () => {
  let sharedPage: Page;
  let sharedContext: BrowserContext;

  // 그룹 시작 시 한 번만 로그인
  test.beforeAll(async ({ browser }) => {
    sharedContext = await browser.newContext();
    sharedPage = await sharedContext.newPage();
    await performLogin(sharedPage);
  });

  test.afterAll(async () => {
    await sharedContext.close();
  });

  // 1. 정상 PNG 업로드 후 미리보기 표시 --------------------------------
  test("유효한 PNG 파일 업로드 시 미리보기 이미지가 렌더된다", async () => {
    await sharedPage.goto("/admin/solutions/new");
    await sharedPage.waitForLoadState("networkidle");

    const pngBuffer = Buffer.from(PNG_1X1_BASE64, "base64");

    // ThumbnailUploader 의 file input 은 sr-only(시각적으로 숨겨진) 요소
    // { force: true } 로 비가시 요소에도 파일 주입 가능
    const fileInput = sharedPage.locator('input[type="file"]').first();
    await fileInput.setInputFiles(
      {
        name: "thumbnail.png",
        mimeType: "image/png",
        buffer: pngBuffer,
      },
      { force: true }
    );

    // 업로드 성공 후 미리보기 img 요소가 나타나야 함
    await expect(sharedPage.getByAltText("썸네일 미리보기")).toBeVisible({ timeout: 15_000 });

    // Next.js route-announcer 가 아닌 ThumbnailUploader 에러 알림이 없어야 함
    // ThumbnailUploader 의 에러 p 태그: role="alert" class="text-sm text-red-700"
    await expect(sharedPage.locator('p[role="alert"].text-red-700')).not.toBeVisible();
  });

  // 2. 잘못된 파일(text) 업로드 시 에러 표시 -------------------------
  test("허용되지 않는 파일 업로드 시 에러 메시지가 표시된다", async () => {
    await sharedPage.goto("/admin/solutions/new");
    await sharedPage.waitForLoadState("networkidle");

    const textBuffer = Buffer.from("this is not an image file");
    const fileInput = sharedPage.locator('input[type="file"]').first();
    await fileInput.setInputFiles(
      {
        name: "test.txt",
        mimeType: "text/plain",
        buffer: textBuffer,
      },
      { force: true }
    );

    // 서버가 400 invalid_image 반환 → ThumbnailUploader 가 에러 메시지 표시
    await expect(
      sharedPage.getByText("허용되지 않는 이미지 형식입니다")
    ).toBeVisible({ timeout: 15_000 });
  });
});
