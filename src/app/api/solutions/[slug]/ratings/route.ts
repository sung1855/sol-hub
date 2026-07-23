// src/app/api/solutions/[slug]/ratings/route.ts
// GET    /api/solutions/[slug]/ratings — 평균·개수 + (관리자) 내 평점 (공개)
// POST   /api/solutions/[slug]/ratings — 내 평점 upsert (관리자: 1인 1평점)
// DELETE /api/solutions/[slug]/ratings — 내 평점 삭제 (관리자)
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { hasRole } from "@/lib/authGuard";
import { ratingCreateSchema } from "@/lib/validators/rating";
import { audit, logger } from "@/lib/logger";

type RouteContext = { params: Promise<{ slug: string }> };

// 솔루션 평점 집계 — 평균(소수)과 개수
async function ratingAggregate(solutionId: string) {
  const agg = await prisma.solutionRating.aggregate({
    where: { solutionId },
    _avg: { score: true },
    _count: true,
  });
  return { average: agg._avg.score ?? 0, count: agg._count };
}

// GET — 공개. 평균·개수, 세션이 관리자면 myScore 포함
export async function GET(_req: NextRequest, { params }: RouteContext) {
  try {
    const { slug } = await params;
    const solution = await prisma.solution.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (!solution) {
      return NextResponse.json(
        { error: { code: "not_found", message: "프로젝트를 찾을 수 없습니다." } },
        { status: 404 }
      );
    }

    const { average, count } = await ratingAggregate(solution.id);

    // 세션이 관리자면 내 평점 조회 (비로그인은 null)
    let myScore: number | null = null;
    const session = await auth();
    if (session?.user) {
      const mine = await prisma.solutionRating.findUnique({
        where: {
          solutionId_adminUserId: {
            solutionId: solution.id,
            adminUserId: session.user.id,
          },
        },
        select: { score: true },
      });
      myScore = mine?.score ?? null;
    }

    return NextResponse.json(
      { data: { average, count, myScore } },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    logger.error({ err, op: "ratings.get" }, "평점 조회 실패");
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}

// POST — 관리자 전용. 내 평점 upsert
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

  const parsed = ratingCreateSchema.safeParse(body);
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
    select: { id: true },
  });
  if (!solution) {
    return NextResponse.json(
      { error: { code: "not_found", message: "프로젝트를 찾을 수 없습니다." } },
      { status: 404 }
    );
  }

  try {
    await prisma.solutionRating.upsert({
      where: {
        solutionId_adminUserId: {
          solutionId: solution.id,
          adminUserId: session.user.id,
        },
      },
      update: { score: parsed.data.score },
      create: {
        solutionId: solution.id,
        adminUserId: session.user.id,
        score: parsed.data.score,
      },
    });

    audit("rating.upsert", {
      adminId: session.user.id,
      slug,
      score: parsed.data.score,
    });

    const { average, count } = await ratingAggregate(solution.id);
    return NextResponse.json(
      { data: { average, count, myScore: parsed.data.score } },
      { status: 200 }
    );
  } catch (err) {
    logger.error({ err, op: "ratings.upsert" }, "평점 등록 실패");
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}

// DELETE — 관리자 전용. 내 평점 삭제
export async function DELETE(_req: NextRequest, { params }: RouteContext) {
  const session = await auth();
  if (!hasRole(session, "SUPERADMIN", "ADMIN", "EDITOR")) {
    return NextResponse.json(
      { error: { code: "unauthorized", message: "인증이 필요합니다." } },
      { status: 401 }
    );
  }

  const { slug } = await params;
  const solution = await prisma.solution.findUnique({
    where: { slug },
    select: { id: true },
  });
  if (!solution) {
    return NextResponse.json(
      { error: { code: "not_found", message: "프로젝트를 찾을 수 없습니다." } },
      { status: 404 }
    );
  }

  try {
    await prisma.solutionRating.deleteMany({
      where: { solutionId: solution.id, adminUserId: session.user.id },
    });
    audit("rating.delete", { adminId: session.user.id, slug });

    const { average, count } = await ratingAggregate(solution.id);
    return NextResponse.json(
      { data: { average, count, myScore: null } },
      { status: 200 }
    );
  } catch (err) {
    logger.error({ err, op: "ratings.delete" }, "평점 삭제 실패");
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}
