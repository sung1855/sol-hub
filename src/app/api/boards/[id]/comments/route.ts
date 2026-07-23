// src/app/api/boards/[id]/comments/route.ts
// GET  /api/boards/[id]/comments — 댓글 목록 + 답글 (스태프, 페이지네이션)
// POST /api/boards/[id]/comments — 댓글/답글 작성 (스태프). parentId가 있으면 답글(1단계)
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { hasRole } from "@/lib/authGuard";
import { commentCreateSchema } from "@/lib/validators/comment";
import { audit, logger } from "@/lib/logger";

type RouteContext = { params: Promise<{ id: string }> };

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;

type CommentAuthor = {
  id: string;
  email: string;
  name: string | null;
  position: string | null;
  department: string | null;
};

interface CommentRow {
  id: string;
  content: string;
  createdAt: Date;
  adminUser: CommentAuthor | null;
  replies?: CommentRow[];
}

function serialize(c: CommentRow): {
  id: string;
  content: string;
  createdAt: string;
  author: CommentAuthor | null;
  replies: ReturnType<typeof serialize>[];
} {
  return {
    id: c.id,
    content: c.content,
    createdAt: c.createdAt.toISOString(),
    author: c.adminUser
      ? {
          id: c.adminUser.id,
          email: c.adminUser.email,
          name: c.adminUser.name,
          position: c.adminUser.position,
          department: c.adminUser.department,
        }
      : null,
    replies: (c.replies ?? []).map(serialize),
  };
}

const authorSelect = {
  select: {
    id: true,
    email: true,
    name: true,
    position: true,
    department: true,
  },
} as const;

// GET — 스태프 전용. 최상위 댓글(parentId null) 페이지네이션 + 답글(오래된순) 중첩.
export async function GET(req: NextRequest, { params }: RouteContext) {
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

    const sp = req.nextUrl.searchParams;
    const page = Math.max(1, parseInt(sp.get("page") ?? "1", 10) || 1);
    const rawSize = parseInt(sp.get("pageSize") ?? String(DEFAULT_PAGE_SIZE), 10);
    const pageSize = Math.max(
      1,
      Math.min(MAX_PAGE_SIZE, Number.isFinite(rawSize) ? rawSize : DEFAULT_PAGE_SIZE)
    );

    const where = { boardPostId: post.id, parentId: null };
    const [rows, total] = await prisma.$transaction([
      prisma.boardComment.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          content: true,
          createdAt: true,
          adminUser: authorSelect,
          replies: {
            orderBy: { createdAt: "asc" },
            select: {
              id: true,
              content: true,
              createdAt: true,
              adminUser: authorSelect,
            },
          },
        },
      }),
      prisma.boardComment.count({ where }),
    ]);

    return NextResponse.json(
      {
        items: rows.map(serialize),
        page,
        pageSize,
        total,
        pageCount: Math.max(1, Math.ceil(total / pageSize)),
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    logger.error({ err, op: "boardComment.list" }, "게시판 댓글 목록 조회 실패");
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}

// POST — 스태프 전용. parentId가 있으면 답글.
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

  const parsed = commentCreateSchema.safeParse(body);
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
    select: { id: true },
  });
  if (!post) {
    return NextResponse.json(
      { error: { code: "not_found", message: "글을 찾을 수 없습니다." } },
      { status: 404 }
    );
  }

  // 답글이면 부모 댓글 검증 — 같은 글의 최상위 댓글만 부모가 될 수 있음(1단계)
  const parentId = parsed.data.parentId;
  if (parentId) {
    const parent = await prisma.boardComment.findUnique({
      where: { id: parentId },
      select: { id: true, boardPostId: true, parentId: true },
    });
    if (!parent || parent.boardPostId !== post.id) {
      return NextResponse.json(
        { error: { code: "not_found", message: "부모 댓글을 찾을 수 없습니다." } },
        { status: 404 }
      );
    }
    if (parent.parentId !== null) {
      return NextResponse.json(
        { error: { code: "validation_error", message: "답글에는 다시 답글을 달 수 없습니다." } },
        { status: 400 }
      );
    }
  }

  try {
    const created = await prisma.boardComment.create({
      data: {
        boardPostId: post.id,
        adminUserId: session.user.id,
        content: parsed.data.content,
        parentId: parentId ?? null,
      },
      select: {
        id: true,
        content: true,
        createdAt: true,
        adminUser: authorSelect,
      },
    });

    audit("boardComment.create", {
      adminId: session.user.id,
      boardId: id,
      commentId: created.id,
      parentId: parentId ?? null,
    });
    return NextResponse.json({ data: serialize(created) }, { status: 201 });
  } catch (err) {
    logger.error({ err, op: "boardComment.create" }, "게시판 댓글 생성 실패");
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}
