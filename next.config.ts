import type { NextConfig } from "next";

// 보안 헤더 — SECURITY_NOTES §8
// HSTS: HTTPS 배포 환경에서만 활성 (§10.2) — 로컬에서 추가하지 않음
// CSP: §10.1 별도 ADR 심사 후 결정 — 현재 미포함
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

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        // 모든 경로에 보안 헤더 적용
        source: "/(.*)",
        headers: securityHeaders,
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
