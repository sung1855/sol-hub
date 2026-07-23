import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import Script from "next/script";
import { LogIn, Settings } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { AuthProvider } from "@/components/AuthProvider";
import { auth } from "@/lib/auth";
import { withBase } from "@/lib/basePath";
import { pretendard } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: "2026 솔리데오 AX 해커톤",
  description: "해커톤 출품 프로젝트를 한 자리에서 확인하세요.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // proxy.ts에서 요청별로 생성한 nonce를 x-nonce 헤더로 수신 — ADR-0016
  const headerStore = await headers();
  const nonce = headerStore.get("x-nonce") ?? undefined;

  // 로그인 상태 — 헤더 우측 버튼 분기 (로그인 / 관리)
  const session = await auth();

  return (
    <html
      lang="ko"
      suppressHydrationWarning
      className={`${pretendard.variable} scroll-smooth`}
    >
      <body className="font-sans bg-background text-foreground min-h-screen flex flex-col">
        {/* FOUC 방지 테마 초기화 (DESIGN_SYSTEM §1.3, ADR-0013).
            next/script beforeInteractive — Next가 문서 <head>에 hydration 전 주입하므로
            React 트리에 <script>를 직접 렌더하지 않음(React 19의 script-tag 경고 회피).
            CSP: script-src 'self' 허용(+요청별 nonce, ADR-0016). */}
        <Script
          src={withBase("/theme-init.js")}
          strategy="beforeInteractive"
          nonce={nonce}
        />
        <AuthProvider>
        {/* 스킵 링크 — DESIGN_SYSTEM §7.2 A11y */}
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:z-50 focus:top-4 focus:left-4 focus:px-4 focus:py-2 focus:bg-accent focus:text-accent-foreground focus:rounded-lg focus:ring-2 focus:ring-white"
        >
          본문으로 바로 가기
        </a>

        {/* 상단 sticky 헤더 */}
        <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur">
          <div className="max-w-7xl mx-auto px-4 sm:px-8 h-14 flex items-center justify-between">
            {/* 브랜드 영역 — 그라데이션 타이틀 + 구분선 + 서브타이틀 */}
            <div className="flex items-center gap-3 min-w-0">
              {/* next/link 사용 — ESLint no-html-link-for-pages 준수 */}
              <Link
                href="/"
                className="shrink-0 text-lg font-extrabold bg-gradient-to-r from-indigo-500 via-purple-500 to-fuchsia-500 bg-clip-text text-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 rounded"
              >
                2026 솔리데오 AX 해커톤
              </Link>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-600" aria-hidden="true">
                |
              </span>
              <span className="hidden sm:inline truncate text-sm font-medium text-slate-500 dark:text-slate-400">
                데이터로 그리는 혁신적인 미래
              </span>
            </div>
            {/* 헤더 우측 영역 — 로그인/관리 버튼 + 테마 토글 */}
            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              {session?.user ? (
                <Link
                  href="/admin"
                  className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 text-sm font-medium text-slate-700 dark:text-slate-300 bg-card border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-900/40 transition-colors"
                >
                  <Settings size={16} aria-hidden="true" />
                  관리
                </Link>
              ) : (
                <Link
                  href="/admin/login"
                  className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 text-sm font-medium text-slate-700 dark:text-slate-300 bg-card border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-900/40 transition-colors"
                >
                  <LogIn size={16} aria-hidden="true" />
                  로그인
                </Link>
              )}
              {/* 테마 토글 (DESIGN_SYSTEM §1.3, ADR-0013) */}
              <ThemeToggle />
            </div>
          </div>
        </header>

        {/* 메인 콘텐츠 영역 */}
        <main id="main-content" className="flex-1">
          {children}
        </main>

        {/* 푸터 */}
        <footer className="border-t py-6">
          <div className="max-w-7xl mx-auto px-4 sm:px-8">
            <p className="text-sm text-muted-foreground text-center">
              © {new Date().getFullYear()} sol-hub. All rights reserved.
            </p>
          </div>
        </footer>
        </AuthProvider>
      </body>
    </html>
  );
}
