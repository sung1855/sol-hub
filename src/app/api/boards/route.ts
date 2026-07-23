// src/app/api/boards/route.ts
// GET  /api/boards — 게시판 글 목록 (스태프 전용, 검색·유형 필터·페이지네이션)
// POST /api/boards — 게시판 글 작성 (스태프). NOTICE는 SUPERADMIN/ADMIN만.
import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { hasRole, canCreateNotice } from "@/lib/authGuard";
import { boardCreateSchema, boardListQuerySchema } from "@/lib/validators/board";
import { audit, logger } from "@/lib/logger";

const PAGE_SIZE = 20;

// GET — 스태프 전용. 검색(title+content) + 유형 필터. 유형 미지정 시 공지 상단 고정.
export async function GET(req: NextRequest) {
  const session = await auth();
  if (!hasRole(session, "SUPERADMIN", "ADMIN", "EDITOR")) {
    return NextResponse.json(
      { error: { code: "unauthorized", message: "인증이 필요합니다." } },
      { status: 401 }
    );
  }

  const { searchParams } = new URL(req.url);
  const parsed = boardListQuerySchema.safeParse({
    q: searchParams.get("q") ?? undefined,
    type: searchParams.get("type") ?? undefined,
    page: searchParams.get("page") ?? undefined,
  });
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "validation_error",
          message: "쿼리 파라미터가 올바르지 않습니다.",
          fields: parsed.error.flatten().fieldErrors,
        },
      },
      { status: 400 }
    );
  }

  const { q, type, page } = parsed.data;
  const where: Prisma.BoardPostWhereInput = {
    ...(type ? { type } : {}),
    ...(q
      ? {
          OR: [
            { title: { contains: q, mode: "insensitive" } },
            { content: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  // 유형 미지정 시 공지(NOTICE) 상단 고정 후 최신순. 유형 필터 시 최신순만.
  const orderBy: Prisma.BoardPostOrderByWithRelationInput[] = type
    ? [{ createdAt: "desc" }]
    : [{ type: "asc" }, { createdAt: "desc" }];

  try {
    const [items, total] = await prisma.$transaction([
      prisma.boardPost.findMany({
        where,
        orderBy,
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        select: {
          id: true,
          type: true,
          title: true,
          createdAt: true,
          createdBy: { select: { id: true, name: true, email: true } },
          _count: { select: { comments: true, attachments: true } },
        },
      }),
      prisma.boardPost.count({ where }),
    ]);

    return NextResponse.json(
      {
        items,
        page,
        pageSize: PAGE_SIZE,
        total,
        pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    logger.error({ err, op: "board.list" }, "게시판 목록 조회 실패");
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}

// POST — 스태프 전용. NOTICE는 SUPERADMIN/ADMIN만.
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!hasRole(session, "SUPERADMIN", "ADMIN", "EDITOR")) {
    return NextResponse.json(
      { error: { code: "unauthorized", message: "인증이 필요합니다." } },
      { status: 401 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: { code: "invalid_json", message: "잘못된 요청 형식입니다." } },
      { status: 400 }
    );
  }

  const parsed = boardCreateSchema.safeParse(body);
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

  // 공지사항 작성 권한 검사 — EDITOR는 일반 게시글만
  if (parsed.data.type === "NOTICE" && !canCreateNotice(session)) {
    return NextResponse.json(
      { error: { code: "forbidden", message: "공지사항은 관리자만 작성할 수 있습니다." } },
      { status: 403 }
    );
  }

  try {
    const created = await prisma.boardPost.create({
      data: {
        type: parsed.data.type,
        title: parsed.data.title,
        content: parsed.data.content,
        createdById: session.user.id,
      },
      select: { id: true, type: true, title: true, createdAt: true },
    });

    audit("board.create", {
      adminId: session.user.id,
      boardId: created.id,
      type: created.type,
    });
    return NextResponse.json({ data: created }, { status: 201 });
  } catch (err) {
    logger.error({ err, op: "board.create" }, "게시판 글 생성 실패");
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}
