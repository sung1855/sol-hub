// src/app/api/solutions/[slug]/team/[memberId]/route.ts
// DELETE /api/solutions/[slug]/team/[memberId] — 팀원 제거 (등록자 또는 SUPERADMIN/ADMIN만)
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { hasRole } from "@/lib/authGuard";
import { audit, logger } from "@/lib/logger";

type RouteContext = { params: Promise<{ slug: string; memberId: string }> };

export async function DELETE(_req: NextRequest, { params }: RouteContext) {
  const session = await auth();
  if (!hasRole(session, "SUPERADMIN", "ADMIN", "EDITOR")) {
    return NextResponse.json(
      { error: { code: "unauthorized", message: "인증이 필요합니다." } },
      { status: 401 }
    );
  }

  const { slug, memberId } = await params;

  // 멤버 + 부모 솔루션(등록자) 확인 — slug 일치 검증 포함
  const member = await prisma.solutionTeamMember.findFirst({
    where: { id: memberId, solution: { slug } },
    select: { id: true, solution: { select: { createdById: true } } },
  });
  if (!member) {
    return NextResponse.json(
      { error: { code: "not_found", message: "팀원을 찾을 수 없습니다." } },
      { status: 404 }
    );
  }

  // 팀 구성 변경은 등록자 본인 또는 SUPERADMIN/ADMIN만 (팀원은 불가)
  const actorId = session.user.id;
  const canManage =
    hasRole(session, "SUPERADMIN", "ADMIN") ||
    member.solution.createdById === actorId;
  if (!canManage) {
    return NextResponse.json(
      { error: { code: "forbidden", message: "팀원을 제거할 권한이 없습니다." } },
      { status: 403 }
    );
  }

  try {
    await prisma.solutionTeamMember.delete({ where: { id: memberId } });
    audit("solution.team.remove", {
      actorId: session.user.id,
      slug,
      memberId,
    });
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    logger.error({ err, op: "team.remove" }, "팀원 제거 실패");
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}
