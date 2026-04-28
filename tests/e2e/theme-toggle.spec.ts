// 다크 모드 ThemeToggle E2E 테스트 — ADR-0013 회귀 방지
// 시드 admin 로그인 없이 공개 홈(/)에서 동작 검증
import { test, expect } from "@playwright/test";

test.describe("ThemeToggle — 다크 모드 E2E", () => {
  test("케이스 1: 초기 진입 시 html 요소가 렌더되고 테마 토글 버튼이 표시된다", async ({
    page,
  }) => {
    // 공개 홈 진입 — localStorage 초기 상태
    await page.goto("/");

    // html 요소가 존재해야 함 — FOUC 방지 스크립트가 동작한 이후
    // OS 다크 설정에 따라 class="" 또는 class="dark" 이므로 값 제한 없이 요소 확인
    await expect(page.locator("html")).toBeAttached();

    // 테마 토글 버튼이 헤더에 표시돼야 함
    await expect(
      page.getByRole("button", { name: /테마 변경/ })
    ).toBeVisible();
  });

  test("케이스 2: localStorage dark 강제 후 리로드 → html에 dark 클래스 + 배경 어두움", async ({
    page,
  }) => {
    // 홈 페이지 접속 후 localStorage 에 dark 저장하고 리로드
    await page.goto("/");
    await page.evaluate(() => {
      localStorage.setItem("sol-hub-theme", "dark");
      location.reload();
    });

    // 리로드 완료 대기
    await page.waitForLoadState("domcontentloaded");

    // FOUC 방지 인라인 스크립트가 html 에 dark 클래스를 부착해야 함
    await expect(page.locator("html")).toHaveClass(/dark/);

    // 배경색이 어두운지 computed style 로 검증 (dark 모드: --background HSL 222.2 84% 4.9%)
    // rgb(7, 10, 23) 또는 유사한 어두운 값이어야 함
    const bgColor = await page.evaluate(() => {
      return window.getComputedStyle(document.body).backgroundColor;
    });

    // 배경이 흰색(rgb(255, 255, 255))이 아니어야 함 — 어두운 배경 확인
    expect(bgColor).not.toBe("rgb(255, 255, 255)");
  });

  test("케이스 3: 토글 버튼 클릭 순환 — system → 라이트 → 다크 → 시스템", async ({
    page,
  }) => {
    // localStorage 초기화 후 홈 접속 (system 모드 시작)
    await page.goto("/");
    await page.evaluate(() => localStorage.removeItem("sol-hub-theme"));
    await page.reload();
    await page.waitForLoadState("domcontentloaded");

    // 헤더의 테마 토글 버튼 식별 — aria-label 에 '테마 변경' 포함
    const toggleBtn = page.getByRole("button", { name: /테마 변경/ });
    await expect(toggleBtn).toBeVisible();

    // 초기 상태: 시스템 모드
    await expect(toggleBtn).toHaveAttribute("aria-label", /시스템/);

    // 1회 클릭 → 라이트 모드
    await toggleBtn.click();
    await expect(toggleBtn).toHaveAttribute("aria-label", /라이트/);

    // 2회 클릭 → 다크 모드
    await toggleBtn.click();
    await expect(toggleBtn).toHaveAttribute("aria-label", /다크/);

    // 3회 클릭 → 시스템 모드로 복귀
    await toggleBtn.click();
    await expect(toggleBtn).toHaveAttribute("aria-label", /시스템/);
  });
});
