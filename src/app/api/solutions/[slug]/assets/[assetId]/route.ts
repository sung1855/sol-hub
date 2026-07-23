// src/app/api/solutions/[slug]/assets/[assetId]/route.ts
// PATCH  /api/solutions/[slug]/assets/[assetId] — asset 부분 수정 (관리자 전용)
// DELETE /api/solutions/[slug]/assets/[assetId] — asset 삭제 + storage 정리 (관리자 전용)
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { hasRole, canEditSolution } from "@/lib/authGuard";
import { solutionAssetUpdateSchema } from "@/lib/validators/solutionAsset";
import { deleteUploadFile } from "@/lib/uploadCleanup";
import { logger } from "@/lib/logger";

// Next.js 16에서 동적 라우트 params는 Promise로 전달됨
type RouteContext = { params: Promise<{ slug: string; assetId: string }> };

// PATCH /api/solutions/[slug]/assets/[assetId] — asset 부분 수정
export async function PATCH(
  req: NextRequest,
  { params }: RouteContext
) {
  // 세션 검증
  const session = await auth();
  if (!hasRole(session, "SUPERADMIN", "ADMIN", "EDITOR")) {
    return NextResponse.json(
      { error: { code: "unauthorized", message: "인증이 필요합니다." } },
      { status: 401 }
    );
  }

  const { slug, assetId } = await params;

  // JSON 파싱
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: { code: "invalid_json", message: "잘못된 요청 형식입니다." } },
      { status: 400 }
    );
  }

  // 입력 검증
  const parsed = solutionAssetUpdateSchema.safeParse(body);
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

  // asset 존재 확인 — slug까지 일치해야 함, 부모 솔루션 createdById 포함 (소유 검사용)
  const existing = await prisma.solutionAsset.findFirst({
    where: {
      id: assetId,
      solution: { slug },
    },
    include: {
      solution: {
        select: { createdById: true, team: { select: { adminUserId: true } } },
      },
    },
  });

  if (!existing) {
    return NextResponse.json(
      { error: { code: "not_found", message: "asset을 찾을 수 없습니다." } },
      { status: 404 }
    );
  }

  // EDITOR 소유 검사 — 부모 솔루션의 createdById 기준
  if (
    !canEditSolution(
      session,
      existing.solution.createdById,
      existing.solution.team?.map((t) => t.adminUserId)
    )
  ) {
    return NextResponse.json(
      { error: { code: "forbidden", message: "이 프로젝트를 편집할 권한이 없습니다." } },
      { status: 403 }
    );
  }

  try {
    const updated = await prisma.solutionAsset.update({
      where: { id: assetId },
      data: parsed.data,
    });

    return NextResponse.json({ data: updated }, { status: 200 });
  } catch (err) {
    logger.error({ err, op: "solutionAsset.update" }, "asset 수정 실패");
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}

// DELETE /api/solutions/[slug]/assets/[assetId] — asset 삭제 + storage 파일 정리
export async function DELETE(
  _req: NextRequest,
  { params }: RouteContext
) {
  // 세션 검증
  const session = await auth();
  if (!hasRole(session, "SUPERADMIN", "ADMIN", "EDITOR")) {
    return NextResponse.json(
      { error: { code: "unauthorized", message: "인증이 필요합니다." } },
      { status: 401 }
    );
  }

  const { slug, assetId } = await params;

  // asset 존재 확인 — slug까지 일치해야 함, 부모 솔루션 createdById 포함 (소유 검사용)
  const existing = await prisma.solutionAsset.findFirst({
    where: {
      id: assetId,
      solution: { slug },
    },
    include: {
      solution: {
        select: { createdById: true, team: { select: { adminUserId: true } } },
      },
    },
  });

  if (!existing) {
    return NextResponse.json(
      { error: { code: "not_found", message: "asset을 찾을 수 없습니다." } },
      { status: 404 }
    );
  }

  // EDITOR 소유 검사 — 부모 솔루션의 createdById 기준
  if (
    !canEditSolution(
      session,
      existing.solution.createdById,
      existing.solution.team?.map((t) => t.adminUserId)
    )
  ) {
    return NextResponse.json(
      { error: { code: "forbidden", message: "이 프로젝트를 삭제할 권한이 없습니다." } },
      { status: 403 }
    );
  }

  // 삭제 전 url 보존 — DB 삭제 후 storage 파일 정리에 사용
  const urlToDelete = existing.url;

  try {
    await prisma.solutionAsset.delete({ where: { id: assetId } });

    // DB 삭제 성공 후 /uploads/ 패턴이면 storage 파일 정리 (실패해도 응답 영향 없음)
    await deleteUploadFile(urlToDelete);

    // 204 No Content
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    logger.error({ err, op: "solutionAsset.delete" }, "asset 삭제 실패");
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}
