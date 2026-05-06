// src/app/api/categories/route.ts
// GET /api/categories — 카테고리 목록 (공개, sortOrder asc)
// POST /api/categories — 카테고리 생성 (SUPERADMIN/ADMIN 전용)
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { categoryCreateSchema } from "@/lib/validators/category";
import { audit, logger } from "@/lib/logger";
import type { AdminRole } from "@/../next-auth";

/** SUPERADMIN / ADMIN만 카테고리 CUD 허용 — EDITOR 제외 */
function canManageCategory(role: unknown): boolean {
  return role === "SUPERADMIN" || role === "ADMIN";
}

export async function GET() {
  try {
    const categories = await prisma.category.findMany({
      orderBy: { sortOrder: "asc" },
      select: {
        id: true,
        slug: true,
        name: true,
        sortOrder: true,
        createdAt: true,
        updatedAt: true,
        // 솔루션 수 포함 — 어드민 삭제 UI에서 활용
        _count: { select: { solutions: true } },
      },
    });
    return NextResponse.json({ data: categories }, { status: 200 });
  } catch (err) {
    logger.error({ err, op: "categories.list" }, "카테고리 목록 조회 실패");
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  // 세션 검증 — SUPERADMIN / ADMIN만 허용
  const session = await auth();
  const role = (session?.user as { role?: AdminRole } | undefined)?.role;
  if (!session?.user || !canManageCategory(role)) {
    return NextResponse.json(
      { error: { code: "forbidden", message: "권한이 없습니다." } },
      { status: 403 }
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

  const parsed = categoryCreateSchema.safeParse(body);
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

  try {
    const created = await prisma.category.create({ data: parsed.data });
    audit("category.create", {
      adminId: session.user.id,
      slug: created.slug,
    });
    return NextResponse.json({ data: created }, { status: 201 });
  } catch (err: unknown) {
    // Prisma P2002 unique 제약 위반 (slug 중복)
    if (
      typeof err === "object" &&
      err !== null &&
      "code" in err &&
      (err as { code: string }).code === "P2002"
    ) {
      return NextResponse.json(
        {
          error: {
            code: "slug_conflict",
            message: "이미 사용 중인 카테고리 슬러그입니다.",
          },
        },
        { status: 409 }
      );
    }
    logger.error({ err, op: "category.create" }, "카테고리 생성 실패");
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}
