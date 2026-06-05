import type { NextConfig } from "next";

// 보안 헤더 — SECURITY_NOTES §8
// HSTS: HTTPS 배포 환경에서만 활성 (§10.2) — 로컬에서 추가하지 않음
// CSP: ADR-0016에서 nonce 방식으로 전환 — proxy.ts에서 동적으로 부착
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
  { key: "X-XSS-Protection", value: "1; mode=block" },
];

// 개발 환경 여부 — remotePatterns 환경 분기에 사용 (WARN-3)
const isDev = process.env.NODE_ENV === "development";

// 프로덕션 환경 여부 — HSTS 헤더 분기에 사용 (ADR-0011 / ADR-0016)
const isProd = process.env.NODE_ENV === "production";

// HSTS — ADR-0011: 프로덕션(HTTPS 가정)에서만 부착
// SOLHUB_HSTS=0 으로 비활성 가능 (HTTPS 미보장 환경 회피용)
const hstsEnabled = isProd && process.env.SOLHUB_HSTS !== "0";

// 프로덕션 전용 헤더 배열 — HSTS만 (ADR-0011 / ADR-0016)
// CSP는 ADR-0016으로 proxy.ts에서 요청별 nonce와 함께 동적으로 부착
const productionOnlyHeaders = isProd
  ? [
      ...(hstsEnabled
        ? [
            {
              key: "Strict-Transport-Security",
              value: "max-age=31536000; includeSubDomains",
            },
          ]
        : []),
    ]
  : [];

// 서브패스 배포 — NEXT_PUBLIC_BASE_PATH가 빈값/미설정이면 루트 배포(로컬 dev 호환).
// 운영(.env.production.local)에서 "/sol-hub" 등으로 지정.
const subpath = process.env.NEXT_PUBLIC_BASE_PATH || "";

const nextConfig: NextConfig = {
  ...(subpath
    ? {
        basePath: subpath,
        assetPrefix: subpath,
      }
    : {}),
  // dev 모드 좌측 하단 indicator(이슈/빌드 상태) 비활성.
  // 실제 console 에러는 브라우저 DevTools 콘솔에 그대로 출력됨.
  devIndicators: false,
  async headers() {
    return [
      {
        // 모든 경로에 보안 헤더 적용
        source: "/(.*)",
        headers: [...securityHeaders, ...productionOnlyHeaders],
      },
    ];
  },
  images: {
    // 시드 자산이 SVG라 next/image가 처리하려면 명시 허용 필요.
    // 자체 작성한 정적 자산이라 신뢰 가능 — 외부 사용자 SVG 업로드는 별도 정책(SECURITY_NOTES §5에서 SVG 차단).
    dangerouslyAllowSVG: true,
    // SVG 렌더 시 인라인 스크립트 차단 — 외부에서 주입될 가능성 0이지만 defense in depth
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
    // 자체 서빙 자산(/uploads/, /seed/)의 path 화이트리스트.
    // basePath 환경에서는 url 파라미터에 basePath가 prefix된 형태로 전달되므로
    // basePath 포함 패턴도 함께 명시 (로컬 dev는 basePath="" 이라 첫 두 줄로 매칭).
    localPatterns: [
      { pathname: "/uploads/**" },
      { pathname: "/seed/**" },
      ...(subpath
        ? [
            { pathname: `${subpath}/uploads/**` },
            { pathname: `${subpath}/seed/**` },
          ]
        : []),
    ],
    // 외부 도메인은 ADR 후 명시적 화이트리스트 추가
    remotePatterns: [
      // 개발 전용 — 로컬 dev 서버의 /uploads/* (WARN-3)
      ...(isDev
        ? [
            {
              protocol: "http" as const,
              hostname: "localhost",
              port: "3000",
              pathname: "/uploads/**",
            },
          ]
        : []),
    ],
  },
};

export default nextConfig;
