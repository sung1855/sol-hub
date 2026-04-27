// src/app/api/solutions/[slug]/route.ts
// GET /api/solutions/[slug] — 단일 솔루션 조회 (공개)
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

// Next.js 16에서 동적 라우트 params는 Promise로 전달됨
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    // params가 Promise이므로 await 필수
    const { slug } = await params;

    const solution = await prisma.solution.findFirst({
      where: { slug, published: true },
    });

    if (!solution) {
      return NextResponse.json(
        { error: { code: "not_found", message: "솔루션을 찾을 수 없습니다." } },
        { status: 404 }
      );
    }

    return NextResponse.json(solution, {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("[GET /api/solutions/[slug]] error:", err);
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}
