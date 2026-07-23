// src/app/api/solutions/[slug]/attachments/route.ts
// GET  /api/solutions/[slug]/attachments — 첨부파일 목록 (공개, published)
// POST /api/solutions/[slug]/attachments — 첨부파일 DB 등록 (관리자)
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { hasRole, canEditSolution } from "@/lib/authGuard";
import { solutionAttachmentCreateSchema } from "@/lib/validators/solutionAttachment";
import { logger } from "@/lib/logger";

type RouteContext = { params: Promise<{ slug: string }> };

// GET — 공개. published 솔루션의 첨부 목록(sortOrder asc)
export async function GET(_req: NextRequest, { params }: RouteContext) {
  try {
    const { slug } = await params;
    const solution = await prisma.solution.findUnique({
      where: { slug },
      select: { id: true, published: true },
    });
    if (!solution) {
      return NextResponse.json(
        { error: { code: "not_found", message: "프로젝트를 찾을 수 없습니다." } },
        { status: 404 }
      );
    }
    if (!solution.published) {
      return NextResponse.json(
        { error: { code: "unauthorized", message: "인증이 필요합니다." } },
        { status: 401 }
      );
    }

    const attachments = await prisma.solutionAttachment.findMany({
      where: { solutionId: solution.id },
      orderBy: { sortOrder: "asc" },
    });
    return NextResponse.json({ data: attachments }, { status: 200 });
  } catch (err) {
    logger.error({ err, op: "attachments.list" }, "첨부 목록 조회 실패");
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}

// POST — 관리자 전용
export async function POST(req: NextRequest, { params }: RouteContext) {
  const session = await auth();
  if (!hasRole(session, "SUPERADMIN", "ADMIN", "EDITOR")) {
    return NextResponse.json(
      { error: { code: "unauthorized", message: "인증이 필요합니다." } },
      { status: 401 }
    );
  }

  const { slug } = await params;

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

  const solution = await prisma.solution.findUnique({
    where: { slug },
    select: {
      id: true,
      createdById: true,
      team: { select: { adminUserId: true } },
    },
  });
  if (!solution) {
    return NextResponse.json(
      { error: { code: "not_found", message: "프로젝트를 찾을 수 없습니다." } },
      { status: 404 }
    );
  }
  if (
    !canEditSolution(
      session,
      solution.createdById,
      solution.team?.map((t) => t.adminUserId)
    )
  ) {
    return NextResponse.json(
      { error: { code: "forbidden", message: "이 프로젝트를 편집할 권한이 없습니다." } },
      { status: 403 }
    );
  }

  try {
    const created = await prisma.solutionAttachment.create({
      data: {
        solutionId: solution.id,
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
    logger.error({ err, op: "attachments.create" }, "첨부 생성 실패");
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}
