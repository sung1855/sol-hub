import { test, expect } from "@playwright/test";

// ──────────────────────────────────────────────────────────────
// 관리자 인증 E2E — 회귀 방지 스위트
// 시드 계정: admin@example.com / change-me
// 각 test 는 Playwright 기본 격리(테스트마다 새 브라우저 컨텍스트)로 독립 실행됨
// ──────────────────────────────────────────────────────────────

// ────────────────────────────────────────────────────────
// 그룹 A: 미인증 접근 / 로그인 폼 검증 / API 공개 여부
// ────────────────────────────────────────────────────────
test.describe("미인증 보호 및 API 접근 제어", () => {
  test("미인증 /admin 접근 시 /admin/login 으로 리다이렉트된다", async ({
    page,
  }) => {
    await page.goto("/admin");

    // 미들웨어가 302 리다이렉트 → /admin/login?callbackUrl=%2Fadmin
    expect(page.url()).toContain("/admin/login");
    expect(page.url()).toContain("callbackUrl");
  });

  test("로그인 폼에 이메일, 비밀번호 필드와 로그인 버튼이 표시된다", async ({
    page,
  }) => {
    await page.goto("/admin/login");

    // 이메일 라벨과 입력 필드 존재
    await expect(page.getByText("이메일")).toBeVisible();
    await expect(page.locator('input[type="email"]')).toBeVisible();

    // 비밀번호 라벨과 입력 필드 존재
    await expect(page.getByText("비밀번호")).toBeVisible();
    await expect(page.locator('input[type="password"]')).toBeVisible();

    // 로그인 버튼 존재
    await expect(page.getByRole("button", { name: "로그인" })).toBeVisible();
  });

  test("잘못된 비밀번호 입력 시 에러 메시지가 표시된다", async ({ page }) => {
    await page.goto("/admin/login");

    // Suspense 해제 후 폼이 렌더링될 때까지 대기
    await page.waitForSelector("#email", { timeout: 10_000 });

    // 올바른 이메일 + 틀린 비밀번호 (id 속성으로 식별 — name 속성 없음)
    await page.fill("#email", "admin@example.com");
    await page.fill("#password", "wrong-password");
    await page.getByRole("button", { name: "로그인" }).click();

    // 에러 메시지 표시 대기
    await expect(
      page.getByText("이메일 또는 비밀번호가 올바르지 않습니다.")
    ).toBeVisible({ timeout: 10_000 });
  });

  test("GET /api/solutions 는 미인증 상태에서도 200 과 items 배열을 반환한다 (회귀 방지)", async ({
    page,
  }) => {
    // 미인증 상태에서 공개 API 호출
    const response = await page.request.get("/api/solutions");

    expect(response.status()).toBe(200);

    const body = await response.json();
    // items 필드가 배열로 존재해야 함
    expect(Array.isArray(body.items)).toBe(true);
  });

  test("미인증 POST /api/solutions 는 401 과 error.code='unauthorized' 를 반환한다", async ({
    page,
  }) => {
    // 미인증 상태에서 쓰기 요청
    const response = await page.request.post("/api/solutions", {
      data: { foo: "bar" },
      headers: { "Content-Type": "application/json" },
    });

    expect(response.status()).toBe(401);

    const body = await response.json();
    expect(body.error.code).toBe("unauthorized");
  });

  test("callbackUrl 이 외부 URL 이면 무시되고 /admin 으로 이동한다 (오픈 리다이렉트 차단)", async ({
    page,
  }) => {
    // 외부 URL을 callbackUrl 로 설정
    await page.goto("/admin/login?callbackUrl=https://evil.com/foo");

    // Suspense 해제 후 폼 렌더링 대기
    await page.waitForSelector("#email", { timeout: 10_000 });

    // 정상 자격증명으로 로그인 (id 속성으로 식별 — name 속성 없음)
    await page.fill("#email", "admin@example.com");
    await page.fill("#password", "change-me");
    await page.getByRole("button", { name: "로그인" }).click();

    // 로그인 성공 후 URL 확인 (10초 대기)
    await expect(page).toHaveURL(/\/admin$/, { timeout: 10_000 });

    // evil.com 으로 이동하지 않았는지 확인
    expect(page.url()).not.toContain("evil.com");
  });
});

// ────────────────────────────────────────────────────────
// 그룹 B: 로그인 성공 → 대시보드 → 로그아웃 시퀀스
// 순서 의존성이 있어 serial 실행으로 묶음
// ────────────────────────────────────────────────────────
test.describe.serial("로그인-로그아웃 시퀀스", () => {
  test("올바른 자격증명 로그인 후 /admin 으로 이동하고 이메일이 표시된다", async ({
    page,
  }) => {
    await page.goto("/admin/login");

    // Suspense 해제 후 폼 렌더링 대기
    await page.waitForSelector("#email", { timeout: 10_000 });

    // 시드 관리자 자격증명으로 로그인 (id 속성으로 식별 — name 속성 없음)
    await page.fill("#email", "admin@example.com");
    await page.fill("#password", "change-me");
    await page.getByRole("button", { name: "로그인" }).click();

    // /admin 대시보드로 이동 확인
    await expect(page).toHaveURL(/\/admin$/, { timeout: 10_000 });

    // 로그인된 이메일이 페이지에 표시되는지 확인
    await expect(page.getByText("admin@example.com")).toBeVisible();
  });

  test("로그아웃 후 /admin 접근 시 /admin/login 으로 리다이렉트된다", async ({
    page,
  }) => {
    // 로그인 상태에서 시작
    await page.goto("/admin/login");
    await page.waitForSelector("#email", { timeout: 10_000 });
    await page.fill("#email", "admin@example.com");
    await page.fill("#password", "change-me");
    await page.getByRole("button", { name: "로그인" }).click();
    await expect(page).toHaveURL(/\/admin$/, { timeout: 10_000 });

    // 로그아웃 버튼 클릭
    await page.getByRole("button", { name: "로그아웃" }).click();

    // 로그아웃 후 URL 안정화 대기
    await page.waitForURL(/\/admin\/login/, { timeout: 10_000 });

    // /admin 재접근 시 로그인 페이지로 리다이렉트
    await page.goto("/admin");
    expect(page.url()).toContain("/admin/login");
  });
});
