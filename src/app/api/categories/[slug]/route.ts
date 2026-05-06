// src/app/api/categories/[slug]/route.ts
// PATCH /api/categories/[slug] — 카테고리 부분 수정 (SUPERADMIN/ADMIN 전용)
// DELETE /api/categories/[slug] — 카테고리 삭제 (SUPERADMIN/ADMIN 전용)
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { categoryUpdateSchema } from "@/lib/validators/category";
import { audit, logger } from "@/lib/logger";
import type { AdminRole } from "@/../next-auth";

/** SUPERADMIN / ADMIN만 카테고리 CUD 허용 — EDITOR 제외 */
function canManageCategory(role: unknown): boolean {
  return role === "SUPERADMIN" || role === "ADMIN";
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const session = await auth();
  const role = (session?.user as { role?: AdminRole } | undefined)?.role;
  if (!session?.user || !canManageCategory(role)) {
    return NextResponse.json(
      { error: { code: "forbidden", message: "권한이 없습니다." } },
      { status: 403 }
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

  const parsed = categoryUpdateSchema.safeParse(body);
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

  // 수정할 데이터가 없으면 400
  if (Object.keys(parsed.data).length === 0) {
    return NextResponse.json(
      { error: { code: "no_changes", message: "수정할 데이터가 없습니다." } },
      { status: 400 }
    );
  }

  try {
    const updated = await prisma.category.update({
      where: { slug },
      data: parsed.data,
    });
    audit("category.update", { adminId: session.user.id, slug });
    return NextResponse.json({ data: updated }, { status: 200 });
  } catch (err: unknown) {
    // Prisma P2025 — 대상 레코드 없음
    if (
      typeof err === "object" &&
      err !== null &&
      "code" in err &&
      (err as { code: string }).code === "P2025"
    ) {
      return NextResponse.json(
        { error: { code: "not_found", message: "카테고리를 찾을 수 없습니다." } },
        { status: 404 }
      );
    }
    // Prisma P2002 — slug 중복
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
    logger.error({ err, op: "category.update", slug }, "카테고리 수정 실패");
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const session = await auth();
  const role = (session?.user as { role?: AdminRole } | undefined)?.role;
  if (!session?.user || !canManageCategory(role)) {
    return NextResponse.json(
      { error: { code: "forbidden", message: "권한이 없습니다." } },
      { status: 403 }
    );
  }

  const { slug } = await params;

  try {
    // onDelete: SetNull — 이 카테고리를 참조하는 Solution.categoryId가 자동으로 null 처리됨
    await prisma.category.delete({ where: { slug } });
    audit("category.delete", { adminId: session.user.id, slug });
    return NextResponse.json({ data: { slug } }, { status: 200 });
  } catch (err: unknown) {
    if (
      typeof err === "object" &&
      err !== null &&
      "code" in err &&
      (err as { code: string }).code === "P2025"
    ) {
      return NextResponse.json(
        { error: { code: "not_found", message: "카테고리를 찾을 수 없습니다." } },
        { status: 404 }
      );
    }
    logger.error({ err, op: "category.delete", slug }, "카테고리 삭제 실패");
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}
