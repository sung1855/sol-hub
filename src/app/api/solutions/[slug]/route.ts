// src/app/api/solutions/[slug]/route.ts
// GET    /api/solutions/[slug] — 단일 솔루션 조회 (공개)
// PATCH  /api/solutions/[slug] — 솔루션 수정 (관리자 전용, 슬러그 변경 시 alias 기록)
// DELETE /api/solutions/[slug] — 솔루션 삭제 (관리자 전용)
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { hasRole, canEditSolution } from "@/lib/authGuard";
import { solutionUpdateSchema } from "@/lib/validators/solution";
import { deleteUploadFile } from "@/lib/uploadCleanup";
import { audit, logger } from "@/lib/logger";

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
      include: { links: { orderBy: { sortOrder: "asc" } } },
    });

    if (!solution) {
      return NextResponse.json(
        { error: { code: "not_found", message: "프로젝트를 찾을 수 없습니다." } },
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
    logger.error({ err, op: "solution.get" }, "솔루션 단일 조회 실패");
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
  // D1: SUPERADMIN/ADMIN/EDITOR 모두 솔루션 CRUD 허용
  if (!hasRole(session, "SUPERADMIN", "ADMIN", "EDITOR")) {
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

  // 수정 대상 존재 확인 — createdById + 팀원(편집 권한) 포함
  const existing = await prisma.solution.findUnique({
    where: { slug },
    include: { team: { select: { adminUserId: true } } },
  });
  if (!existing) {
    return NextResponse.json(
      { error: { code: "not_found", message: "프로젝트를 찾을 수 없습니다." } },
      { status: 404 }
    );
  }

  // EDITOR 편집 검사 — 등록자 본인 또는 담당 팀원만 편집 가능
  if (
    !canEditSolution(
      session,
      existing.createdById,
      existing.team?.map((t) => t.adminUserId)
    )
  ) {
    return NextResponse.json(
      { error: { code: "forbidden", message: "이 프로젝트를 편집할 권한이 없습니다." } },
      { status: 403 }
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
    // links 분리 — 트랜잭션 내에서 기존 전체 삭제 후 새로 일괄 생성 (동기화 패턴)
    const { links, ...solutionUpdateData } = parsed.data;

    // 슬러그 변경 시 트랜잭션으로 update + alias upsert + 새 slug 충돌 alias 정리 처리
    const updated = await prisma.$transaction(async (tx) => {
      // links가 제공된 경우: 기존 전부 삭제 후 새로 생성 (동기화 패턴)
      if (links !== undefined) {
        await tx.solutionLink.deleteMany({
          where: { solutionId: existing.id },
        });
      }

      const u = await tx.solution.update({
        where: { slug },
        data: {
          ...solutionUpdateData,
          ...(links !== undefined
            ? {
                links: {
                  create: links.map((link, idx) => ({
                    label: link.label,
                    url: link.url,
                    sortOrder: link.sortOrder ?? idx,
                  })),
                },
              }
            : {}),
        },
        include: { links: { orderBy: { sortOrder: "asc" } } },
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
    const changedFields = Object.keys(parsed.data);
    if (slugChanged) {
      audit("solution.update", {
        adminId: session.user.id,
        oldSlug: slug,
        newSlug,
        fields: changedFields,
      });
    } else {
      audit("solution.update", {
        adminId: session.user.id,
        slug,
        fields: changedFields,
      });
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
    logger.error({ err, op: "solution.update" }, "솔루션 수정 실패");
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
  // D1: SUPERADMIN/ADMIN/EDITOR 모두 솔루션 CRUD 허용
  if (!hasRole(session, "SUPERADMIN", "ADMIN", "EDITOR")) {
    return NextResponse.json(
      { error: { code: "unauthorized", message: "인증이 필요합니다." } },
      { status: 401 }
    );
  }

  const { slug } = await params;

  // 삭제 대상 존재 확인 — createdById + 팀원(편집 권한) 포함
  const existing = await prisma.solution.findUnique({
    where: { slug },
    include: { team: { select: { adminUserId: true } } },
  });
  if (!existing) {
    return NextResponse.json(
      { error: { code: "not_found", message: "프로젝트를 찾을 수 없습니다." } },
      { status: 404 }
    );
  }

  // EDITOR 편집 검사 — 등록자 본인 또는 담당 팀원만 삭제 가능
  if (
    !canEditSolution(
      session,
      existing.createdById,
      existing.team?.map((t) => t.adminUserId)
    )
  ) {
    return NextResponse.json(
      { error: { code: "forbidden", message: "이 프로젝트를 삭제할 권한이 없습니다." } },
      { status: 403 }
    );
  }

  // 삭제 전 썸네일 URL 보존 — DB 삭제 후 파일 정리에 사용
  const thumbnailToDelete = existing.thumbnailUrl;

  // 삭제 전 asset url 목록 추출 — cascade 삭제 전에 미리 확보해야 정리 가능 (D3)
  const assetUrls = (
    await prisma.solutionAsset.findMany({
      where: { solutionId: existing.id },
      select: { url: true },
    })
  ).map((a) => a.url);

  try {
    await prisma.solution.delete({ where: { slug } });
    // 감사 로그 (SECURITY_NOTES §7.3)
    audit("solution.delete", { adminId: session.user.id, slug, id: existing.id });

    // DB 삭제 성공 후 썸네일 파일 정리 (실패해도 응답 영향 없음)
    await deleteUploadFile(thumbnailToDelete);

    // cascade로 삭제된 asset storage 파일 정리 (D3)
    // 외부 URL은 deleteUploadFile 내부에서 noop으로 처리됨
    await Promise.all(assetUrls.map((url) => deleteUploadFile(url)));

    // 204 No Content — body 없음
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    logger.error({ err, op: "solution.delete" }, "솔루션 삭제 실패");
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}
