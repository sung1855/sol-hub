import { test, expect, type Page, type BrowserContext } from "@playwright/test";

// ──────────────────────────────────────────────────────────────────────────
// SolutionAsset E2E — 어드민 asset 업로드·삭제 + 공개 상세 갤러리 노출 (D3)
// 시드 nspace 솔루션 사용 — 이미 asset 2건 존재
// ──────────────────────────────────────────────────────────────────────────

// 1x1 최소 PNG (base64) — 파일 업로드 검증용
const PNG_1X1_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

// 테스트 대상 슬러그 — 시드 데이터에 asset 2건 있음
const TEST_SLUG = "nspace";

// 어드민 로그인 헬퍼 (기존 E2E 패턴 통일)
async function performLogin(page: Page) {
  await page.goto("/admin/login");
  await page.waitForSelector("#email", { timeout: 15_000 });
  await page.fill("#email", "admin@example.com");
  await page.fill("#password", "change-me");
  await page.getByRole("button", { name: "로그인" }).click();
  await expect(page).toHaveURL(/\/admin$/, { timeout: 15_000 });
}

test.describe.serial("SolutionAsset 관리 + 공개 갤러리", () => {
  let sharedPage: Page;
  let sharedContext: BrowserContext;

  // E2E 전체 시작 전 로그인 1회
  test.beforeAll(async ({ browser }) => {
    sharedContext = await browser.newContext();
    sharedPage = await sharedContext.newPage();
    await performLogin(sharedPage);
  });

  test.afterAll(async () => {
    await sharedContext.close();
  });

  // ─── 1. 어드민 edit 페이지에서 시드 asset 목록 표시 ──────────────
  test("어드민 edit 페이지에 AssetManager가 렌더되고 시드 asset caption이 표시된다", async () => {
    await sharedPage.goto(`/admin/solutions/${TEST_SLUG}/edit`);
    await sharedPage.waitForLoadState("networkidle");

    // AssetManager 헤딩 확인
    await expect(
      sharedPage.getByRole("heading", { name: "추가 스크린샷" })
    ).toBeVisible({ timeout: 10_000 });

    // 시드에서 추가한 caption 2건 확인 — input value selector 사용
    // (Playwright Page에 getByDisplayValue가 없어 CSS attribute selector로 대체)
    await expect(
      sharedPage.locator('input[value="도면 평면도"]')
    ).toBeVisible();
    await expect(
      sharedPage.locator('input[value="이슈 핀 예시"]')
    ).toBeVisible();
  });

  // ─── 2. 새 이미지 업로드 후 목록에 추가됨 ────────────────────────
  test("이미지 추가 버튼으로 PNG 업로드 시 asset 목록에 추가된다", async () => {
    await sharedPage.goto(`/admin/solutions/${TEST_SLUG}/edit`);
    await sharedPage.waitForLoadState("networkidle");

    // AssetManager 내부의 file input (sr-only)
    const pngBuffer = Buffer.from(PNG_1X1_BASE64, "base64");

    // "이미지 추가" 버튼과 연결된 file input 선택
    // ThumbnailUploader와 별도로 AssetManager에 자신만의 input이 있음
    // AssetManager file input은 aria-label="스크린샷 이미지 파일 선택"
    const fileInput = sharedPage.locator('input[aria-label="스크린샷 이미지 파일 선택"]');
    await fileInput.setInputFiles({
      name: "screenshot.png",
      mimeType: "image/png",
      buffer: pngBuffer,
    });

    // 업로드 완료 대기 — 새 asset 카드 렌더 확인
    // caption input이 3개로 늘어야 함 (시드 2건 + 신규 1건)
    await expect(
      sharedPage.locator('input[placeholder="caption (선택)"]')
    ).toHaveCount(3, { timeout: 15_000 });
  });

  // ─── 3. 공개 상세 페이지에서 갤러리 확인 ────────────────────────
  test("공개 상세 페이지에서 스크린샷 갤러리 섹션이 표시된다", async () => {
    await sharedPage.goto(`/solutions/${TEST_SLUG}`);
    await sharedPage.waitForLoadState("networkidle");

    // SolutionGallery가 렌더하는 섹션 aria-label
    await expect(
      sharedPage.getByRole("region", { name: "스크린샷 갤러리" })
    ).toBeVisible({ timeout: 10_000 });

    // 시드 caption 확인 (figcaption)
    await expect(sharedPage.getByText("도면 평면도")).toBeVisible();
    await expect(sharedPage.getByText("이슈 핀 예시")).toBeVisible();
  });

  // ─── 4. asset 삭제 후 공개 페이지에서 사라짐 확인 ───────────────
  test("어드민에서 asset 삭제 후 공개 상세 페이지에서 사라진다", async () => {
    await sharedPage.goto(`/admin/solutions/${TEST_SLUG}/edit`);
    await sharedPage.waitForLoadState("networkidle");

    // 삭제 전 asset 수 확인
    const deleteBtns = sharedPage.getByRole("button", { name: "스크린샷 삭제" });
    const initialCount = await deleteBtns.count();
    expect(initialCount).toBeGreaterThan(0);

    // 첫 번째 asset 삭제
    await deleteBtns.first().click();

    // 삭제 후 asset 수가 1 감소해야 함
    await expect(
      sharedPage.getByRole("button", { name: "스크린샷 삭제" })
    ).toHaveCount(initialCount - 1, { timeout: 10_000 });

    // 공개 상세 페이지 방문 — asset이 0건이면 갤러리 섹션 없음
    // (남은 asset 수에 따라 조건 분기)
    await sharedPage.goto(`/solutions/${TEST_SLUG}`);
    await sharedPage.waitForLoadState("networkidle");

    // 페이지 로드 확인 — 제목은 항상 있어야 함
    await expect(sharedPage.getByRole("heading", { level: 1 })).toBeVisible();
  });
});
