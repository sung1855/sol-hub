// src/app/admin/solutions/page.tsx
// 솔루션 관리 목록 페이지 — 서버 컴포넌트, Prisma 직접 조회
// 검색(q), 태그 필터(tags), 카테고리 필터(category), 페이지네이션(page) URL 파라미터 지원
import Link from "next/link";
import Image from "next/image";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { canEditSolution } from "@/lib/authGuard";
import { parseListQuery, PAGE_SIZE } from "@/lib/listQuery";
import { withBase } from "@/lib/basePath";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { SearchBar } from "@/components/SearchBar";
import { TagFilter } from "@/components/TagFilter";
import { CategoryFilter } from "@/components/CategoryFilter";
import { Pagination } from "@/components/Pagination";
import { DeleteSolutionButton } from "./_components/DeleteSolutionButton";

// 항상 최신 목록을 서버에서 가져오도록 캐시 비활성화
export const dynamic = "force-dynamic";

// Next.js 16: searchParams는 Promise
interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

// 날짜를 YYYY-MM-DD 형식으로 변환하는 헬퍼
function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export default async function AdminSolutionsPage({ searchParams }: PageProps) {
  // 세션 조회 — EDITOR 권한·소유 필터링에 사용
  const session = await auth();

  // EDITOR는 본인 등록 + 담당 팀 솔루션만 노출 (SUPERADMIN/ADMIN은 전체)
  const ownerFilter: Prisma.SolutionWhereInput =
    session?.user?.role === "EDITOR" && session.user.id
      ? {
          OR: [
            { createdById: session.user.id },
            { team: { some: { adminUserId: session.user.id } } },
          ],
        }
      : {};

  // searchParams await (Next.js 16 async 패턴)
  const rawParams = await searchParams;
  const { q, tags, page } = parseListQuery(rawParams);

  // category 파라미터 추출 — slug 문자열 또는 null
  const categoryParam = rawParams["category"];
  const category = typeof categoryParam === "string" && categoryParam.trim()
    ? categoryParam.trim()
    : null;

  // 카테고리 목록 조회 (sortOrder asc)
  const categories = await prisma.category.findMany({
    orderBy: { sortOrder: "asc" },
    select: { slug: true, name: true },
  });

  // 어드민: published 필터 없이 전체 조회 (단 EDITOR는 본인 등록분만)
  const where: Prisma.SolutionWhereInput = {
    ...ownerFilter,
    AND: [
      // 검색어: title 또는 summary에 ILIKE 매칭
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
      // 태그 필터: 모든 선택 태그를 포함하는 항목만
      ...(tags.length > 0 ? [{ tags: { hasEvery: tags } }] : []),
      // 카테고리 필터: category slug 매칭
      ...(category ? [{ category: { slug: category } }] : []),
    ],
  };

  // 정렬은 createdAt desc 고정
  const orderBy = { createdAt: "desc" as const };

  // 목록 + 전체 건수 트랜잭션으로 동시 조회 — category join 포함
  const [solutions, total] = await prisma.$transaction([
    prisma.solution.findMany({
      where,
      orderBy,
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        slug: true,
        title: true,
        thumbnailUrl: true,
        published: true,
        createdAt: true,
        // EDITOR 편집 판별용 — 등록자 + 담당 팀원
        createdById: true,
        team: { select: { adminUserId: true } },
        category: {
          select: { name: true, slug: true },
        },
      },
    }),
    prisma.solution.count({ where }),
  ]);

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  // TagFilter용: 솔루션의 태그 집계 (EDITOR는 본인 등록분만 기준)
  // 사용 빈도 desc로 정렬 — TagFilter가 상위 N개만 노출
  const tagAgg = await prisma.solution.findMany({
    where: ownerFilter,
    select: { tags: true },
  });
  const tagCounts = new Map<string, number>();
  for (const s of tagAgg) {
    for (const t of s.tags) tagCounts.set(t, (tagCounts.get(t) ?? 0) + 1);
  }
  const allTags = Array.from(tagCounts.entries())
    .sort(([a, ca], [b, cb]) => cb - ca || a.localeCompare(b))
    .map(([tag]) => tag);

  // Pagination에 전달할 query 파라미터 (q, tags, category 보존)
  const paginationQuery: Record<string, string> = {};
  if (q) paginationQuery.q = q;
  if (tags.length > 0) paginationQuery.tags = tags.join(",");
  if (category) paginationQuery.category = category;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-12">
      {/* 상단 네비게이션 — 관리자 대시보드로 */}
      <div className="mb-6">
        <Link
          href="/admin"
          className="text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          ← 관리 대시보드
        </Link>
      </div>

      {/* 헤더 영역 */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-foreground">프로젝트 관리</h1>
        <Button asChild>
          <Link href="/admin/solutions/new">새 프로젝트</Link>
        </Button>
      </div>

      {/* 검색바 */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchBar
          initialQ={q}
          action="/admin/solutions"
          initialTags={tags.join(",")}
          category={category}
        />
      </div>

      {/* 카테고리 필터 */}
      {categories.length > 0 && (
        <div className="mb-4">
          <CategoryFilter
            categories={categories}
            selected={category}
            baseUrl="/admin/solutions"
            query={{ q: q || undefined, tags: tags.length > 0 ? tags.join(",") : undefined }}
          />
        </div>
      )}

      {/* 태그 필터 */}
      {allTags.length > 0 && (
        <div className="mb-6">
          <TagFilter
            allTags={allTags}
            selectedTags={tags}
            baseUrl="/admin/solutions"
            q={q}
            category={category}
          />
        </div>
      )}

      {solutions.length === 0 ? (
        // 빈 상태 — 중앙 정렬 메시지 (검색/필터 적용 시에만 초기화 링크 노출)
        <div className="flex flex-col items-center justify-center gap-4 py-24 text-center">
          <p className="text-muted-foreground">
            {q || tags.length > 0
              ? "검색 결과가 없습니다."
              : "등록된 프로젝트가 없습니다."}
          </p>
          {(q || tags.length > 0) && (
            <Link
              href="/admin/solutions"
              className="text-sm text-indigo-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 rounded"
            >
              필터 초기화
            </Link>
          )}
        </div>
      ) : (
        <>
          {/* 솔루션 목록 테이블 */}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[60px]">썸네일</TableHead>
                <TableHead>제목</TableHead>
                <TableHead>슬러그</TableHead>
                <TableHead className="w-[120px]">카테고리</TableHead>
                <TableHead className="w-[80px]">공개</TableHead>
                <TableHead className="w-[120px]">생성일</TableHead>
                <TableHead className="w-[160px] text-right">액션</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {solutions.map((solution) => (
                <TableRow key={solution.id}>
                  {/* 썸네일 미리보기 */}
                  <TableCell>
                    {solution.thumbnailUrl ? (
                      <div className="relative w-10 h-10 rounded overflow-hidden border border-border bg-muted">
                        <Image
                          src={withBase(solution.thumbnailUrl)}
                          alt={`${solution.title} 썸네일`}
                          fill
                          className="object-cover"
                          sizes="40px"
                        />
                      </div>
                    ) : (
                      <div
                        className="w-10 h-10 rounded border border-border bg-muted flex items-center justify-center"
                        aria-label="썸네일 없음"
                      >
                        <span className="text-xs text-muted-foreground">—</span>
                      </div>
                    )}
                  </TableCell>

                  {/* 제목 */}
                  <TableCell className="font-medium text-foreground max-w-[200px] truncate">
                    {solution.title}
                  </TableCell>

                  {/* 슬러그 */}
                  <TableCell className="text-muted-foreground font-mono text-xs">
                    {solution.slug}
                  </TableCell>

                  {/* 카테고리 */}
                  <TableCell className="text-muted-foreground text-xs">
                    {solution.category ? (
                      <Badge variant="outline" className="text-xs">
                        {solution.category.name}
                      </Badge>
                    ) : (
                      <span className="text-slate-400 dark:text-slate-600">—</span>
                    )}
                  </TableCell>

                  {/* 공개 여부 배지 */}
                  <TableCell>
                    <Badge variant={solution.published ? "default" : "secondary"}>
                      {solution.published ? "Yes" : "No"}
                    </Badge>
                  </TableCell>

                  {/* 생성일 */}
                  <TableCell className="text-muted-foreground text-xs">
                    {formatDate(solution.createdAt)}
                  </TableCell>

                  {/* 편집/삭제 액션 */}
                  <TableCell className="text-right">
                    {(() => {
                      // EDITOR는 자기 등록 + 담당 팀 솔루션만 편집/삭제 가능
                      const editable = canEditSolution(
                        session,
                        solution.createdById,
                        solution.team.map((t) => t.adminUserId)
                      );
                      return (
                        <div className="flex items-center justify-end gap-2">
                          {editable ? (
                            <Button variant="outline" size="sm" asChild>
                              <Link href={`/admin/solutions/${solution.slug}/edit`}>
                                편집
                              </Link>
                            </Button>
                          ) : (
                            <Button
                              variant="outline"
                              size="sm"
                              disabled
                              title="등록자만 편집할 수 있습니다."
                            >
                              편집
                            </Button>
                          )}
                          <DeleteSolutionButton
                            slug={solution.slug}
                            title={solution.title}
                            disabled={!editable}
                          />
                        </div>
                      );
                    })()}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          {/* 페이지네이션 */}
          <div className="mt-6">
            <Pagination
              page={page}
              pageCount={pageCount}
              baseUrl="/admin/solutions"
              query={paginationQuery}
            />
          </div>
        </>
      )}
    </div>
  );
}
