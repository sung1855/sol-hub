// src/lib/auth.ts
// NextAuth v5 (Auth.js) 설정 — Credentials Provider + JWT 세션
// SECURITY_NOTES §1 인증/세션 정책 준수
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { checkRateLimit, peekRateLimit } from "@/lib/rateLimit";
import { audit, logger } from "@/lib/logger";
import { getAlertChannel } from "@/lib/alerts";
import type { AdminRole } from "@/../next-auth";

// 로그인 실패 알림용 짧은 윈도우 — 60초 5회 초과 시 알림 (프록시 rate limit과 별도)
const ALERT_FAILURE_LIMIT = 5;
const ALERT_FAILURE_WINDOW_MS = 60 * 1000; // 60초

// NextAuth basePath — Next.js basePath가 path를 strip한 뒤 핸들러에 전달하므로
// NextAuth는 strip 후 path 기준(/api/auth)으로 매칭해야 한다. (v5 beta.31 실측)
// pages.error 명시 → NextAuth 내부 error redirect가 우리 로그인 페이지로 가서
// Next.js가 basePath(/sol-hub)를 자동 prefix → 404 회피.
const isProd = process.env.NODE_ENV === "production";

export const { handlers, auth, signIn, signOut } = NextAuth({
  basePath: "/api/auth",
  trustHost: true, // production에서 X-Forwarded-Host 신뢰 (v5 권장)
  // JWT 세션 전략 — DB 세션 테이블 불필요 (SECURITY_NOTES §1.1)
  session: { strategy: "jwt", maxAge: 60 * 60 * 12 }, // 12시간
  secret: process.env.NEXTAUTH_SECRET,
  // pages 경로는 NextAuth가 NEXTAUTH_URL.origin + path 로 절대 URL을 만든다.
  // origin에는 NEXTAUTH_URL의 path(basePath)가 빠지므로 여기서 수동 prefix.
  pages: {
    signIn: `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/admin/login`,
    error: `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/admin/login`,
  },
  // cookie 옵션 명시 — v5 beta.31에서 auth()가 자동으로 v5 이름을 못 잡는
  // 케이스 회피 + middleware의 getToken과 일관성 유지.
  cookies: {
    sessionToken: {
      name: isProd ? "__Secure-authjs.session-token" : "authjs.session-token",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: isProd,
      },
    },
    callbackUrl: {
      name: isProd ? "__Secure-authjs.callback-url" : "authjs.callback-url",
      options: { sameSite: "lax", path: "/", secure: isProd },
    },
    csrfToken: {
      name: isProd ? "__Host-authjs.csrf-token" : "authjs.csrf-token",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: isProd,
      },
    },
  },
  providers: [
    Credentials({
      credentials: {
        email: { label: "이메일", type: "email" },
        password: { label: "비밀번호", type: "password" },
      },
      async authorize(creds, request) {
        const email = String(creds?.email ?? "").trim().toLowerCase();
        // 유니코드 NFKC 정규화 — NFC + 전각/반각 호환 분해 (한국 IME 호환).
        const password = String(creds?.password ?? "").normalize("NFKC");

        // 빈 값 조기 종료 — 카운터 영향 없음.
        if (!email || !password) return null;

        const emailMasked = email.replace(/(.{2}).+(@.+)/, "$1***$2");
        const ip =
          request?.headers?.get("x-forwarded-for")?.split(",")[0]?.trim() ??
          request?.headers?.get("x-real-ip") ??
          "unknown";

        // rate limit "사전 확인만" — 한도 초과 시 비밀번호 검증조차 진행 안 함.
        // 카운터 증가는 실패 분기에서만. 정상 사용자가 자주 로그인해도 차단 안 됨.
        const peekIp = await peekRateLimit(`login:${ip}`, 10, 15 * 60 * 1000);
        const peekEmail = await peekRateLimit(`login-email:${email}`, 5, 15 * 60 * 1000);
        if (!peekIp.ok || !peekEmail.ok) {
          audit("auth.login.rate_limited", {
            emailMasked,
            reason: !peekIp.ok ? "ip_bucket" : "email_bucket",
          });
          return null;
        }

        // Prisma 파라미터 쿼리 — SQL 인젝션 방지 (SECURITY_NOTES §9)
        const user = await prisma.adminUser.findUnique({ where: { email } });
        const passwordOk =
          user && (await bcrypt.compare(password, user.passwordHash));

        if (!passwordOk) {
          // ↓↓↓ 실패 경로에서만 카운터 증가 (IP / email 양쪽) ↓↓↓
          await checkRateLimit(`login:${ip}`, 10, 15 * 60 * 1000);
          await checkRateLimit(`login-email:${email}`, 5, 15 * 60 * 1000);

          audit("auth.login.failure", { emailMasked, reason: "invalid_password" });

          // 60초 5회 임계 초과 시 알림 — 브루트포스 조기 감지 (M2-8)
          const alertRateLimit = await checkRateLimit(
            `login-alert:${email}`,
            ALERT_FAILURE_LIMIT,
            ALERT_FAILURE_WINDOW_MS
          );
          if (!alertRateLimit.ok) {
            try {
              await getAlertChannel().send({
                title: "관리자 로그인 실패 임계 초과",
                body: `email=${emailMasked} — ${ALERT_FAILURE_LIMIT}회/${ALERT_FAILURE_WINDOW_MS / 1000}s 초과`,
                level: "warn",
              });
            } catch (alertErr) {
              logger.error({ err: alertErr, op: "auth.alert" }, "로그인 실패 알림 전송 오류");
            }
          }
          return null;
        }

        // 성공 — 카운터 증가 없음. 정상 사용자는 무제한 로그인 가능.
        audit("auth.login.success", { email });
        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role as AdminRole,
          // 초기 비밀번호 변경 강제 플래그 — DB 기준(비번 값과 무관, 변경 시 해제)
          mustChangePassword: user.mustChangePassword,
        };
      },
    }),
  ],
  callbacks: {
    // JWT 콜백 — role 클레임 주입 (SECURITY_NOTES §2.4)
    async jwt({ token, user }) {
      if (user) {
        // AdminRole enum 값(SUPERADMIN/ADMIN/EDITOR)을 토큰에 저장
        token.role = (user as { role: AdminRole }).role;
        token.email = user.email;
        // 이름(표시용) — 없으면 null
        token.name = (user as { name?: string | null }).name ?? null;
        // 초기 비밀번호 사용 여부 — 변경 강제 판단용
        token.mustChangePassword =
          (user as { mustChangePassword?: boolean }).mustChangePassword ?? false;
        token.sub = user.id;
      }
      return token;
    },
    // session 콜백 — session.user.role 반영 (SECURITY_NOTES §2.4)
    async session({ session, token }) {
      if (session.user) {
        session.user.role = token.role as AdminRole;
        session.user.email = token.email as string;
        // 이름(표시용) 반영 — 없으면 null
        session.user.name = (token.name as string | null | undefined) ?? null;
        // 초기 비밀번호 변경 강제 플래그
        session.user.mustChangePassword =
          (token.mustChangePassword as boolean | undefined) ?? false;
        if (token.sub) {
          session.user.id = token.sub;
        }
      }
      return session;
    },
  },
});
