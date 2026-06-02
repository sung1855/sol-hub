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

/**
 * 소유자 기반 편집 권한 검사
 * - SUPERADMIN / ADMIN: 항상 허용
 * - EDITOR: ownerId가 null이 아니고 session.user.id와 일치할 때만 허용
 * - 비인증 세션: 항상 거부
 */
export function canEditSolution(
  session: Session | null | undefined,
  ownerId: string | null | undefined
): boolean {
  if (!session?.user) return false;
  const role = session.user.role as AdminRole;
  if (role === "SUPERADMIN" || role === "ADMIN") return true;
  if (role === "EDITOR") {
    // createdById가 null이면 legacy 행 — EDITOR는 편집 불가
    return ownerId != null && ownerId === session.user.id;
  }
  return false;
}
