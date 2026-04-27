import { defineConfig, devices } from "@playwright/test";

// Playwright E2E 설정 — Chromium 단독, webServer 자동 기동
export default defineConfig({
  // E2E 테스트 파일 위치
  testDir: "./tests/e2e",

  // 각 테스트 최대 실행 시간 (30초)
  timeout: 30_000,

  // 기대값(assertion) 최대 대기 시간
  expect: {
    timeout: 5_000,
  },

  // 실패 시 재시도 없음 (로컬)
  retries: 0,

  // 병렬 워커 1개 (로컬 dev 서버와 충돌 방지)
  workers: 1,

  // HTML 리포트 — CI 연동 시 활용
  reporter: "html",

  use: {
    // dev 서버 기본 URL
    baseURL: "http://localhost:3000",

    // 실패 시 트레이스 수집
    trace: "on-first-retry",
  },

  projects: [
    {
      // CI/로컬 속도를 위해 Chromium 단독 사용
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],

  // 테스트 실행 전 dev 서버 자동 기동
  webServer: {
    command: "pnpm dev --port 3000",
    url: "http://localhost:3000",
    // 이미 실행 중이면 기존 서버 재사용 (포트 충돌 방지)
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
