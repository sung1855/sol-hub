// src/app/api/boards/[id]/route.ts
// GET    /api/boards/[id] — 단일 글 조회 (스태프)
// PATCH  /api/boards/[id] — 글 수정 (작성자 또는 관리자). NOTICE 변경은 관리자만.
// DELETE /api/boards/[id] — 글 삭제 (작성자 또는 관리자) + 첨부 파일 정리
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { hasRole, canCreateNotice, canEditBoardPost } from "@/lib/authGuard";
import { boardUpdateSchema } from "@/lib/validators/board";
import { deleteUploadFile } from "@/lib/uploadCleanup";
import { audit, logger } from "@/lib/logger";

type RouteContext = { params: Promise<{ id: string }> };

// GET — 스태프 전용. 단일 글 + 작성자 + 첨부 목록.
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
      include: {
        createdBy: { select: { id: true, name: true, email: true, position: true, department: true } },
        attachments: { orderBy: { sortOrder: "asc" } },
      },
    });
    if (!post) {
      return NextResponse.json(
        { error: { code: "not_found", message: "글을 찾을 수 없습니다." } },
        { status: 404 }
      );
    }
    return NextResponse.json(post, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    logger.error({ err, op: "board.get" }, "게시판 글 조회 실패");
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}

// PATCH — 작성자 본인 또는 관리자. NOTICE로 변경 시 관리자만.
export async function PATCH(req: NextRequest, { params }: RouteContext) {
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

  const parsed = boardUpdateSchema.safeParse(body);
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

  const existing = await prisma.boardPost.findUnique({
    where: { id },
    select: { id: true, createdById: true },
  });
  if (!existing) {
    return NextResponse.json(
      { error: { code: "not_found", message: "글을 찾을 수 없습니다." } },
      { status: 404 }
    );
  }
  if (!canEditBoardPost(session, existing.createdById)) {
    return NextResponse.json(
      { error: { code: "forbidden", message: "이 글을 편집할 권한이 없습니다." } },
      { status: 403 }
    );
  }
  // 공지사항으로 변경하려면 관리자 권한 필요
  if (parsed.data.type === "NOTICE" && !canCreateNotice(session)) {
    return NextResponse.json(
      { error: { code: "forbidden", message: "공지사항은 관리자만 지정할 수 있습니다." } },
      { status: 403 }
    );
  }

  try {
    const updated = await prisma.boardPost.update({
      where: { id },
      data: parsed.data,
      select: { id: true, type: true, title: true, content: true, updatedAt: true },
    });
    audit("board.update", {
      adminId: session.user.id,
      boardId: id,
      fields: Object.keys(parsed.data),
    });
    return NextResponse.json({ data: updated }, { status: 200 });
  } catch (err) {
    logger.error({ err, op: "board.update" }, "게시판 글 수정 실패");
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}

// DELETE — 작성자 본인 또는 관리자. cascade로 댓글/첨부 행 삭제, 첨부 파일은 명시 정리.
export async function DELETE(_req: NextRequest, { params }: RouteContext) {
  const session = await auth();
  if (!hasRole(session, "SUPERADMIN", "ADMIN", "EDITOR")) {
    return NextResponse.json(
      { error: { code: "unauthorized", message: "인증이 필요합니다." } },
      { status: 401 }
    );
  }

  const { id } = await params;

  const existing = await prisma.boardPost.findUnique({
    where: { id },
    select: { id: true, createdById: true },
  });
  if (!existing) {
    return NextResponse.json(
      { error: { code: "not_found", message: "글을 찾을 수 없습니다." } },
      { status: 404 }
    );
  }
  if (!canEditBoardPost(session, existing.createdById)) {
    return NextResponse.json(
      { error: { code: "forbidden", message: "이 글을 삭제할 권한이 없습니다." } },
      { status: 403 }
    );
  }

  // 삭제 전 첨부 url 목록 확보 — cascade 삭제 전에 미리 확보해야 파일 정리 가능
  const attachmentUrls = (
    await prisma.boardAttachment.findMany({
      where: { boardPostId: existing.id },
      select: { url: true },
    })
  ).map((a) => a.url);

  try {
    await prisma.boardPost.delete({ where: { id } });
    audit("board.delete", { adminId: session.user.id, boardId: id });
    // DB 삭제(cascade) 성공 후 storage 파일 정리 (실패해도 응답 영향 없음)
    await Promise.all(attachmentUrls.map((url) => deleteUploadFile(url)));
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    logger.error({ err, op: "board.delete" }, "게시판 글 삭제 실패");
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}
