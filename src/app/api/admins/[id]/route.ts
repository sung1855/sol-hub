// src/app/api/admins/[id]/route.ts
// PATCH  /api/admins/[id] — 비밀번호 변경 (관리자 전용)
// DELETE /api/admins/[id] — 관리자 삭제 (자기 자신 삭제 금지)
import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { adminPasswordChangeSchema } from "@/lib/validators/admin";

// ──────────────────────────────────────────
// PATCH /api/admins/[id] — 비밀번호 변경
// ──────────────────────────────────────────
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  // 세션 이중 가드
  const session = await auth();
  if (!session?.user || (session.user as { role?: string }).role !== "admin") {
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

  // Zod 입력 검증
  const parsed = adminPasswordChangeSchema.safeParse(body);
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

  // 비밀번호 bcrypt 해시 — cost 12, 평문/해시 절대 로깅 금지
  const passwordHash = await bcrypt.hash(parsed.data.password, 12);

  try {
    await prisma.adminUser.update({
      where: { id },
      data: { passwordHash },
    });

    // 감사 로그 — 비밀번호/해시 미포함 (SECURITY_NOTES §7.3)
    console.log(
      `[audit] ${new Date().toISOString()} admin.password_change actorId=${session.user.id} targetId=${id}`
    );

    return NextResponse.json(
      { data: { id: existing.id, email: existing.email } },
      { status: 200 }
    );
  } catch (err) {
    console.error("[PATCH /api/admins/[id]]", err);
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}

// ──────────────────────────────────────────
// DELETE /api/admins/[id] — 관리자 삭제
// ──────────────────────────────────────────
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  // 세션 이중 가드
  const session = await auth();
  if (!session?.user || (session.user as { role?: string }).role !== "admin") {
    return NextResponse.json(
      { error: { code: "unauthorized", message: "인증이 필요합니다." } },
      { status: 401 }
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
    select: { id: true, email: true },
  });
  if (!existing) {
    return NextResponse.json(
      { error: { code: "not_found", message: "관리자를 찾을 수 없습니다." } },
      { status: 404 }
    );
  }

  try {
    await prisma.adminUser.delete({ where: { id } });

    // 감사 로그 — 비밀번호/해시 미포함 (SECURITY_NOTES §7.3)
    console.log(
      `[audit] ${new Date().toISOString()} admin.delete actorId=${session.user.id} targetId=${id}`
    );

    // 204 No Content
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    console.error("[DELETE /api/admins/[id]]", err);
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}
