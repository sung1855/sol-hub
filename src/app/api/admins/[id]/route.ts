// src/app/api/admins/[id]/route.ts
// PATCH  /api/admins/[id] — 이름/비밀번호 변경 (본인 또는 SUPERADMIN)
// DELETE /api/admins/[id] — 관리자 삭제 (SUPERADMIN 전용, 자기 자신 차단, 마지막 SUPERADMIN 차단)
import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/sessionFromRequest";
import { adminUpdateSchema } from "@/lib/validators/admin";
import { audit, logger } from "@/lib/logger";
import { hasRole } from "@/lib/authGuard";

// ──────────────────────────────────────────
// PATCH /api/admins/[id] — 이름/비밀번호 변경
// 허용: 본인(자기 자신) 또는 SUPERADMIN(타인)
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

  const { id } = await params;

  // 본인이 아닌 경우 SUPERADMIN만 허용
  const isSelf = session.user.id === id;
  if (!isSelf && !hasRole(session, "SUPERADMIN")) {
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

  // Zod 입력 검증 — 이름/비밀번호 중 하나 이상
  const parsed = adminUpdateSchema.safeParse(body);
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

  // 대상 관리자 존재 확인
  const existing = await prisma.adminUser.findUnique({
    where: { id },
    select: { id: true, email: true },
  });
  if (!existing) {
    return NextResponse.json(
      { error: { code: "not_found", message: "관리자를 찾을 수 없습니다." } },
      { status: 404 }
    );
  }

  // 변경 항목만 data에 반영 — 이름은 빈 문자열이면 null, 비밀번호는 bcrypt 해시
  const data: Prisma.AdminUserUpdateInput = {};
  const changed: string[] = [];
  if (parsed.data.name !== undefined) {
    data.name = parsed.data.name.trim() ? parsed.data.name.trim() : null;
    changed.push("name");
  }
  if (parsed.data.password !== undefined) {
    // 비밀번호 bcrypt 해시 — cost 12, 평문/해시 절대 로깅 금지
    data.passwordHash = await bcrypt.hash(parsed.data.password, 12);
    // 비밀번호를 변경하면 초기 비번 강제 변경 플래그 해제 (비번 값과 무관)
    data.mustChangePassword = false;
    changed.push("password");
  }

  try {
    const updated = await prisma.adminUser.update({
      where: { id },
      data,
      select: { id: true, email: true, name: true },
    });

    // 감사 로그 — 비밀번호/해시·이름 값 미포함 (변경 필드명만 기록)
    audit("admin.update", { actorId: session.user.id, targetId: id, fields: changed.join(",") });

    return NextResponse.json(
      { data: { id: updated.id, email: updated.email, name: updated.name } },
      { status: 200 }
    );
  } catch (err) {
    logger.error({ err, op: "admin.update" }, "관리자 정보 변경 실패");
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}

// ──────────────────────────────────────────
// DELETE /api/admins/[id] — 관리자 삭제
// 허용: SUPERADMIN만. 자기 자신 차단. 마지막 SUPERADMIN 삭제 차단.
// ──────────────────────────────────────────
export async function DELETE(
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

  // SUPERADMIN만 삭제 가능
  if (!hasRole(session, "SUPERADMIN")) {
    return NextResponse.json(
      { error: { code: "forbidden", message: "권한이 없습니다." } },
      { status: 403 }
    );
  }

  const { id } = await params;

  // 자기 자신 삭제 금지 — 잠금(lockout) 방지 (SECURITY_NOTES §2)
  if (session.user.id === id) {
    return NextResponse.json(
      { error: { code: "cannot_delete_self", message: "자기 자신은 삭제할 수 없습니다." } },
      { status: 400 }
    );
  }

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

  // 마지막 SUPERADMIN 삭제 차단 — 어드민 잠금 방지
  if (existing.role === "SUPERADMIN") {
    const superadminCount = await prisma.adminUser.count({
      where: { role: "SUPERADMIN" },
    });
    if (superadminCount <= 1) {
      return NextResponse.json(
        {
          error: {
            code: "last_superadmin_locked",
            message: "마지막 SUPERADMIN은 삭제할 수 없습니다.",
          },
        },
        { status: 400 }
      );
    }
  }

  try {
    await prisma.adminUser.delete({ where: { id } });

    // 감사 로그 — 비밀번호/해시 미포함 (SECURITY_NOTES §7.3)
    audit("admin.delete", { actorId: session.user.id, targetId: id });

    // 204 No Content
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    logger.error({ err, op: "admin.delete" }, "관리자 삭제 실패");
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}
