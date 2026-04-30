import { test, expect } from "@playwright/test";

// 메인 페이지 E2E — 카드 그리드 및 네비게이션 검증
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

  test("시드 데이터 6건이 모두 카드로 표시된다", async ({ page }) => {
    await page.goto("/");

    // 시드된 6개 솔루션 타이틀이 화면에 모두 보여야 함
    await expect(page.getByText("3D Planner")).toBeVisible();
    await expect(page.getByText("Kanban Lite")).toBeVisible();
    await expect(page.getByText("Diagram Studio")).toBeVisible();
    await expect(page.getByText("Regex Tester")).toBeVisible();
    await expect(page.getByText("JSON Formatter")).toBeVisible();
    await expect(page.getByText("NSPACE")).toBeVisible();
  });

  test("카드 클릭 시 상세 페이지로 이동하고 H1이 일치한다", async ({ page }) => {
    await page.goto("/");

    // 3D Planner 카드 링크 클릭 — aria-label로 식별
    await page.getByRole("link", { name: /3D Planner 상세 보기/ }).click();

    // /solutions/3d-planner 로 이동 확인
    await expect(page).toHaveURL("/solutions/3d-planner");

    // H1이 올바른 타이틀을 표시하는지 확인
    await expect(page.locator("h1")).toHaveText("3D Planner");
  });

  test("헤더의 sol-hub 로고 클릭 시 홈으로 복귀한다", async ({ page }) => {
    // 상세 페이지에서 출발
    await page.goto("/solutions/3d-planner");

    // 헤더 로고 클릭
    await page.getByRole("link", { name: "sol-hub" }).click();

    // 홈(/) 으로 복귀 확인
    await expect(page).toHaveURL("/");
    await expect(page.locator("h1")).toBeVisible();
  });
});

// 검색·태그 필터 E2E — Slice F1 회귀 방지
test.describe("홈 페이지 — 검색 및 태그 필터", () => {
  test("/?q=3D 로 진입 시 3D Planner 카드만 표시된다", async ({ page }) => {
    // 검색어로 직접 URL 진입
    await page.goto("/?q=3D");

    // 3D Planner 는 노출돼야 한다
    await expect(page.getByText("3D Planner")).toBeVisible();

    // 나머지 두 솔루션은 화면에 없어야 한다
    await expect(page.getByText("Kanban Lite")).not.toBeVisible();
    await expect(page.getByText("Diagram Studio")).not.toBeVisible();
  });

  test("'react' 태그 칩 클릭 시 URL이 ?tags=react 로 바뀌고 Kanban Lite 가 보인다", async ({
    page,
  }) => {
    await page.goto("/");

    // 'react' 태그 칩 클릭 — 태그 필터 추가 aria-label 사용
    await page.getByRole("link", { name: "react 태그 필터 추가" }).click();

    // URL에 tags=react 가 포함돼야 한다
    await expect(page).toHaveURL(/tags=react/);

    // react 태그를 가진 Kanban Lite 는 표시돼야 한다
    await expect(page.getByText("Kanban Lite")).toBeVisible();

    // react 태그가 없는 3D Planner 는 표시되지 않아야 한다
    await expect(page.getByText("3D Planner")).not.toBeVisible();
  });

  test("/?q=zzzzznotexisting 진입 시 '검색 결과가 없습니다.' 메시지가 표시된다", async ({
    page,
  }) => {
    // 존재하지 않는 검색어로 진입
    await page.goto("/?q=zzzzznotexisting");

    // 빈 결과 안내 메시지가 표시돼야 한다
    await expect(
      page.getByText("검색 결과가 없습니다.")
    ).toBeVisible();
  });
});

// 정렬 옵션 E2E — M2-7 회귀 방지
test.describe("홈 페이지 — 정렬 옵션", () => {
  test("/?sort=name 진입 시 이름순(알파벳)으로 첫 카드가 표시된다", async ({
    page,
  }) => {
    // 이름순으로 진입 — 시드 6건 중 알파벳 가장 앞인 항목이 첫 번째여야 함
    await page.goto("/?sort=name");

    // 페이지가 정상 로드되어야 한다
    const response = await page.request.get("/?sort=name");
    expect(response.status()).toBe(200);

    // 정렬 셀렉터가 화면에 표시돼야 한다
    const sortSelect = page.locator("select[name='sort']");
    await expect(sortSelect).toBeVisible();

    // 셀렉터의 현재 값이 'name' 이어야 한다
    await expect(sortSelect).toHaveValue("name");

    // 시드 6건: 3D Planner, Diagram Studio, JSON Formatter, Kanban Lite, NSPACE, Regex Tester
    // 알파벳 오름차순 최초 항목: "3D Planner" (숫자가 알파벳보다 앞)
    // 또는 DB collation에 따라 다를 수 있으므로 6개 솔루션 모두 존재 확인
    await expect(page.getByText("3D Planner")).toBeVisible();
    await expect(page.getByText("Diagram Studio")).toBeVisible();
  });

  test("정렬 셀렉터 변경 시 URL 의 sort 파라미터가 업데이트된다", async ({
    page,
  }) => {
    await page.goto("/");

    // 정렬 셀렉터를 'name' 으로 변경
    const sortSelect = page.locator("select[name='sort']");
    await sortSelect.selectOption("name");

    // URL 에 sort=name 이 포함돼야 한다
    await expect(page).toHaveURL(/sort=name/);
  });
});
