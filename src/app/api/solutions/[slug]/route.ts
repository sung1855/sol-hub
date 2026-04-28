// src/app/api/solutions/[slug]/route.ts
// GET    /api/solutions/[slug] — 단일 솔루션 조회 (공개)
// PATCH  /api/solutions/[slug] — 솔루션 수정 (관리자 전용, 슬러그 변경 시 alias 기록)
// DELETE /api/solutions/[slug] — 솔루션 삭제 (관리자 전용)
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { solutionUpdateSchema } from "@/lib/validators/solution";
import { deleteUploadFile } from "@/lib/uploadCleanup";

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

// PATCH /api/solutions/[slug] — 솔루션 부분 수정 (관리자 전용)
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  // 세션 이중 가드
  const session = await auth();
  if (!session?.user || (session.user as { role?: string }).role !== "admin") {
    return NextResponse.json(
      { error: { code: "unauthorized", message: "인증이 필요합니다." } },
      { status: 401 }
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

  // 빈 문자열 thumbnailUrl을 null로 정규화
  if (
    body !== null &&
    typeof body === "object" &&
    "thumbnailUrl" in body &&
    (body as Record<string, unknown>).thumbnailUrl === ""
  ) {
    (body as Record<string, unknown>).thumbnailUrl = null;
  }

  const parsed = solutionUpdateSchema.safeParse(body);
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

  // 수정 대상 존재 확인
  const existing = await prisma.solution.findUnique({ where: { slug } });
  if (!existing) {
    return NextResponse.json(
      { error: { code: "not_found", message: "솔루션을 찾을 수 없습니다." } },
      { status: 404 }
    );
  }

  // 슬러그 변경 여부 판단 (동일하면 alias 생성 불필요)
  const newSlug = parsed.data.slug ?? slug;
  const slugChanged = newSlug !== slug;

  // 썸네일 교체 시 정리할 옛 URL 추출
  // thumbnailUrl 필드가 명시적으로 포함됐고 옛 값과 다를 때만 정리
  const oldThumbnailUrl: string | null = existing.thumbnailUrl;
  const newThumbnailUrl = parsed.data.thumbnailUrl;
  const shouldCleanup =
    "thumbnailUrl" in parsed.data &&
    newThumbnailUrl !== oldThumbnailUrl &&
    oldThumbnailUrl !== null;

  try {
    // 슬러그 변경 시 트랜잭션으로 update + alias upsert + 새 slug 충돌 alias 정리 처리
    const updated = await prisma.$transaction(async (tx) => {
      const u = await tx.solution.update({
        where: { slug },
        data: parsed.data,
      });

      if (slugChanged) {
        // 옛 슬러그 → 새 솔루션 alias 등록 (이미 있으면 solutionId 갱신)
        await tx.solutionSlugAlias.upsert({
          where: { oldSlug: slug },
          update: { solutionId: u.id },
          create: { oldSlug: slug, solutionId: u.id },
        });
        // 새 슬러그가 우연히 기존 alias로 남아있다면 정리 (순환 방지)
        await tx.solutionSlugAlias.deleteMany({ where: { oldSlug: newSlug } });
      }

      return u;
    });

    // 감사 로그 (SECURITY_NOTES §7.3) — 변경된 필드명만 기록, 슬러그 변경 사실 명시
    const changedFields = Object.keys(parsed.data).join(",");
    if (slugChanged) {
      console.log(
        `[audit] ${new Date().toISOString()} solution.update adminId=${session.user.id} oldSlug=${slug} newSlug=${newSlug} fields=${changedFields}`
      );
    } else {
      console.log(
        `[audit] ${new Date().toISOString()} solution.update adminId=${session.user.id} slug=${slug} fields=${changedFields}`
      );
    }

    // DB 업데이트 성공 후 옛 썸네일 파일 정리 (실패해도 응답 영향 없음)
    if (shouldCleanup) {
      await deleteUploadFile(oldThumbnailUrl);
    }

    return NextResponse.json({ data: updated }, { status: 200 });
  } catch (err: unknown) {
    // 새 slug가 이미 사용 중인 경우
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
    console.error("[PATCH /api/solutions/[slug]]", err);
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}

// DELETE /api/solutions/[slug] — 솔루션 삭제 (관리자 전용)
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  // 세션 이중 가드
  const session = await auth();
  if (!session?.user || (session.user as { role?: string }).role !== "admin") {
    return NextResponse.json(
      { error: { code: "unauthorized", message: "인증이 필요합니다." } },
      { status: 401 }
    );
  }

  const { slug } = await params;

  // 삭제 대상 존재 확인
  const existing = await prisma.solution.findUnique({ where: { slug } });
  if (!existing) {
    return NextResponse.json(
      { error: { code: "not_found", message: "솔루션을 찾을 수 없습니다." } },
      { status: 404 }
    );
  }

  // 삭제 전 썸네일 URL 보존 — DB 삭제 후 파일 정리에 사용
  const thumbnailToDelete = existing.thumbnailUrl;

  try {
    await prisma.solution.delete({ where: { slug } });
    // 감사 로그 (SECURITY_NOTES §7.3)
    console.log(
      `[audit] ${new Date().toISOString()} solution.delete adminId=${session.user.id} slug=${slug} id=${existing.id}`
    );

    // DB 삭제 성공 후 썸네일 파일 정리 (실패해도 응답 영향 없음)
    await deleteUploadFile(thumbnailToDelete);

    // 204 No Content — body 없음
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    console.error("[DELETE /api/solutions/[slug]]", err);
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}
