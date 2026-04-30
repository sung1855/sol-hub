// 홈 페이지 — 솔루션 카드 그리드 (서버 컴포넌트)
// 검색(q), 태그 필터(tags), 페이지네이션(page) URL 파라미터 지원
import { Inbox } from "lucide-react";
import Link from "next/link";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { parseListQuery, PAGE_SIZE } from "@/lib/listQuery";
import { SolutionCard } from "@/components/SolutionCard";
import { SearchBar } from "@/components/SearchBar";
import { SortSelect } from "@/components/SortSelect";
import { TagFilter } from "@/components/TagFilter";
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
  const { q, tags, page, sort } = parseListQuery(rawParams);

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
    ],
  };

  // sort 값에 따른 orderBy 매핑: recent → createdAt desc, name → title asc
  const orderBy =
    sort === "name"
      ? { title: "asc" as const }
      : { createdAt: "desc" as const };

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

  // TagFilter용: 공개된 모든 솔루션의 태그 합집합 집계
  const tagAgg = await prisma.solution.findMany({
    where: { published: true },
    select: { tags: true },
  });
  const allTags = Array.from(new Set(tagAgg.flatMap((s) => s.tags))).sort();

  // Pagination에 전달할 query 파라미터 (q, tags, sort 보존)
  const paginationQuery: Record<string, string> = {};
  if (q) paginationQuery.q = q;
  if (tags.length > 0) paginationQuery.tags = tags.join(",");
  // sort=recent 은 기본값이므로 name일 때만 포함
  if (sort === "name") paginationQuery.sort = sort;

  // 검색/필터 적용 여부
  const hasFilter = q.length > 0 || tags.length > 0;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-12">
      {/* 히어로 섹션 */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-50">솔루션</h1>
        <p className="mt-2 text-base text-slate-500 dark:text-slate-400">
          다양한 웹 프로젝트 솔루션을 한 자리에서 확인하세요.
        </p>
      </div>

      {/* 검색바 + 정렬 셀렉터 */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchBar
          initialQ={q}
          action="/"
          initialTags={tags.join(",")}
          sort={sort}
        />
        <SortSelect
          initial={sort}
          baseUrl="/"
          q={q}
          tags={tags.join(",")}
        />
      </div>

      {/* 태그 필터 */}
      {allTags.length > 0 && (
        <div className="mb-6">
          <TagFilter
            allTags={allTags}
            selectedTags={tags}
            baseUrl="/"
            q={q}
            sort={sort}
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
