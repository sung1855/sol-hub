// src/app/api/solutions/[slug]/assets/route.ts
// GET  /api/solutions/[slug]/assets — asset 목록 (공개)
// POST /api/solutions/[slug]/assets — asset 추가 (관리자: SUPERADMIN/ADMIN/EDITOR)
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { hasRole, canEditSolution } from "@/lib/authGuard";
import { solutionAssetCreateSchema } from "@/lib/validators/solutionAsset";
import { logger } from "@/lib/logger";

// Next.js 16에서 동적 라우트 params는 Promise로 전달됨
type RouteContext = { params: Promise<{ slug: string }> };

// GET /api/solutions/[slug]/assets — 공개
// published 솔루션의 asset 목록 반환 (sortOrder asc)
// 비공개 솔루션이면 401 반환
export async function GET(
  _req: NextRequest,
  { params }: RouteContext
) {
  try {
    const { slug } = await params;

    // 솔루션 존재 여부 + published 상태 확인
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

    // 비공개 솔루션 — 목록 비노출 (401)
    if (!solution.published) {
      return NextResponse.json(
        { error: { code: "unauthorized", message: "인증이 필요합니다." } },
        { status: 401 }
      );
    }

    const assets = await prisma.solutionAsset.findMany({
      where: { solutionId: solution.id },
      orderBy: { sortOrder: "asc" },
    });

    return NextResponse.json({ data: assets }, { status: 200 });
  } catch (err) {
    logger.error({ err, op: "solutionAssets.list" }, "asset 목록 조회 실패");
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}

// POST /api/solutions/[slug]/assets — 관리자 전용 (SUPERADMIN/ADMIN/EDITOR)
export async function POST(
  req: NextRequest,
  { params }: RouteContext
) {
  // 세션 검증 — write 권한 확인
  const session = await auth();
  if (!hasRole(session, "SUPERADMIN", "ADMIN", "EDITOR")) {
    return NextResponse.json(
      { error: { code: "unauthorized", message: "인증이 필요합니다." } },
      { status: 401 }
    );
  }

  const { slug } = await params;

  // JSON 파싱
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: { code: "invalid_json", message: "잘못된 요청 형식입니다." } },
      { status: 400 }
    );
  }

  // 입력 검증 — Zod
  const parsed = solutionAssetCreateSchema.safeParse(body);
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

  // 솔루션 존재 확인 — createdById + 팀원(편집 권한) 포함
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

  // EDITOR 편집 검사 — 등록자 본인 또는 담당 팀원만 asset 추가 가능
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
    const asset = await prisma.solutionAsset.create({
      data: {
        solutionId: solution.id,
        url: parsed.data.url,
        caption: parsed.data.caption ?? null,
        sortOrder: parsed.data.sortOrder ?? 0,
      },
    });

    return NextResponse.json({ data: asset }, { status: 201 });
  } catch (err) {
    logger.error({ err, op: "solutionAssets.create" }, "asset 생성 실패");
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}
