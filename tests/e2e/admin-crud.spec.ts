import { test, expect, type Page, type BrowserContext } from "@playwright/test";

// ──────────────────────────────────────────────────────────────────────────
// 관리자 CRUD E2E — 솔루션 생성·편집·삭제·공개 페이지 반영 검증
// 고정 slug: e2e-test-crud (afterAll 에서 삭제 정리)
// 시드 3건(3d-planner, kanban-lite, diagram-studio) 변경 금지
// ──────────────────────────────────────────────────────────────────────────

const TEST_SLUG = "e2e-test-crud";
const TEST_TITLE = "E2E 테스트 솔루션";
const TEST_TITLE_EDITED = "E2E 테스트 솔루션 (수정)";

// auth-spec 검증 패턴 — login 성공까지 기다리지만 한 번만 호출
async function performLogin(page: Page) {
  await page.goto("/admin/login");
  await page.waitForSelector("#email", { timeout: 15_000 });
  await page.fill("#email", "admin@example.com");
  await page.fill("#password", "change-me");
  await page.getByRole("button", { name: "로그인" }).click();
  // /admin 대시보드로 이동 확인 (auth-spec 동일 패턴)
  await expect(page).toHaveURL(/\/admin$/, { timeout: 15_000 });
}

// ─────────────────────────────────────────────────────────────
// serial 그룹 — 테스트 순서 보장, 공유 page 객체 사용
// serial describe 에서는 각 test 가 같은 context 를 공유함
// → 최초 로그인 1회 후 세션 쿠키 유지
// ─────────────────────────────────────────────────────────────
test.describe.serial("관리자 CRUD", () => {
  let sharedPage: Page;
  let sharedContext: BrowserContext;

  // 그룹 시작 시 한 번만 로그인
  test.beforeAll(async ({ browser }) => {
    sharedContext = await browser.newContext();
    sharedPage = await sharedContext.newPage();
    await performLogin(sharedPage);
  });

  // 그룹 종료 후 정리: 잔여 데이터 삭제 + context 닫기
  test.afterAll(async () => {
    try {
      // 세션이 살아있다면 API DELETE 로 정리
      const res = await sharedPage.request.delete(`/api/solutions/${TEST_SLUG}`);
      if (res.status() !== 204 && res.status() !== 404) {
        console.warn(`[cleanup] DELETE ${TEST_SLUG} => ${res.status()}`);
      }
    } catch {
      // 이미 삭제되었거나 없음 — 무시
    } finally {
      await sharedContext.close();
    }
  });

  // 1. 목록 진입 ---------------------------------------------------
  test("로그인 후 /admin/solutions 에 진입하면 '새 프로젝트' 버튼과 시드 6건이 보인다", async () => {
    await sharedPage.goto("/admin/solutions");
    await sharedPage.waitForLoadState("networkidle");

    // Button asChild + Link 조합의 "새 프로젝트" 링크 확인
    await expect(sharedPage.getByRole("link", { name: "새 프로젝트" })).toBeVisible({ timeout: 10_000 });

    // 시드 데이터 6건이 모두 표에 표시되어야 함
    await expect(sharedPage.getByText("3D Planner")).toBeVisible();
    await expect(sharedPage.getByText("Kanban Lite")).toBeVisible();
    await expect(sharedPage.getByText("Diagram Studio")).toBeVisible();
    await expect(sharedPage.getByText("Regex Tester")).toBeVisible();
    await expect(sharedPage.getByText("JSON Formatter")).toBeVisible();
    await expect(sharedPage.getByText("NSPACE")).toBeVisible();
  });

  // 2. 생성 -------------------------------------------------------
  test("새 솔루션 폼을 작성하고 제출하면 목록에 새 항목이 나타난다", async () => {
    await sharedPage.goto("/admin/solutions/new");
    await sharedPage.waitForLoadState("networkidle");

    // 폼 필드 입력
    await sharedPage.fill("#slug", TEST_SLUG);
    await sharedPage.fill("#title", TEST_TITLE);
    await sharedPage.fill("#summary", "E2E 자동 생성 솔루션 요약");
    await sharedPage.fill("#externalUrl", "https://example.com/e2e");

    // 등록 버튼 클릭
    await sharedPage.getByRole("button", { name: "등록" }).click();

    // 성공 시 /admin/solutions 로 이동
    await expect(sharedPage).toHaveURL(/\/admin\/solutions$/, { timeout: 15_000 });
    await sharedPage.waitForLoadState("networkidle");

    // 목록에 새 항목 표시 확인
    await expect(sharedPage.getByText(TEST_TITLE)).toBeVisible({ timeout: 10_000 });
  });

  // 3. 편집 -------------------------------------------------------
  test("생성된 항목의 편집 버튼을 클릭해 제목을 수정하면 목록에 갱신된다", async () => {
    await sharedPage.goto("/admin/solutions");
    await sharedPage.waitForLoadState("networkidle");

    // TEST_SLUG 가 있는 행의 편집 링크 클릭
    const row = sharedPage.locator("tr").filter({ hasText: TEST_SLUG });
    await row.getByRole("link", { name: "편집" }).click();

    // 편집 페이지로 이동 확인
    await expect(sharedPage).toHaveURL(new RegExp(`/admin/solutions/${TEST_SLUG}/edit`), {
      timeout: 15_000,
    });

    // 제목 필드 클리어 후 새 값 입력
    await sharedPage.fill("#title", TEST_TITLE_EDITED);

    // 저장 버튼 클릭
    await sharedPage.getByRole("button", { name: "저장" }).click();

    // /admin/solutions 로 복귀
    await expect(sharedPage).toHaveURL(/\/admin\/solutions$/, { timeout: 15_000 });
    await sharedPage.waitForLoadState("networkidle");

    // 수정된 제목이 목록에 표시되어야 함
    await expect(sharedPage.getByText(TEST_TITLE_EDITED)).toBeVisible({ timeout: 10_000 });
  });

  // 4. 공개 페이지 반영 -------------------------------------------
  test("편집된 솔루션이 메인 페이지 카드로 보인다", async () => {
    await sharedPage.goto("/");
    await sharedPage.waitForLoadState("networkidle");

    // 수정된 제목의 카드가 홈에 표시되어야 함
    await expect(sharedPage.getByText(TEST_TITLE_EDITED)).toBeVisible({ timeout: 10_000 });
  });

  // 5. 삭제 -------------------------------------------------------
  test("관리자 목록에서 삭제 버튼 클릭 후 확인하면 항목이 사라진다", async () => {
    await sharedPage.goto("/admin/solutions");
    await sharedPage.waitForLoadState("networkidle");

    // TEST_SLUG 행의 삭제 버튼 클릭
    const row = sharedPage.locator("tr").filter({ hasText: TEST_SLUG });
    await row.getByRole("button", { name: "삭제" }).click();

    // 확인 모달의 "삭제 확인" 버튼 클릭
    await sharedPage.getByRole("button", { name: "삭제 확인" }).click();

    // 모달이 닫힐 때까지 대기 (Dialog 닫힘 = role=dialog 요소 없어짐)
    await expect(sharedPage.getByRole("dialog")).not.toBeVisible({ timeout: 10_000 });

    // 목록에서 해당 항목이 사라져야 함 (테이블 행 기준으로 정확하게 확인)
    await expect(
      sharedPage.locator("tr").filter({ hasText: TEST_SLUG })
    ).not.toBeVisible({ timeout: 10_000 });
  });

  // 6. 공개 페이지에서도 사라짐 -----------------------------------
  test("삭제된 솔루션은 메인 페이지 카드에서도 보이지 않는다", async () => {
    await sharedPage.goto("/");
    await sharedPage.waitForLoadState("networkidle");

    // 삭제된 솔루션 제목이 홈에 없어야 함
    await expect(sharedPage.getByText(TEST_TITLE_EDITED)).not.toBeVisible({ timeout: 10_000 });
  });
});
