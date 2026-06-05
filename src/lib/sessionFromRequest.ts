// src/lib/sessionFromRequest.ts
// API route handler용 session 추출 헬퍼.
// next-auth v5 beta.31에서 server-side auth() 함수가 NextAuth config의
// cookies 옵션을 decode 시 자동 반영하지 못하는 케이스가 있어, middleware와 동일하게
// getToken으로 직접 추출한다. cookieName/salt/secureCookie 명시.
import { getToken } from "next-auth/jwt";
import type { NextRequest } from "next/server";
import type { Session } from "next-auth";
import type { AdminRole } from "@/../next-auth";

const isProd = process.env.NODE_ENV === "production";
const COOKIE_NAME = isProd
  ? "__Secure-authjs.session-token"
  : "authjs.session-token";

/** NextRequest에서 JWT 토큰을 직접 verify해 NextAuth Session 호환 형태로 반환. 실패 시 null. */
export async function getSessionFromRequest(
  req: NextRequest,
): Promise<Session | null> {
  const token = await getToken({
    req,
    secret: process.env.NEXTAUTH_SECRET,
    cookieName: COOKIE_NAME,
    salt: COOKIE_NAME,
    secureCookie: isProd,
  });
  // [임시 디버그] 401 원인 추적용 — 무조건 출력 (정상 확인 후 제거)
  {
    const cookieNames = req.cookies.getAll().map((c) => c.name);
    const hasSession = cookieNames.includes(COOKIE_NAME);
    const secretLen = (process.env.NEXTAUTH_SECRET ?? "").length;
    // eslint-disable-next-line no-console
    console.log(
      `[debug getSession] hasToken=${!!token} sub=${token?.sub ?? "-"} role=${token?.role ?? "-"} ` +
        `cookieName=${COOKIE_NAME} cookieFound=${hasSession} secretLen=${secretLen} ` +
        `NODE_ENV=${process.env.NODE_ENV ?? "-"} allCookies=${cookieNames.join(",")}`,
    );
  }
  if (!token || !token.sub || !token.role) return null;
  const expiresMs = typeof token.exp === "number" ? token.exp * 1000 : Date.now();
  return {
    user: {
      id: token.sub,
      email: (token.email as string | undefined) ?? "",
      role: token.role as AdminRole,
    },
    expires: new Date(expiresMs).toISOString(),
  } as Session;
}
