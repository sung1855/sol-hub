// src/app/api/admins/directory/route.ts
// GET /api/admins/directory?q= — 팀원 피커용 사용자 검색 (인증 관리자)
// /api/admins(GET)는 SUPERADMIN 전용이라 피커에 못 씀 → 최소 필드만 노출하는 별도 엔드포인트.
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { hasRole } from "@/lib/authGuard";
import { logger } from "@/lib/logger";

const MAX_RESULTS = 30;

export async function GET(req: NextRequest) {
  const session = await auth();
  // 인증된 관리자(편집자 포함)면 디렉터리 검색 허용 — 팀원 추가 흐름에 필요
  if (!hasRole(session, "SUPERADMIN", "ADMIN", "EDITOR")) {
    return NextResponse.json(
      { error: { code: "unauthorized", message: "인증이 필요합니다." } },
      { status: 401 }
    );
  }

  try {
    const q = (req.nextUrl.searchParams.get("q") ?? "").trim();
    const where = q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" as const } },
            { email: { contains: q, mode: "insensitive" as const } },
            { department: { contains: q, mode: "insensitive" as const } },
          ],
        }
      : {};

    const users = await prisma.adminUser.findMany({
      where,
      orderBy: { name: "asc" },
      take: MAX_RESULTS,
      // passwordHash 등 민감정보 절대 노출 금지
      select: { id: true, name: true, email: true, department: true, position: true },
    });

    return NextResponse.json(
      { data: users },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    logger.error({ err, op: "admins.directory" }, "디렉터리 검색 실패");
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}
