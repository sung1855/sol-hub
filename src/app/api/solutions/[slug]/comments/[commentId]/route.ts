// src/app/api/solutions/[slug]/comments/[commentId]/route.ts
// DELETE /api/solutions/[slug]/comments/[commentId] — 댓글 삭제
//   SUPERADMIN/ADMIN: 모든 댓글 삭제 가능. EDITOR: 본인 작성 댓글만.
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { hasRole } from "@/lib/authGuard";
import { audit, logger } from "@/lib/logger";

type RouteContext = { params: Promise<{ slug: string; commentId: string }> };

export async function DELETE(_req: NextRequest, { params }: RouteContext) {
  const session = await auth();
  if (!hasRole(session, "SUPERADMIN", "ADMIN", "EDITOR")) {
    return NextResponse.json(
      { error: { code: "unauthorized", message: "인증이 필요합니다." } },
      { status: 401 }
    );
  }

  const { commentId } = await params;

  const comment = await prisma.solutionComment.findUnique({
    where: { id: commentId },
    select: { id: true, adminUserId: true },
  });
  if (!comment) {
    return NextResponse.json(
      { error: { code: "not_found", message: "댓글을 찾을 수 없습니다." } },
      { status: 404 }
    );
  }

  // 권한: ADMIN/SUPERADMIN은 모두 삭제, 그 외(EDITOR)는 본인 작성만
  const isModerator = hasRole(session, "SUPERADMIN", "ADMIN");
  const isAuthor = comment.adminUserId === session.user.id;
  if (!isModerator && !isAuthor) {
    return NextResponse.json(
      { error: { code: "forbidden", message: "이 댓글을 삭제할 권한이 없습니다." } },
      { status: 403 }
    );
  }

  try {
    await prisma.solutionComment.delete({ where: { id: commentId } });
    audit("comment.delete", { adminId: session.user.id, commentId });
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    logger.error({ err, op: "comments.delete" }, "댓글 삭제 실패");
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}
