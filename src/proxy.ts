// src/proxy.ts
// 관리자 인증 가드 + rate limit — SECURITY_NOTES §2, §3
// Next.js 16: middleware 파일 명 → proxy 로 deprecation. 동작·시그니처 동일,
// export 함수명은 호환을 위해 한쪽으로 통일 가능. 본 프로젝트는 'proxy'로 통일.
// 공동 소유: backend + security (변경 전 security에 알림)
import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { checkRateLimit, peekRateLimit } from "@/lib/rateLimit";
import { withBase } from "@/lib/basePath";
import { audit } from "@/lib/logger";
import type { AdminRole } from "@/../next-auth";

// 유효한 AdminRole 셋 — token.role이 이 중 하나면 인증된 admin으로 판단
const VALID_ROLES: AdminRole[] = ["SUPERADMIN", "ADMIN", "EDITOR"];

/** token.role이 유효한 AdminRole인지 확인 */
function isValidRole(role: unknown): role is AdminRole {
  return VALID_ROLES.includes(role as AdminRole);
}

// ──────────────────────────────────────────
// CSP nonce 헬퍼 — ADR-0016
// ──────────────────────────────────────────

/**
 * 요청별 nonce를 포함한 CSP 문자열을 생성한다.
 * script-src는 nonce로 강화, style-src는 shadcn/Tailwind 인라인 스타일 호환을 위해 unsafe-inline 유지 (ADR-0016 §한계)
 */
function buildCspWithNonce(nonce: string): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join("; ");
}

// ──────────────────────────────────────────
// rate limit 상수 (SECURITY_NOTES §3.2)
// ──────────────────────────────────────────
/** 로그인 시도: 10회 / 15분 */
const LOGIN_LIMIT = 10;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;

/** solutions CRUD: 60회 / 1시간 */
const SOLUTIONS_WRITE_LIMIT = 60;
const SOLUTIONS_WINDOW_MS = 60 * 60 * 1000;

/** admins CRUD: 60회 / 1시간 (솔루션 write와 동일 수준) */
const ADMINS_LIMIT = 60;
const ADMINS_WINDOW_MS = 60 * 60 * 1000;

/** categories CRUD: 60회 / 1시간 */
const CATEGORIES_LIMIT = 60;
const CATEGORIES_WINDOW_MS = 60 * 60 * 1000;

/** uploads: 20회 / 1시간 */
const UPLOADS_LIMIT = 20;
const UPLOADS_WINDOW_MS = 60 * 60 * 1000;

// ──────────────────────────────────────────
// 429 응답 생성 헬퍼 (SECURITY_NOTES §3.3)
// ──────────────────────────────────────────
function tooManyRequests(resetMs: number, endpoint: string, ip: string) {
  const retryAfterSec = Math.ceil(resetMs / 1000);
  // rate limit 초과 감사 로그 (SECURITY_NOTES §7.3)
  audit("rate_limit.exceeded", { ip, endpoint });
  return new NextResponse(
    JSON.stringify({ error: "요청이 너무 많습니다. 잠시 후 다시 시도하세요." }),
    {
      status: 429,
      headers: {
        "Content-Type": "application/json",
        "Retry-After": String(retryAfterSec),
      },
    }
  );
}

// ──────────────────────────────────────────
// 401 응답 생성 헬퍼 (SECURITY_NOTES §7.1)
// ──────────────────────────────────────────
function unauthorized() {
  return new NextResponse(
    JSON.stringify({
      error: { code: "unauthorized", message: "인증이 필요합니다." },
    }),
    {
      status: 401,
      headers: { "Content-Type": "application/json" },
    }
  );
}

