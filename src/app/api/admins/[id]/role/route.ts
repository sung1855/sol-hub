// src/app/api/admins/[id]/role/route.ts
// PATCH /api/admins/[id]/role — 역할 변경 (SUPERADMIN 전용)
// - 마지막 SUPERADMIN을 ADMIN/EDITOR로 강등 차단
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/sessionFromRequest";
import { adminUpdateRoleSchema } from "@/lib/validators/admin";
import { audit, logger } from "@/lib/logger";
import { hasRole } from "@/lib/authGuard";

// ──────────────────────────────────────────
// PATCH /api/admins/[id]/role — 역할 변경
// ──────────────────────────────────────────
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  // 세션 이중 가드
  const session = await getSessionFromRequest(req);
  if (!hasRole(session, "SUPERADMIN", "ADMIN", "EDITOR")) {
    return NextResponse.json(
      { error: { code: "unauthorized", message: "인증이 필요합니다." } },
      { status: 401 }
    );
  }

  // SUPERADMIN만 역할 변경 가능
  if (!hasRole(session, "SUPERADMIN")) {
    return NextResponse.json(
      { error: { code: "forbidden", message: "권한이 없습니다." } },
      { status: 403 }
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

  // Zod 입력 검증
  const parsed = adminUpdateRoleSchema.safeParse(body);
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

  const { role: newRole } = parsed.data;

  // 대상 관리자 존재 확인
  const existing = await prisma.adminUser.findUnique({
    where: { id },
    select: { id: true, email: true, role: true },
  });
  if (!existing) {
    return NextResponse.json(
      { error: { code: "not_found", message: "관리자를 찾을 수 없습니다." } },
      { status: 404 }
    );
  }

  // 마지막 SUPERADMIN 강등 차단 — 어드민 잠금 방지
  if (existing.role === "SUPERADMIN" && newRole !== "SUPERADMIN") {
    const superadminCount = await prisma.adminUser.count({
      where: { role: "SUPERADMIN" },
    });
    if (superadminCount <= 1) {
      return NextResponse.json(
        {
          error: {
            code: "last_superadmin_locked",
            message: "마지막 SUPERADMIN은 강등할 수 없습니다.",
          },
        },
        { status: 400 }
      );
    }
  }

  try {
    const updated = await prisma.adminUser.update({
      where: { id },
      data: { role: newRole },
      select: { id: true, email: true, role: true },
    });

    // 감사 로그 (SECURITY_NOTES §7.3)
    audit("admin.role_change", {
      actorId: session.user.id,
      targetId: id,
      oldRole: existing.role,
      newRole,
    });

    return NextResponse.json({ data: updated }, { status: 200 });
  } catch (err) {
    logger.error({ err, op: "admin.role_change" }, "역할 변경 실패");
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}
