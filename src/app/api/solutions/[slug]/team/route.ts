// src/app/api/solutions/[slug]/team/route.ts
// GET  /api/solutions/[slug]/team — 담당 팀원 목록 (인증 관리자)
// POST /api/solutions/[slug]/team — 팀원 추가 (최초 등록자 또는 SUPERADMIN/ADMIN만)
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { hasRole } from "@/lib/authGuard";
import { teamMemberCreateSchema } from "@/lib/validators/solutionTeam";
import { audit, logger } from "@/lib/logger";

type RouteContext = { params: Promise<{ slug: string }> };

// 팀원 행 → 직렬화 (adminUser 평탄화)
const memberSelect = {
  id: true,
  adminUser: {
    select: { id: true, name: true, email: true, department: true, position: true },
  },
} as const;

// GET — 인증 관리자(편집 화면용)
export async function GET(_req: NextRequest, { params }: RouteContext) {
  const session = await auth();
  if (!hasRole(session, "SUPERADMIN", "ADMIN", "EDITOR")) {
    return NextResponse.json(
      { error: { code: "unauthorized", message: "인증이 필요합니다." } },
      { status: 401 }
    );
  }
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
    const members = await prisma.solutionTeamMember.findMany({
      where: { solutionId: solution.id },
      orderBy: { createdAt: "asc" },
      select: memberSelect,
    });
    return NextResponse.json(
      { data: members },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    logger.error({ err, op: "team.list" }, "팀원 목록 조회 실패");
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}

// POST — 팀원 추가. 가드: 최초 등록자 또는 SUPERADMIN/ADMIN (팀원 자신은 불가)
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

  const parsed = teamMemberCreateSchema.safeParse(body);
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
    select: { id: true, createdById: true },
  });
  if (!solution) {
    return NextResponse.json(
      { error: { code: "not_found", message: "프로젝트를 찾을 수 없습니다." } },
      { status: 404 }
    );
  }

  // 팀 구성 변경은 등록자 본인 또는 SUPERADMIN/ADMIN만 (팀원은 불가)
  const actorId = session.user.id;
  const canManage =
    hasRole(session, "SUPERADMIN", "ADMIN") || solution.createdById === actorId;
  if (!canManage) {
    return NextResponse.json(
      { error: { code: "forbidden", message: "팀원을 추가할 권한이 없습니다." } },
      { status: 403 }
    );
  }

  // 대상 사용자 존재 확인
  const target = await prisma.adminUser.findUnique({
    where: { id: parsed.data.adminUserId },
    select: { id: true },
  });
  if (!target) {
    return NextResponse.json(
      { error: { code: "not_found", message: "사용자를 찾을 수 없습니다." } },
      { status: 404 }
    );
  }

  try {
    const member = await prisma.solutionTeamMember.create({
      data: { solutionId: solution.id, adminUserId: target.id },
      select: memberSelect,
    });
    audit("solution.team.add", {
      actorId: session.user.id,
      slug,
      targetId: target.id,
    });
    return NextResponse.json({ data: member }, { status: 201 });
  } catch (err: unknown) {
    // 중복 추가 (@@unique) → 409
    if (
      typeof err === "object" &&
      err !== null &&
      "code" in err &&
      (err as { code: string }).code === "P2002"
    ) {
      return NextResponse.json(
        { error: { code: "conflict", message: "이미 추가된 팀원입니다." } },
        { status: 409 }
      );
    }
    logger.error({ err, op: "team.add" }, "팀원 추가 실패");
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}
