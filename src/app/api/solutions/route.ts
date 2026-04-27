// src/app/api/solutions/route.ts
// GET /api/solutions — published=true 솔루션 목록 (공개)
// POST /api/solutions — 솔루션 생성 (관리자 전용, JWT 필수)
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { solutionCreateSchema } from "@/lib/validators/solution";

export async function GET(_req: NextRequest) {
  try {
    const items = await prisma.solution.findMany({
      where: { published: true },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json(
      { items },
      {
        status: 200,
        headers: {
          // M1 단계: 캐싱 단순화 — 매 요청마다 DB에서 신선한 데이터 반환
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (err) {
    // 내부 에러는 로그에만 남기고 사용자에게 상세 노출 금지
    console.error("[GET /api/solutions] error:", err);
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}

// POST /api/solutions — 솔루션 생성 (관리자 전용)
// 미들웨어가 이미 admin JWT 검증 완료. Route Handler에서 이중 검증.
export async function POST(req: NextRequest) {
  // 세션 이중 가드 (미들웨어 통과 후에도 재확인)
  const session = await auth();
  if (!session?.user || (session.user as { role?: string }).role !== "admin") {
    return NextResponse.json(
      { error: { code: "unauthorized", message: "인증이 필요합니다." } },
      { status: 401 }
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

  // 빈 문자열 thumbnailUrl을 null로 정규화
  if (
    body !== null &&
    typeof body === "object" &&
    "thumbnailUrl" in body &&
    (body as Record<string, unknown>).thumbnailUrl === ""
  ) {
    (body as Record<string, unknown>).thumbnailUrl = null;
  }

  const parsed = solutionCreateSchema.safeParse(body);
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
    const created = await prisma.solution.create({ data: parsed.data });
    // 감사 로그 (SECURITY_NOTES §7.3) — 민감 정보 제외
    console.log(
      `[audit] ${new Date().toISOString()} solution.create adminId=${session.user.id} slug=${created.slug}`
    );
    return NextResponse.json({ data: created }, { status: 201 });
  } catch (err: unknown) {
    // Prisma unique 제약 위반 (slug 중복) → 409
    if (
      typeof err === "object" &&
      err !== null &&
      "code" in err &&
      (err as { code: string }).code === "P2002"
    ) {
      return NextResponse.json(
        { error: { code: "slug_conflict", message: "이미 사용 중인 슬러그입니다." } },
        { status: 409 }
      );
    }
    console.error("[POST /api/solutions]", err);
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}
