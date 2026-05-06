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

  // 정렬은 createdAt desc 고정
  const orderBy = { createdAt: "desc" as const };

  // 목록 + 전체 건수 트랜잭션으로 동시 조회
  const [items, total] = await prisma.$transaction([
    prisma.solution.findMany({
      where,
      orderBy,
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        slug: true,
        title: true,
        summary: true,
        thumbnailUrl: true,
        tags: true,
      },
    }),
    prisma.solution.count({ where }),
  ]);

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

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

  // 검색/필터 적용 여부
  const hasFilter = q.length > 0 || tags.length > 0 || category !== null;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-12">
      {/* 히어로 섹션 */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-50">솔루션</h1>
        <p className="mt-2 text-base text-slate-500 dark:text-slate-400">
          다양한 웹 프로젝트 솔루션을 한 자리에서 확인하세요.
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
      {items.length === 0 ? (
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
              <p className="text-base text-slate-500 dark:text-slate-400">표시할 솔루션이 없습니다.</p>
              <p className="mt-1 text-sm text-slate-400 dark:text-slate-500">
                관리자 페이지에서 첫 솔루션을 추가해보세요.
              </p>
            </>
          )}
        </div>
      ) : (
        <>
          {/* 카드 그리드 — DESIGN_SYSTEM §4.3 반응형 */}
          <ul
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 mb-10"
            aria-label="솔루션 목록"
          >
            {items.map((solution) => (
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
