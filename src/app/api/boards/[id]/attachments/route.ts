// src/app/api/boards/[id]/attachments/route.ts
// GET  /api/boards/[id]/attachments — 첨부 목록 (스태프)
// POST /api/boards/[id]/attachments — 첨부 DB 등록 (작성자 또는 관리자)
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { hasRole, canEditBoardPost } from "@/lib/authGuard";
import { solutionAttachmentCreateSchema } from "@/lib/validators/solutionAttachment";
import { logger } from "@/lib/logger";

type RouteContext = { params: Promise<{ id: string }> };

// GET — 스태프 전용. 첨부 목록(sortOrder asc).
export async function GET(_req: NextRequest, { params }: RouteContext) {
  const session = await auth();
  if (!hasRole(session, "SUPERADMIN", "ADMIN", "EDITOR")) {
    return NextResponse.json(
      { error: { code: "unauthorized", message: "인증이 필요합니다." } },
      { status: 401 }
    );
  }

  try {
    const { id } = await params;
    const post = await prisma.boardPost.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!post) {
      return NextResponse.json(
        { error: { code: "not_found", message: "글을 찾을 수 없습니다." } },
        { status: 404 }
      );
    }

    const attachments = await prisma.boardAttachment.findMany({
      where: { boardPostId: post.id },
      orderBy: { sortOrder: "asc" },
    });
    return NextResponse.json({ data: attachments }, { status: 200 });
  } catch (err) {
    logger.error({ err, op: "boardAttachment.list" }, "게시판 첨부 목록 조회 실패");
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}

// POST — 작성자 본인 또는 관리자.
export async function POST(req: NextRequest, { params }: RouteContext) {
  const session = await auth();
  if (!hasRole(session, "SUPERADMIN", "ADMIN", "EDITOR")) {
    return NextResponse.json(
      { error: { code: "unauthorized", message: "인증이 필요합니다." } },
      { status: 401 }
    );
  }

  const { id } = await params;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: { code: "invalid_json", message: "잘못된 요청 형식입니다." } },
      { status: 400 }
    );
  }

  const parsed = solutionAttachmentCreateSchema.safeParse(body);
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

  const post = await prisma.boardPost.findUnique({
    where: { id },
    select: { id: true, createdById: true },
  });
  if (!post) {
    return NextResponse.json(
      { error: { code: "not_found", message: "글을 찾을 수 없습니다." } },
      { status: 404 }
    );
  }
  if (!canEditBoardPost(session, post.createdById)) {
    return NextResponse.json(
      { error: { code: "forbidden", message: "이 글을 편집할 권한이 없습니다." } },
      { status: 403 }
    );
  }

  try {
    const created = await prisma.boardAttachment.create({
      data: {
        boardPostId: post.id,
        url: parsed.data.url,
        key: parsed.data.key,
        filename: parsed.data.filename,
        mime: parsed.data.mime,
        size: parsed.data.size,
        sortOrder: parsed.data.sortOrder ?? 0,
      },
    });
    return NextResponse.json({ data: created }, { status: 201 });
  } catch (err) {
    logger.error({ err, op: "boardAttachment.create" }, "게시판 첨부 생성 실패");
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}
