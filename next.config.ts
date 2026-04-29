import type { NextConfig } from "next";

// 보안 헤더 — SECURITY_NOTES §8
// HSTS: HTTPS 배포 환경에서만 활성 (§10.2) — 로컬에서 추가하지 않음
// CSP: ADR-0011에서 Report-Only 모드로 결정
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

// 프로덕션 환경 여부 — ADR-0011 헤더 분기에 사용
const isProd = process.env.NODE_ENV === "production";

// CSP Report-Only — ADR-0011 §CSP 정책
// 운영 환경에서만 부착(dev는 HMR과 충돌). enforce 승격은 1주+ 모니터링 후
const cspReportOnly = [
  "default-src 'self'",
  "img-src 'self' data: blob: https:",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

// HSTS — ADR-0011: 프로덕션(HTTPS 가정)에서만 부착
// SOLHUB_HSTS=0 으로 비활성 가능 (HTTPS 미보장 환경 회피용)
const hstsEnabled = isProd && process.env.SOLHUB_HSTS !== "0";

// 프로덕션 전용 헤더 배열 — CSP Report-Only + HSTS (ADR-0011)
const productionOnlyHeaders = isProd
  ? [
      { key: "Content-Security-Policy-Report-Only", value: cspReportOnly },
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

const nextConfig: NextConfig = {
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
    // 개발 전용 — 로컬 dev 서버에서 /uploads/* 를 next/image 로 참조할 때만 필요 (WARN-3)
    // 프로덕션 빌드에서는 비워둠. 외부 CDN/S3 도메인은 별도 ADR 후 명시적 화이트리스트 추가
    remotePatterns: isDev
      ? [
          {
            protocol: "http",
            hostname: "localhost",
            port: "3000",
            pathname: "/uploads/**",
          },
        ]
      : [],
  },
};

export default nextConfig;
