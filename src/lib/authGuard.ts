// src/lib/authGuard.ts
// 라우트 핸들러 내부 세션 검증 헬퍼 — 공통 패턴 DRY 처리
import type { Session } from "next-auth";
import type { AdminRole } from "@/../next-auth";

/** 세션이 유효하고 지정 role 중 하나인지 확인 */
export function hasRole(
  session: Session | null | undefined,
  ...roles: AdminRole[]
): session is Session & { user: Session["user"] & { role: AdminRole } } {
  if (!session?.user) return false;
  return roles.includes(session.user.role as AdminRole);
}
