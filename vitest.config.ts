import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";

// Vitest 설정 — jsdom 환경, @/* 경로 별칭, 셋업 파일 지정
export default defineConfig({
  plugins: [react()],
  test: {
    // 브라우저 DOM API를 jsdom으로 시뮬레이션
    environment: "jsdom",
    // jest-dom matcher 자동 등록
    setupFiles: ["./src/test/setup.ts"],
    // 글로벌 describe/it/expect 자동 주입
    globals: true,
    // Playwright E2E 파일은 Vitest 대상에서 제외
    exclude: ["node_modules/**", "tests/e2e/**"],
    // 유닛/컴포넌트 테스트 파일만 대상
    include: ["src/**/*.test.ts", "src/**/*.test.tsx", "tests/unit/**/*.test.ts"],
  },
  resolve: {
    alias: {
      // tsconfig.json paths와 동일하게 맞춤
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
