// src/app/api/solutions/route.ts
// GET /api/solutions — published=true 솔루션 목록 (공개), 검색·태그 필터·페이지네이션 지원
// POST /api/solutions — 솔루션 생성 (관리자 전용, JWT 필수)
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { hasRole } from "@/lib/authGuard";
import {
  solutionCreateSchema,
  solutionListQuerySchema,
} from "@/lib/validators/solution";
import { generateUniqueSolutionSlug } from "@/lib/slugify";
import { audit, logger } from "@/lib/logger";

export async function GET(req: NextRequest) {
  // URL 쿼리 파라미터 추출
  const { searchParams } = new URL(req.url);

  // 쿼리 파라미터 Zod 검증
  const parsed = solutionListQuerySchema.safeParse({
    q: searchParams.get("q") ?? undefined,
    tags: searchParams.get("tags") ?? undefined,
    page: searchParams.get("page") ?? undefined,
    pageSize: searchParams.get("pageSize") ?? undefined,
    category: searchParams.get("category") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "validation_error",
          message: "쿼리 파라미터가 올바르지 않습니다.",
          fields: parsed.error.flatten().fieldErrors,
        },
      },
      { status: 400 }
    );
  }

  const { q, tags, page, pageSize, category } = parsed.data;

  // 정렬은 createdAt desc 고정
  const orderBy = { createdAt: "desc" as const };

  // where 조건 구성 — published=true 기본, 검색어/태그/카테고리 조건 추가
  const where = {
    published: true,
    // 카테고리 slug 필터 — slug로 category 관계 조인
    ...(category ? { category: { slug: category } } : {}),
    AND: [
      // 검색어: title OR summary 대소문자 무시 부분일치
      ...(q
        ? [
            {
              OR: [
                { title: { contains: q, mode: "insensitive" as const } },
                { summary: { contains: q, mode: "insensitive" as const } },
              ],
            },
          ]
        : []),
      // 태그 필터: 지정된 모든 태그를 포함하는 항목만 (hasEvery)
      ...(tags.length > 0 ? [{ tags: { hasEvery: tags } }] : []),
    ],
  };

  try {
    // 목록 조회와 전체 개수를 트랜잭션으로 동시 실행
    const [items, total] = await prisma.$transaction([
      prisma.solution.findMany({
        where,
        orderBy,
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.solution.count({ where }),
    ]);

    return NextResponse.json(
      {
        items,
        page,
        pageSize,
        total,
        pageCount: Math.max(1, Math.ceil(total / pageSize)),
      },
      {
        status: 200,
        headers: {
          // 매 요청마다 DB에서 신선한 데이터 반환
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (err) {
    // 내부 에러는 로그에만 남기고 사용자에게 상세 노출 금지
    logger.error({ err, op: "solutions.list" }, "솔루션 목록 조회 실패");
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
  // D1: role enum 갱신 — SUPERADMIN/ADMIN/EDITOR 모두 솔루션 CRUD 허용
  const session = await auth();
  if (!hasRole(session, "SUPERADMIN", "ADMIN", "EDITOR")) {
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

  // slug 결정: 사용자가 명시하면 그대로 사용, 없으면 title에서 자동 생성
  let resolvedSlug: string;
  if (parsed.data.slug) {
    // 사용자가 명시한 slug — alias 충돌 사전 가드 수행
    const aliasHit = await prisma.solutionSlugAlias.findUnique({
      where: { oldSlug: parsed.data.slug },
    });
    if (aliasHit) {
      return NextResponse.json(
        { error: { code: "slug_conflict", message: "이미 사용 중인 슬러그입니다." } },
        { status: 409 }
      );
    }
    resolvedSlug = parsed.data.slug;
  } else {
    // slug 미제공 — title에서 자동 생성 (충돌 회피 포함)
    resolvedSlug = await generateUniqueSolutionSlug(parsed.data.title);
  }

  try {
    // links 분리 — 트랜잭션 내 nested create로 처리
    // links 미제공/빈 배열 시 0개 등록 허용
    const { links: rawLinks, ...solutionData } = parsed.data;
    const links = rawLinks ?? [];

    // createdById: 현재 세션 사용자 id — EDITOR 소유권 추적에 사용
    // links: sortOrder 미제공 시 배열 인덱스를 기본값으로 사용
    const created = await prisma.solution.create({
      data: {
        ...solutionData,
        slug: resolvedSlug,
        createdById: session.user.id,
        // 최초 등록자를 팀원으로 자동 등록 (등록자 본인도 팀 목록에 노출)
        team: { create: { adminUserId: session.user.id } },
        ...(links.length > 0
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
    // 감사 로그 (SECURITY_NOTES §7.3) — 민감 정보 제외
    audit("solution.create", { adminId: session.user.id, slug: created.slug });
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
    logger.error({ err, op: "solution.create" }, "솔루션 생성 실패");
    return NextResponse.json(
      { error: { code: "internal_error", message: "서버 오류가 발생했습니다." } },
      { status: 500 }
    );
  }
}
