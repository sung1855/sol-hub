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
 * 소유자/팀원 기반 편집 권한 검사
 * - SUPERADMIN / ADMIN: 항상 허용
 * - EDITOR: 본인이 등록자(ownerId)이거나, 해당 솔루션의 담당 팀원(teamMemberIds 포함)일 때 허용
 * - 비인증 세션: 항상 거부
 * @param teamMemberIds 해당 솔루션 팀원의 adminUserId 목록 (선택 — 미전달 시 소유자만 판정)
 */
export function canEditSolution(
  session: Session | null | undefined,
  ownerId: string | null | undefined,
  teamMemberIds?: string[]
): boolean {
  if (!session?.user) return false;
  const role = session.user.role as AdminRole;
  if (role === "SUPERADMIN" || role === "ADMIN") return true;
  if (role === "EDITOR") {
    const uid = session.user.id;
    // createdById가 null이면 legacy 행 — 등록자 일치 또는 팀원일 때만 편집 가능
    if (ownerId != null && ownerId === uid) return true;
    return teamMemberIds?.includes(uid) ?? false;
  }
  return false;
}

/** 게시판 공지사항(NOTICE) 작성 권한 — SUPERADMIN / ADMIN만 */
export function canCreateNotice(session: Session | null | undefined): boolean {
  return hasRole(session, "SUPERADMIN", "ADMIN");
}

/**
 * 게시판 글 편집/삭제 권한
 * - SUPERADMIN / ADMIN: 항상 허용 (모든 글)
 * - EDITOR: 본인이 작성자(ownerId)일 때만
 * - 비인증 세션: 항상 거부
 */
export function canEditBoardPost(
  session: Session | null | undefined,
  ownerId: string | null | undefined
): boolean {
  if (!session?.user) return false;
  const uid = session.user.id;
  const role = session.user.role as AdminRole;
  if (role === "SUPERADMIN" || role === "ADMIN") return true;
  if (role === "EDITOR") return ownerId != null && ownerId === uid;
  return false;
}
