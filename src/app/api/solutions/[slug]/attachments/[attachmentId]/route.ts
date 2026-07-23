// src/app/api/solutions/[slug]/attachments/[attachmentId]/route.ts
// PATCH  — 첨부 정렬(sortOrder) 수정 (관리자)
// DELETE — 첨부 삭제 + storage 파일 정리 (관리자)
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { hasRole, canEditSolution } from "@/lib/authGuard";
import { solutionAttachmentUpdateSchema } from "@/lib/validators/solutionAttachment";
import { deleteUploadFile } from "@/lib/uploadCleanup";
import { logger } from "@/lib/logger";

type RouteContext = { params: Promise<{ slug: string; attachmentId: string }> };

export async function PATCH(req: NextRequest, { params }: RouteContext) {
  const session = await auth();
  if (!hasRole(session, "SUPERADMIN", "ADMIN", "EDITOR")) {
    return NextResponse.json(
      { error: { code: "unauthorized", message: "인증이 필요합니다." } },
      { status: 401 }
    );
  }

  const { slug, attachmentId } = await params;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: { code: "invalid_json", message: "잘못된 요청 형식입니다." } },
      { status: 400 }
    );
  }

  const parsed = solutionAttachmentUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "validation_error",
          message: "입력 값을 확인하세요.",
          fields: parsed.error.flatten().fieldErrors,
        },
      },
      { status: 400 }
    );
  }

  const existing = await prisma.solutionAttachment.findFirst({
    where: { id: attachmentId, solution: { slug } },
    include: {
      solution: {
        select: { createdById: true, team: { select: { adminUserId: true } } },
      },
    },
  });
  if (!existing) {
    return NextResponse.json(
      { error: { code: "not_found", message: "첨부파일을 찾을 수 없습니다." } },
      { status: 404 }
    );
  }
  if (
    !canEditSolution(
      session,
      existing.solution.createdById,
      existing.solution.team?.map((t) => t.adminUserId)
    )
  ) {
    return NextResponse.json(
      { error: { code: "forbidden", message: "이 프로젝트를 편집할 권한이 없습니다." } },
      { status: 403 }
    );
  }

  try {
    const updated = await prisma.solutionAttachment.update({
      where: { id: attachmentId },
      data: parsed.data,
    });
    return NextResponse.json({ data: updated }, { status: 200 });
  } catch (err) {
    logger.error({ err, op: "attachment.update" }, "첨부 수정 실패");
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}

export async function DELETE(_req: NextRequest, { params }: RouteContext) {
  const session = await auth();
  if (!hasRole(session, "SUPERADMIN", "ADMIN", "EDITOR")) {
    return NextResponse.json(
      { error: { code: "unauthorized", message: "인증이 필요합니다." } },
      { status: 401 }
    );
  }

  const { slug, attachmentId } = await params;

  const existing = await prisma.solutionAttachment.findFirst({
    where: { id: attachmentId, solution: { slug } },
    include: {
      solution: {
        select: { createdById: true, team: { select: { adminUserId: true } } },
      },
    },
  });
  if (!existing) {
    return NextResponse.json(
      { error: { code: "not_found", message: "첨부파일을 찾을 수 없습니다." } },
      { status: 404 }
    );
  }
  if (
    !canEditSolution(
      session,
      existing.solution.createdById,
      existing.solution.team?.map((t) => t.adminUserId)
    )
  ) {
    return NextResponse.json(
      { error: { code: "forbidden", message: "이 프로젝트를 삭제할 권한이 없습니다." } },
      { status: 403 }
    );
  }

  const urlToDelete = existing.url;
  try {
    await prisma.solutionAttachment.delete({ where: { id: attachmentId } });
    await deleteUploadFile(urlToDelete);
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    logger.error({ err, op: "attachment.delete" }, "첨부 삭제 실패");
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}
