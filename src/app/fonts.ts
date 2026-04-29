import localFont from "next/font/local";

// Pretendard Variable (한국어 + 영문). v1.3.9. 라이센스: SIL OFL 1.1
// next/font/local이 빌드 타임에 self-host로 link rel="preload" + font-display:swap 자동 처리
// CDN 의존성 제거 → CSP font-src 'self' 호환 (ADR-0016)
export const pretendard = localFont({
  src: "../../public/fonts/PretendardVariable.subset.woff2",
  // variable font weight 범위 (Pretendard Variable: 100–900)
  weight: "100 900",
  variable: "--font-pretendard",
  display: "swap",
  preload: true,
});
