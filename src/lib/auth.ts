// src/lib/auth.ts
// NextAuth v5 (Auth.js) 설정 — Credentials Provider + JWT 세션
// SECURITY_NOTES §1 인증/세션 정책 준수
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { checkRateLimit } from "@/lib/rateLimit";
import { audit, logger } from "@/lib/logger";
import { getAlertChannel } from "@/lib/alerts";
import type { AdminRole } from "@/../next-auth";

// 로그인 실패 알림용 짧은 윈도우 — 60초 5회 초과 시 알림 (프록시 rate limit과 별도)
const ALERT_FAILURE_LIMIT = 5;
const ALERT_FAILURE_WINDOW_MS = 60 * 1000; // 60초

export const { handlers, auth, signIn, signOut } = NextAuth({
  // JWT 세션 전략 — DB 세션 테이블 불필요 (SECURITY_NOTES §1.1)
  session: { strategy: "jwt", maxAge: 60 * 60 * 12 }, // 12시간
  secret: process.env.NEXTAUTH_SECRET,
  pages: { signIn: "/admin/login" },
  providers: [
    Credentials({
      credentials: {
        email: { label: "이메일", type: "email" },
        password: { label: "비밀번호", type: "password" },
      },
      async authorize(creds) {
        const email = String(creds?.email ?? "").trim().toLowerCase();
        // 유니코드 NFC 정규화 — 한글/조합 문자가 NFD로 입력돼도 동일하게 매칭
        // (IME/플랫폼별 입력 차이로 인한 false negative 방지)
        const password = String(creds?.password ?? "").normalize("NFC");

        // 빈 값 조기 종료
        if (!email || !password) return null;

        // 이메일 단위 rate limit — IP 우회 시 계정별 2차 방어 (SECURITY_NOTES §3.2)
        // IP 한도(10/15min)보다 낮은 5회/15min 설정
        const emailRateLimit = await checkRateLimit(`login-email:${email}`, 5, 15 * 60 * 1000);
        if (!emailRateLimit.ok) {
          // 정보 누출 방지 — 인증 실패와 동일하게 null 반환
          const emailMasked = email.replace(/(.{2}).+(@.+)/, "$1***$2");
          audit("auth.login.rate_limited", { emailMasked, reason: "email_bucket" });
          return null;
        }

        // Prisma 파라미터 쿼리 — SQL 인젝션 방지 (SECURITY_NOTES §9)
        const user = await prisma.adminUser.findUnique({ where: { email } });
        if (!user) return null;

        // bcrypt 검증 — 비밀번호/해시 절대 로깅 금지 (SECURITY_NOTES §7.2)
        const ok = await bcrypt.compare(password, user.passwordHash);
        if (!ok) {
          // 로그인 실패 감사 로그 (SECURITY_NOTES §7.3) — 민감 정보 제외
          const emailMasked = email.replace(/(.{2}).+(@.+)/, "$1***$2");
          audit("auth.login.failure", { emailMasked, reason: "invalid_password" });

          // 짧은 윈도우(60초) 내 임계 초과 시 알림 발송 — 브루트포스 조기 감지 (M2-8)
          const alertRateLimit = await checkRateLimit(
            `login-alert:${email}`,
            ALERT_FAILURE_LIMIT,
            ALERT_FAILURE_WINDOW_MS
          );
          if (!alertRateLimit.ok) {
            // 알림 실패가 인증 응답에 영향 안 가도록 try/catch 보호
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

        // 로그인 성공 감사 로그 (SECURITY_NOTES §7.3) — 비밀번호/해시 절대 기록 금지
        audit("auth.login.success", { email });

        // DB의 role(AdminRole enum)을 그대로 전달 — JWT 콜백에서 세션으로 전파
        return { id: user.id, email: user.email, role: user.role as AdminRole };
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
        token.sub = user.id;
      }
      return token;
    },
    // session 콜백 — session.user.role 반영 (SECURITY_NOTES §2.4)
    async session({ session, token }) {
      if (session.user) {
        session.user.role = token.role as AdminRole;
        session.user.email = token.email as string;
        if (token.sub) {
          session.user.id = token.sub;
        }
      }
      return session;
    },
  },
});
