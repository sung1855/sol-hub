import { test, expect, type Page, type BrowserContext } from "@playwright/test";

// ──────────────────────────────────────────────────────────────────────────
// 관리자 계정 관리 E2E — 추가/로그인/삭제 시나리오
// 시드 계정: admin@example.com / change-me
// 생성된 테스트 계정은 afterAll에서 정리
// ──────────────────────────────────────────────────────────────────────────

// 테스트용 임시 관리자 계정 — 충돌 방지를 위해 타임스탬프 포함
const TEST_ADMIN_EMAIL = `e2e-admin-${Date.now()}@test.local`;
const TEST_ADMIN_PASSWORD = "e2e-test-pw-1234";

// 시드 관리자로 로그인 헬퍼
async function performLoginAs(page: Page, email: string, password: string) {
  await page.goto("/admin/login");
  await page.waitForSelector("#email", { timeout: 15_000 });
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.getByRole("button", { name: "로그인" }).click();
  await expect(page).toHaveURL(/\/admin$/, { timeout: 15_000 });
}

// ─────────────────────────────────────────────────────────────
// serial 그룹 — 순서 보장: 생성 → 신규 로그인 확인 → 삭제
// ─────────────────────────────────────────────────────────────
test.describe.serial("관리자 계정 관리", () => {
  let sharedPage: Page;
  let sharedContext: BrowserContext;

  // 그룹 시작 시 시드 admin으로 로그인
  test.beforeAll(async ({ browser }) => {
    sharedContext = await browser.newContext();
    sharedPage = await sharedContext.newPage();
    await performLoginAs(sharedPage, "admin@example.com", "change-me");
  });

  // 그룹 종료 후 정리 — 생성된 테스트 계정을 API로 삭제
  test.afterAll(async () => {
    try {
      // 테스트 계정 id 조회 후 삭제
      const listRes = await sharedPage.request.get("/api/admins");
      if (listRes.ok()) {
        const body = await listRes.json();
        const target = (body.data as { id: string; email: string }[]).find(
          (a) => a.email === TEST_ADMIN_EMAIL
        );
        if (target) {
          await sharedPage.request.delete(`/api/admins/${target.id}`);
        }
      }
    } catch {
      // 이미 삭제됨 — 무시
    } finally {
      await sharedContext.close();
    }
  });

  // 1. 목록 진입 ---------------------------------------------------
  test("/admin/admins 에 진입하면 시드 admin 1건이 보인다", async () => {
    await sharedPage.goto("/admin/admins");
    await sharedPage.waitForLoadState("networkidle");

    // 헤더 확인
    await expect(
      sharedPage.getByRole("heading", { name: "관리자 계정" })
    ).toBeVisible({ timeout: 10_000 });

    // 시드 admin 이메일이 목록에 보임
    await expect(
      sharedPage.getByText("admin@example.com")
    ).toBeVisible();

    // "새 관리자 추가" 버튼 존재
    await expect(
      sharedPage.getByRole("link", { name: "새 관리자 추가" })
    ).toBeVisible();
  });

  // 2. 새 관리자 생성 ---------------------------------------------------
  test("새 관리자 추가 폼으로 임시 계정을 생성하면 목록에 보인다", async () => {
    await sharedPage.goto("/admin/admins/new");
    await sharedPage.waitForLoadState("networkidle");

    // 이메일 + 비밀번호 입력
    await sharedPage.fill("#admin-email", TEST_ADMIN_EMAIL);
    await sharedPage.fill("#admin-password", TEST_ADMIN_PASSWORD);

    // 추가 버튼 클릭
    await sharedPage.getByRole("button", { name: "추가" }).click();

    // 목록 페이지로 이동 확인
    await expect(sharedPage).toHaveURL(/\/admin\/admins$/, { timeout: 10_000 });

    // 새 계정 이메일이 목록에 보임
    await expect(
      sharedPage.getByText(TEST_ADMIN_EMAIL)
    ).toBeVisible({ timeout: 10_000 });
  });

  // 3. 새 계정으로 로그인 ---------------------------------------------------
  test("새 관리자 자격증명으로 로그아웃 후 로그인하면 /admin 에 진입 가능하다", async () => {
    // 현재 세션 로그아웃
    await sharedPage.goto("/admin");
    await sharedPage.waitForLoadState("networkidle");
    await sharedPage.getByRole("button", { name: "로그아웃" }).click();
    await sharedPage.waitForURL(/\/admin\/login/, { timeout: 10_000 });

    // 새 계정으로 로그인
    await sharedPage.fill("#email", TEST_ADMIN_EMAIL);
    await sharedPage.fill("#password", TEST_ADMIN_PASSWORD);
    await sharedPage.getByRole("button", { name: "로그인" }).click();

    // /admin 진입 확인
    await expect(sharedPage).toHaveURL(/\/admin$/, { timeout: 15_000 });

    // 새 계정 이메일이 대시보드에 표시되는지 확인
    await expect(sharedPage.getByText(TEST_ADMIN_EMAIL)).toBeVisible();
  });

  // 4. 시드 admin으로 재로그인 후 신규 계정 삭제 ---------------------------------------------------
  test("시드 admin으로 재로그인 후 신규 계정을 삭제하면 목록에서 사라진다", async () => {
    // 현재 세션(신규 계정) 로그아웃
    await sharedPage.goto("/admin");
    await sharedPage.waitForLoadState("networkidle");
    await sharedPage.getByRole("button", { name: "로그아웃" }).click();
    await sharedPage.waitForURL(/\/admin\/login/, { timeout: 10_000 });

    // 시드 admin으로 재로그인
    await sharedPage.fill("#email", "admin@example.com");
    await sharedPage.fill("#password", "change-me");
    await sharedPage.getByRole("button", { name: "로그인" }).click();
    await expect(sharedPage).toHaveURL(/\/admin$/, { timeout: 15_000 });

    // 관리자 목록으로 이동
    await sharedPage.goto("/admin/admins");
    await sharedPage.waitForLoadState("networkidle");

    // 새 계정 행이 보임
    await expect(
      sharedPage.getByText(TEST_ADMIN_EMAIL)
    ).toBeVisible({ timeout: 10_000 });

    // 해당 행의 삭제 버튼 클릭
    // 신규 계정 행의 삭제 버튼 찾기 — 해당 행을 특정
    const targetRow = sharedPage.getByRole("row").filter({
      has: sharedPage.getByText(TEST_ADMIN_EMAIL),
    });
    await targetRow.getByRole("button", { name: "삭제" }).click();

    // 확인 모달 — 삭제 확인 버튼 클릭
    await sharedPage.getByRole("button", { name: "삭제 확인" }).click();

    // 목록에서 사라짐 확인
    await expect(
      sharedPage.getByText(TEST_ADMIN_EMAIL)
    ).not.toBeVisible({ timeout: 10_000 });
  });
});
