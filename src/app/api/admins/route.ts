// src/app/api/admins/route.ts
// GET  /api/admins — 관리자 목록 (인증 필수, passwordHash 절대 노출 금지)
// POST /api/admins — 관리자 생성 (SUPERADMIN 전용, bcrypt cost 12)
import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/sessionFromRequest";
import { adminCreateSchema } from "@/lib/validators/admin";
import { audit, logger } from "@/lib/logger";
import { hasRole } from "@/lib/authGuard";

// ──────────────────────────────────────────
// GET /api/admins — 관리자 목록
// ──────────────────────────────────────────
export async function GET(req: NextRequest) {
  // 세션 이중 가드 — 미들웨어 통과 후에도 재확인 (defense-in-depth)
  const session = await getSessionFromRequest(req);
  // SUPERADMIN 전용 — 다른 관리자 이메일·역할 목록은 관리 권한자만 열람.
  if (!hasRole(session, "SUPERADMIN")) {
    return NextResponse.json(
      { error: { code: "unauthorized", message: "인증이 필요합니다." } },
      { status: 401 }
    );
  }

  try {
    // passwordHash는 절대 select 안 함 (SECURITY_NOTES §7.2)
    const admins = await prisma.adminUser.findMany({
      select: { id: true, email: true, name: true, role: true, createdAt: true },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ data: admins }, { status: 200 });
  } catch (err) {
    logger.error({ err, op: "admins.list" }, "관리자 목록 조회 실패");
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}

// ──────────────────────────────────────────
// POST /api/admins — 관리자 생성 (SUPERADMIN 전용)
// ──────────────────────────────────────────
export async function POST(req: NextRequest) {
  // 세션 이중 가드
  const session = await getSessionFromRequest(req);
  if (!hasRole(session, "SUPERADMIN", "ADMIN", "EDITOR")) {
    return NextResponse.json(
      { error: { code: "unauthorized", message: "인증이 필요합니다." } },
      { status: 401 }
    );
  }

  // SUPERADMIN만 관리자 생성 가능
  if (!hasRole(session, "SUPERADMIN")) {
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

  // Zod 입력 검증 — 최상단에서 parse (SECURITY_NOTES §9)
  const parsed = adminCreateSchema.safeParse(body);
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

  const { email, name, password, role } = parsed.data;

  // 비밀번호 bcrypt 해시 — cost 12 (SECURITY_NOTES §1.3)
  // 비밀번호 평문/해시는 절대 로깅 금지
  const passwordHash = await bcrypt.hash(password, 12);

  try {
    const created = await prisma.adminUser.create({
      // 이름은 선택 — 빈 문자열은 null로 저장
      data: { email, name: name?.trim() ? name.trim() : null, passwordHash, role },
      select: { id: true, email: true, name: true, role: true, createdAt: true },
    });

    // 감사 로그 — targetEmail은 마스킹 처리 (SECURITY_NOTES §7.3)
    const maskedEmail = email.replace(/(.{2}).+(@.+)/, "$1***$2");
    audit("admin.create", { actorId: session.user.id, targetEmail: maskedEmail, role });

    return NextResponse.json({ data: created }, { status: 201 });
  } catch (err: unknown) {
    // Prisma unique 제약 위반 (이메일 중복) → 409
    if (
      typeof err === "object" &&
      err !== null &&
      "code" in err &&
      (err as { code: string }).code === "P2002"
    ) {
      return NextResponse.json(
        { error: { code: "email_conflict", message: "이미 등록된 이메일입니다." } },
        { status: 409 }
      );
    }
    logger.error({ err, op: "admin.create" }, "관리자 생성 실패");
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}
