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
    // /uploads/* 경로는 public 폴더에서 서빙되는 로컬 업로드 이미지
    // next/image가 unoptimized 없이 처리할 수 있도록 remotePatterns 대신 localPatterns 불필요
    // 외부 이미지(https://)를 thumbnailUrl로 쓸 경우를 대비해 remotePatterns 추가
    remotePatterns: [
      {
        // 개발 환경 로컬 서버
        protocol: "http",
        hostname: "localhost",
        port: "3000",
        pathname: "/uploads/**",
      },
    ],
  },
};

export default nextConfig;
