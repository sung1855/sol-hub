// src/lib/auth.ts
// NextAuth v5 (Auth.js) 설정 — Credentials Provider + JWT 세션
// SECURITY_NOTES §1 인증/세션 정책 준수
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { checkRateLimit } from "@/lib/rateLimit";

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
        const password = String(creds?.password ?? "");

        // 빈 값 조기 종료
        if (!email || !password) return null;

        // 이메일 단위 rate limit — IP 우회 시 계정별 2차 방어 (SECURITY_NOTES §3.2)
        // IP 한도(10/15min)보다 낮은 5회/15min 설정
        const emailRateLimit = checkRateLimit(`login-email:${email}`, 5, 15 * 60 * 1000);
        if (!emailRateLimit.ok) {
          // 정보 누출 방지 — 인증 실패와 동일하게 null 반환
          console.log(
            `[audit] ${new Date().toISOString()} login.rate_limited email=${email.replace(/(.{2}).+(@.+)/, "$1***$2")} reason=email_bucket`
          );
          return null;
        }

        // Prisma 파라미터 쿼리 — SQL 인젝션 방지 (SECURITY_NOTES §9)
        const user = await prisma.adminUser.findUnique({ where: { email } });
        if (!user) return null;

        // bcrypt 검증 — 비밀번호/해시 절대 로깅 금지 (SECURITY_NOTES §7.2)
        const ok = await bcrypt.compare(password, user.passwordHash);
        if (!ok) {
          // 로그인 실패 감사 로그 (SECURITY_NOTES §7.3) — 민감 정보 제외
          console.log(
            `[audit] ${new Date().toISOString()} login failed email=${email.replace(/(.{2}).+(@.+)/, "$1***$2")}`
          );
          return null;
        }

        // 로그인 성공 감사 로그 (SECURITY_NOTES §7.3) — 비밀번호/해시 절대 기록 금지
        console.log(`[audit] ${new Date().toISOString()} login success email=${email}`);

        return { id: user.id, email: user.email, role: "admin" as const };
      },
    }),
  ],
  callbacks: {
    // JWT 콜백 — role 클레임 주입 (SECURITY_NOTES §2.4)
    async jwt({ token, user }) {
      if (user) {
        token.role = (user as { role: "admin" }).role;
        token.email = user.email;
        token.sub = user.id;
      }
      return token;
    },
    // session 콜백 — session.user.role 반영 (SECURITY_NOTES §2.4)
    async session({ session, token }) {
      if (session.user) {
        session.user.role = token.role as "admin";
        session.user.email = token.email as string;
        if (token.sub) {
          session.user.id = token.sub;
        }
      }
      return session;
    },
  },
});
