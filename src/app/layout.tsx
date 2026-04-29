import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { ThemeToggle } from "@/components/ThemeToggle";
import "./globals.css";

export const metadata: Metadata = {
  title: "sol-hub",
  description: "다양한 웹 프로젝트 솔루션을 한 자리에",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // proxy.ts에서 요청별로 생성한 nonce를 x-nonce 헤더로 수신 — ADR-0016
  const headerStore = await headers();
  const nonce = headerStore.get("x-nonce") ?? undefined;

  return (
    <html lang="ko" suppressHydrationWarning>
      <head>
        {/* Pretendard Variable CDN — DESIGN_SYSTEM §3.1 (next/font/local 대신 CDN으로 빠른 적용) */}
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
        />
        {/* FOUC 방지 인라인 스크립트 — 브라우저 파싱 즉시 실행하여 dark 클래스 선결정 (DESIGN_SYSTEM §1.3, ADR-0013).
            <head> 안에 둬야 HTML 표준(<script>는 <html>의 직접 자식 불가)과 hydration 규칙 모두 충족.
            dangerouslySetInnerHTML: 정적 문자열이므로 XSS 위험 없음 (SECURITY_NOTES와 충돌 없음).
            nonce: proxy.ts가 생성한 요청별 nonce — CSP script-src 'nonce-...' 허용 (ADR-0016). */}
        <script
          nonce={nonce}
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('sol-hub-theme')||'system';var d=t==='dark'||(t==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);}catch(e){}})();`,
          }}
        />
      </head>
      <body className="font-sans bg-background text-foreground min-h-screen flex flex-col">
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
            {/* next/link 사용 — ESLint no-html-link-for-pages 준수 */}
            <Link
              href="/"
              className="text-lg font-bold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 rounded"
            >
              sol-hub
            </Link>
            {/* 헤더 우측 영역 — 테마 토글 (DESIGN_SYSTEM §1.3, ADR-0013) */}
            <ThemeToggle />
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
      </body>
    </html>
  );
}
