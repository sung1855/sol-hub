// src/app/api/solutions/route.ts
// GET /api/solutions — published=true 솔루션 목록 (공개)
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET() {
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
