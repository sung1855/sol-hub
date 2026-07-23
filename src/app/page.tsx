// 홈 페이지 — 솔루션 카드 그리드 (서버 컴포넌트)
// 검색(q), 태그 필터(tags), 카테고리 필터(category), 페이지네이션(page) URL 파라미터 지원
import { Inbox } from "lucide-react";
import Link from "next/link";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { parseListQuery, PAGE_SIZE } from "@/lib/listQuery";
import { SolutionCard } from "@/components/SolutionCard";
import { SearchBar } from "@/components/SearchBar";
import { TagFilter } from "@/components/TagFilter";
import { CategoryFilter } from "@/components/CategoryFilter";
import { Pagination } from "@/components/Pagination";
import { SortControl, SORT_OPTIONS, type SortValue } from "@/components/SortControl";

// M1: 매 요청마다 최신 데이터 제공 — 캐싱 전략은 별도 ADR로 결정
export const dynamic = "force-dynamic";

// Next.js 16: searchParams는 Promise
interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function Home({ searchParams }: PageProps) {
  // searchParams await (Next.js 16 async 패턴)
  const rawParams = await searchParams;
  const { q, tags, page } = parseListQuery(rawParams);

  // category 파라미터 추출 — slug 문자열 또는 null
  const categoryParam = rawParams["category"];
  const category = typeof categoryParam === "string" && categoryParam.trim()
    ? categoryParam.trim()
    : null;

  // 정렬 기준 파싱 — latest(기본) / rating / comments
  const sortParam = rawParams["sort"];
  const sort: SortValue =
    typeof sortParam === "string" &&
    SORT_OPTIONS.some((o) => o.value === sortParam)
      ? (sortParam as SortValue)
      : "latest";

  // 카테고리 목록 조회 (sortOrder asc)
  const categories = await prisma.category.findMany({
    orderBy: { sortOrder: "asc" },
    select: { slug: true, name: true },
  });

  // published 솔루션 필터 조건 구성
  const where: Prisma.SolutionWhereInput = {
    published: true,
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

  // 평점순(평균 점수)은 Prisma orderBy로 직접 정렬 불가 → 매칭 솔루션 전체의 정렬키를
  // 집계해 메모리에서 정렬 후 페이징한다. (해커톤 규모: 솔루션 수십 개라 비용 미미)
  const baseList = await prisma.solution.findMany({
    where,
    select: { id: true, createdAt: true },
  });
  const allIds = baseList.map((s) => s.id);

  // 평균 별점 + 댓글 수 집계 — 매칭 전체 기준 (ADR-0020)
  const ratingBySolution = new Map<string, { average: number; count: number }>();
  const commentBySolution = new Map<string, number>();
  if (allIds.length > 0) {
    const [ratingGroups, commentGroups] = await Promise.all([
      prisma.solutionRating.groupBy({
        by: ["solutionId"],
        where: { solutionId: { in: allIds } },
        _avg: { score: true },
        _count: true,
      }),
      prisma.solutionComment.groupBy({
        by: ["solutionId"],
        where: { solutionId: { in: allIds } },
        _count: true,
      }),
    ]);
    for (const g of ratingGroups) {
      ratingBySolution.set(g.solutionId, {
        average: g._avg.score ?? 0,
        count: g._count,
      });
    }
    for (const g of commentGroups) {
      commentBySolution.set(g.solutionId, g._count);
    }
  }

  // 정렬 — 평점순/댓글순은 동점 시 최신순으로 tie-break
  const sortedRefs = baseList
    .map((s) => ({
      id: s.id,
      created: s.createdAt.getTime(),
      avg: ratingBySolution.get(s.id)?.average ?? 0,
      rcount: ratingBySolution.get(s.id)?.count ?? 0,
      ccount: commentBySolution.get(s.id) ?? 0,
    }))
    .sort((a, b) => {
      if (sort === "rating")
        return b.avg - a.avg || b.rcount - a.rcount || b.created - a.created;
      if (sort === "comments")
        return b.ccount - a.ccount || b.created - a.created;
      return b.created - a.created; // latest
    });

  const total = sortedRefs.length;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  // 현재 페이지 슬라이스 → 카드 데이터 조회 (정렬 순서 보존)
  const pageRefs = sortedRefs.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const pageIds = pageRefs.map((s) => s.id);
  const itemsRaw =
    pageIds.length > 0
      ? await prisma.solution.findMany({
          where: { id: { in: pageIds } },
          select: {
            id: true,
            slug: true,
            title: true,
            summary: true,
            thumbnailUrl: true,
            tags: true,
            createdAt: true,
          },
        })
      : [];
  const itemsById = new Map(itemsRaw.map((s) => [s.id, s]));
  const cards = pageRefs.flatMap((ref) => {
    const it = itemsById.get(ref.id);
    if (!it) return [];
    return [
      {
        slug: it.slug,
        title: it.title,
        summary: it.summary,
        thumbnailUrl: it.thumbnailUrl,
        tags: it.tags,
        averageRating: ref.rcount > 0 ? ref.avg : null,
        ratingCount: ref.rcount,
        commentCount: ref.ccount,
        createdAt: it.createdAt,
      },
    ];
  });

  // TagFilter용: 공개된 모든 솔루션의 태그 집계
  // 사용 빈도 desc로 정렬 — TagFilter가 상위 N개만 노출하므로 인기 태그 우선
  const tagAgg = await prisma.solution.findMany({
    where: { published: true },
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
  if (sort !== "latest") paginationQuery.sort = sort;

  // 검색/필터 적용 여부
  const hasFilter = q.length > 0 || tags.length > 0 || category !== null;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-12">
      {/* 히어로 섹션 */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-50">프로젝트</h1>
        <p className="mt-2 text-base text-slate-500 dark:text-slate-400">
          해커톤 출품 프로젝트를 한 자리에서 확인하세요.
        </p>
      </div>

      {/* 검색바 */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchBar
          initialQ={q}
          action="/"
          initialTags={tags.join(",")}
          category={category}
        />
      </div>

      {/* 카테고리 필터 — SearchBar 아래, TagFilter 위 */}
      {categories.length > 0 && (
        <div className="mb-4">
          <CategoryFilter
            categories={categories}
            selected={category}
            baseUrl="/"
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
            baseUrl="/"
            q={q}
            category={category}
          />
        </div>
      )}

      {/* 빈 상태 — DESIGN_SYSTEM §6.2 empty + §6.4 다크 변형 */}
      {cards.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 border border-dashed border-slate-300 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-900">
          <Inbox size={48} className="text-slate-300 dark:text-slate-600 mb-4" aria-hidden="true" />
          {hasFilter ? (
            <>
              <p className="text-base text-slate-500 dark:text-slate-400">검색 결과가 없습니다.</p>
              <Link
                href="/"
                className="mt-3 text-sm text-indigo-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 rounded"
              >
                필터 초기화
              </Link>
            </>
          ) : (
            <>
              <p className="text-base text-slate-500 dark:text-slate-400">표시할 프로젝트가 없습니다.</p>
              <p className="mt-1 text-sm text-slate-400 dark:text-slate-500">
                관리자 페이지에서 첫 프로젝트를 추가해보세요.
              </p>
            </>
          )}
        </div>
      ) : (
        <>
          {/* 총 건수 + 정렬 기준 */}
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm text-muted-foreground">총 {total}건</span>
            <SortControl
              current={sort}
              baseUrl="/"
              query={{
                q: q || undefined,
                tags: tags.length > 0 ? tags.join(",") : undefined,
                category: category || undefined,
              }}
            />
          </div>

          {/* 카드 그리드 — DESIGN_SYSTEM §4.3 반응형 */}
          <ul
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 mb-10"
            aria-label="프로젝트 목록"
          >
            {cards.map((solution) => (
              <li key={solution.slug}>
                <SolutionCard solution={solution} />
              </li>
            ))}
          </ul>

          {/* 페이지네이션 */}
          <Pagination
            page={page}
            pageCount={pageCount}
            baseUrl="/"
            query={paginationQuery}
          />
        </>
      )}
    </div>
  );
}