// ──────────────────────────────────────────
// 실제 IP 추출
// ──────────────────────────────────────────
function getIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "unknown"
  );
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const ip = getIp(req);

  // ────────────────────────────────────────
  // nonce 생성 — ADR-0016
  // 프로덕션에서만 CSP 헤더를 응답에 부착 (dev는 HMR과 충돌, ADR-0011 §환경 분기)
  // ────────────────────────────────────────
  const isProd = process.env.NODE_ENV === "production";
  // 32자 hex nonce (UUID v4의 하이픈 제거)
  const nonce = crypto.randomUUID().replace(/-/g, "");

  // 요청 헤더에 nonce를 전달 — 서버 컴포넌트(layout.tsx)가 headers()로 읽음
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-nonce", nonce);

  /**
   * nonce + CSP를 실은 NextResponse를 생성하는 헬퍼.
   * 인자로 받은 base 응답에 CSP 헤더를 주입한다.
   */
  function withCsp(res: NextResponse): NextResponse {
    if (isProd) {
      res.headers.set(
        "Content-Security-Policy-Report-Only",
        buildCspWithNonce(nonce)
      );
    }
    return res;
  }

  // ────────────────────────────────────────
  // 1. /admin/login — rate limit 없이 통과 (로그인 폼 GET/POST 자유 접근)
  //    로그인 시도의 rate limit은 /api/auth/callback/credentials 경로에서 적용
  // ────────────────────────────────────────
  if (pathname === "/admin/login") {
    return withCsp(NextResponse.next({ request: { headers: requestHeaders } }));
  }

  // ────────────────────────────────────────
  // 2. /api/auth/callback/credentials (POST) — IP 기반 rate limit "사전 확인만"
  //    한도 도달 시에만 429 차단. 카운터 증가는 authorize() 실패 분기에서만 발생.
  //    → 정상 사용자의 성공 로그인이 카운터를 소모하지 않음 (실패만 카운트, 업계 표준).
  // ────────────────────────────────────────
  if (pathname === "/api/auth/callback/credentials" && req.method === "POST") {
    const key = `login:${ip}`;
    const result = await peekRateLimit(key, LOGIN_LIMIT, LOGIN_WINDOW_MS);
    if (!result.ok) {
      return tooManyRequests(result.resetMs, pathname, ip);
    }
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  // ────────────────────────────────────────
  // 3. /api/solutions/* GET — 공개 읽기, 통과
  // ────────────────────────────────────────
  if (pathname.startsWith("/api/solutions") && req.method === "GET") {
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  // ────────────────────────────────────────
  // 4. /api/solutions/* POST/PATCH/DELETE — JWT 검증 + IP rate limit
  // ────────────────────────────────────────
  if (
    pathname.startsWith("/api/solutions") &&
    ["POST", "PATCH", "DELETE"].includes(req.method)
  ) {
    const token = await getToken({
      req,
      secret: process.env.NEXTAUTH_SECRET,
    });
    if (!token || !isValidRole(token.role)) {
      return unauthorized();
    }

    const key = `solutions-write:${ip}`;
    const result = await checkRateLimit(key, SOLUTIONS_WRITE_LIMIT, SOLUTIONS_WINDOW_MS);
    if (!result.ok) {
      return tooManyRequests(result.resetMs, pathname, ip);
    }

    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  // ────────────────────────────────────────
  // 5. /api/admins/* — JWT 검증 + role 확인 + rate limit
  //    GET도 인증 필요 — 관리자 목록은 비공개 (F4 정책)
  //    세부 권한 분기(SUPERADMIN 전용 등)는 Route Handler에서 처리
  // ────────────────────────────────────────
  if (pathname.startsWith("/api/admins")) {
    const token = await getToken({
      req,
      secret: process.env.NEXTAUTH_SECRET,
    });
    if (!token || !isValidRole(token.role)) {
      return unauthorized();
    }

    const key = `admins:${ip}`;
    const result = await checkRateLimit(key, ADMINS_LIMIT, ADMINS_WINDOW_MS);
    if (!result.ok) {
      return tooManyRequests(result.resetMs, pathname, ip);
    }

    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  // ────────────────────────────────────────
  // 5-b. /api/categories GET — 공개 읽기, 통과
  // ────────────────────────────────────────
  if (pathname.startsWith("/api/categories") && req.method === "GET") {
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  // ────────────────────────────────────────
  // 5-c. /api/categories POST/PATCH/DELETE — JWT + SUPERADMIN/ADMIN 검증 + rate limit
  // ────────────────────────────────────────
  if (
    pathname.startsWith("/api/categories") &&
    ["POST", "PATCH", "DELETE"].includes(req.method)
  ) {
    const token = await getToken({
      req,
      secret: process.env.NEXTAUTH_SECRET,
    });
    if (!token || !isValidRole(token.role)) {
      return unauthorized();
    }

    const key = `categories:${ip}`;
    const result = await checkRateLimit(key, CATEGORIES_LIMIT, CATEGORIES_WINDOW_MS);
    if (!result.ok) {
      return tooManyRequests(result.resetMs, pathname, ip);
    }

    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  // ────────────────────────────────────────
  // 6. /api/uploads/* — JWT 검증 + rate limit
  // ────────────────────────────────────────
  if (pathname.startsWith("/api/uploads")) {
    const token = await getToken({
      req,
      secret: process.env.NEXTAUTH_SECRET,
    });
    if (!token || !isValidRole(token.role)) {
      return unauthorized();
    }

    const key = `uploads:${ip}`;
    const result = await checkRateLimit(key, UPLOADS_LIMIT, UPLOADS_WINDOW_MS);
    if (!result.ok) {
      return tooManyRequests(result.resetMs, pathname, ip);
    }

    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  // ────────────────────────────────────────
  // 7. /admin/* (login 제외, 위에서 처리됨) — JWT 검증 + role 확인
  //    실패 시 /admin/login?callbackUrl=<원래 경로> 리다이렉트 (302)
  //    (SECURITY_NOTES §2.2 — 403 대신 리다이렉트로 정보 노출 최소화)
  // ────────────────────────────────────────
  if (pathname.startsWith("/admin")) {
    // NextAuth v5의 cookie 이름은 "__Secure-authjs.session-token"(prod) / "authjs.session-token"(dev).
    // getToken default가 v4 이름(next-auth.session-token)을 우선 시도하므로 명시 필요.
    // salt는 v5에서 cookie name과 동일 값을 기본 사용 → 함께 명시해 decrypt 일치 보장.
    const isProd = process.env.NODE_ENV === "production";
    const cookieName = isProd
      ? "__Secure-authjs.session-token"
      : "authjs.session-token";
    const token = await getToken({
      req,
      secret: process.env.NEXTAUTH_SECRET,
      cookieName,
      salt: cookieName,
      secureCookie: isProd,
    });
    if (!token || !isValidRole(token.role)) {
      // basePath 인식: NextResponse.redirect는 자동 prefix 안 됨 → 수동 추가
      const loginUrl = new URL(withBase("/admin/login"), req.url);
      loginUrl.searchParams.set("callbackUrl", req.nextUrl.pathname);
      return NextResponse.redirect(loginUrl, 302);
    }
    return withCsp(NextResponse.next({ request: { headers: requestHeaders } }));
  }

  return withCsp(NextResponse.next({ request: { headers: requestHeaders } }));
}

// ──────────────────────────────────────────
// matcher: 미들웨어가 실행될 경로 패턴 (SECURITY_NOTES §2.3)
// /api/auth/callback/credentials 는 로그인 rate limit 적용용
// ──────────────────────────────────────────
export const config = {
  matcher: [
    "/admin/:path*",
    "/api/solutions/:path*",
    "/api/uploads/:path*",
    "/api/admins/:path*",
    "/api/categories/:path*",
    "/api/auth/callback/credentials",
  ],
};
