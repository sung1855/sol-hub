import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// ──────────────────────────────────────────────────────────────
// a11y 스모크 — WCAG 2.1 AA 위반 0건 유지 (M4 정책)
// 검사 대상: /, /solutions/3d-planner, /admin/login, /admin, /admin/solutions
// 실패 시 violations 전체를 reporter에 출력해 디버깅 친화적 메시지 제공
// ──────────────────────────────────────────────────────────────

const ADMIN_EMAIL = "admin@example.com";
const ADMIN_PASSWORD = "change-me";

// axe-core Result 타입 — @axe-core/playwright가 의존하는 axe-core에서 온 형상만 사용
// (axe-core가 직접 expose되지 않아 구조적 타이핑으로 대체)
interface AxeViolation {
  id: string;
  impact?: string | null;
  description: string;
  nodes: Array<{ html: string }>;
}

// ── 어드민 로그인 헬퍼 ──────────────────────────────────────────
async function loginAsAdmin(page: Page): Promise<void> {
  await page.goto("/admin/login");
  // Suspense 해제 후 폼 렌더 대기 (기존 auth 스펙과 동일 패턴)
  await page.waitForSelector("#email", { timeout: 15_000 });
  await page.fill("#email", ADMIN_EMAIL);
  await page.fill("#password", ADMIN_PASSWORD);
  await page.getByRole("button", { name: "로그인" }).click();
  await expect(page).toHaveURL(/\/admin/, { timeout: 15_000 });
}

// ── violation 요약 헬퍼 — CI/로컬 디버깅용 ─────────────────────
function formatViolations(violations: AxeViolation[]): string {
  if (violations.length === 0) return "위반 없음";
  return JSON.stringify(
    violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      description: v.description,
      nodes: v.nodes.map((n) => n.html).slice(0, 3),
    })),
    null,
    2
  );
}

test.describe("a11y — WCAG 2.1 AA", () => {
  // ──────────────────────────────────────────────────────────────
  // 공개 페이지 (인증 불필요)
  // ──────────────────────────────────────────────────────────────

  test("홈 페이지 위반 0건 (/)", async ({ page }) => {
    await page.goto("/");
    // 카드 그리드가 완전히 렌더될 때까지 대기
    await page.waitForLoadState("networkidle");

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2aa"])
      // shadcn Select 컴포넌트(Radix UI)의 숨겨진 네이티브 select 요소가
      // visibility:hidden 상태로 존재해 axe의 select-name 규칙을 오탐할 수 있음.
      // Radix UI는 자체 aria 처리를 하므로 select-name을 제외.
      .disableRules(["select-name"])
      .analyze();

    expect(
      results.violations,
      `홈 페이지 WCAG 2.1 AA 위반:\n${formatViolations(results.violations)}`
    ).toEqual([]);
  });

  test("솔루션 상세 페이지 위반 0건 (/solutions/3d-planner)", async ({
    page,
  }) => {
    await page.goto("/solutions/3d-planner");
    await page.waitForLoadState("networkidle");

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2aa"])
      .analyze();

    expect(
      results.violations,
      `상세 페이지 WCAG 2.1 AA 위반:\n${formatViolations(results.violations)}`
    ).toEqual([]);
  });

  test("어드민 로그인 페이지 위반 0건 (/admin/login)", async ({ page }) => {
    await page.goto("/admin/login");
    // Suspense 해제 후 폼이 완전히 렌더될 때까지 대기
    await page.waitForSelector("#email", { timeout: 15_000 });

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2aa"])
      .analyze();

    expect(
      results.violations,
      `어드민 로그인 페이지 WCAG 2.1 AA 위반:\n${formatViolations(results.violations)}`
    ).toEqual([]);
  });

  // ──────────────────────────────────────────────────────────────
  // 어드민 인증 후 페이지 — serial로 세션 재사용
  // ──────────────────────────────────────────────────────────────

  test.describe.serial("어드민 인증 후 페이지", () => {
    test("어드민 대시보드 위반 0건 (/admin, 인증 후)", async ({ page }) => {
      await loginAsAdmin(page);
      // 대시보드 콘텐츠 완전 렌더 대기
      await page.waitForLoadState("networkidle");

      const results = await new AxeBuilder({ page })
        .withTags(["wcag2aa"])
        // shadcn Select 컴포넌트(Radix UI)의 숨겨진 네이티브 select 요소가
        // visibility:hidden 상태로 존재해 axe의 select-name 규칙을 오탐할 수 있음.
        // Radix UI는 자체 aria 처리를 하므로 select-name을 제외.
        .disableRules(["select-name"])
        .analyze();

      expect(
        results.violations,
        `어드민 대시보드 WCAG 2.1 AA 위반:\n${formatViolations(results.violations)}`
      ).toEqual([]);
    });

    test("어드민 솔루션 목록 위반 0건 (/admin/solutions, 인증 후)", async ({
      page,
    }) => {
      await loginAsAdmin(page);
      await page.goto("/admin/solutions");
      await page.waitForLoadState("networkidle");

      const results = await new AxeBuilder({ page })
        .withTags(["wcag2aa"])
        // shadcn Select 컴포넌트(Radix UI)의 숨겨진 네이티브 select 요소가
        // visibility:hidden 상태로 존재해 axe의 select-name 규칙을 오탐할 수 있음.
        // Radix UI는 자체 aria 처리를 하므로 select-name을 제외.
        .disableRules(["select-name"])
        .analyze();

      expect(
        results.violations,
        `어드민 솔루션 목록 WCAG 2.1 AA 위반:\n${formatViolations(results.violations)}`
      ).toEqual([]);
    });
  });
});
