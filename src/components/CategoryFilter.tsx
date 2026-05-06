// 카테고리 필터 컴포넌트 — 서버 컴포넌트
// 카테고리 칩 목록, 클릭 시 URL query string에 category 토글
import Link from "next/link";
import { cn } from "@/lib/utils";

interface CategoryFilterProps {
  /** 전체 카테고리 목록 */
  categories: { slug: string; name: string }[];
  /** 현재 선택된 카테고리 slug (null = 전체) */
  selected: string | null;
  /** 기본 URL (예: "/" 또는 "/admin/solutions") */
  baseUrl: string;
  /** 보존할 기타 쿼리 파라미터 */
  query: {
    q?: string;
    tags?: string;
    sort?: "recent" | "name";
  };
}

/**
 * URL 파라미터를 조합하는 헬퍼.
 * category, q, tags, sort를 받아 `?category=...&q=...&tags=...&sort=...&page=1` 형태의 query string 반환.
 */
function buildUrl(
  baseUrl: string,
  categorySlug: string | null,
  query: { q?: string; tags?: string; sort?: "recent" | "name" }
): string {
  const params = new URLSearchParams();
  // 카테고리: null이면 파라미터 생략 (전체)
  if (categorySlug) params.set("category", categorySlug);
  // 기타 파라미터 보존
  if (query.q) params.set("q", query.q);
  if (query.tags) params.set("tags", query.tags);
  // sort=recent 은 기본값이므로 name일 때만 포함
  if (query.sort && query.sort !== "recent") params.set("sort", query.sort);
  // 카테고리 변경 시 항상 1페이지로 리셋
  params.set("page", "1");
  const qs = params.toString();
  return qs ? `${baseUrl}?${qs}` : baseUrl;
}

export function CategoryFilter({
  categories,
  selected,
  baseUrl,
  query,
}: CategoryFilterProps) {
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="카테고리 필터">
      {/* 전체 칩 — category 파라미터 없는 URL */}
      <Link
        href={buildUrl(baseUrl, null, query)}
        aria-pressed={selected === null}
        aria-label="전체 카테고리"
        className={cn(
          "inline-flex items-center px-3 py-1 rounded-full text-xs font-medium transition-colors",
          selected === null
            ? "bg-indigo-600 text-white border border-indigo-600 hover:bg-indigo-700"
            : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700"
        )}
      >
        전체
      </Link>

      {/* 개별 카테고리 칩 */}
      {categories.map((cat) => {
        const isSelected = selected === cat.slug;

        // 선택된 카테고리 재클릭 → 전체로 복귀 (파라미터 제거)
        const nextCategory = isSelected ? null : cat.slug;
        const href = buildUrl(baseUrl, nextCategory, query);

        return (
          <Link
            key={cat.slug}
            href={href}
            aria-pressed={isSelected}
            aria-label={
              isSelected
                ? `${cat.name} 카테고리 필터 해제`
                : `${cat.name} 카테고리 필터 적용`
            }
            className={cn(
              "inline-flex items-center px-3 py-1 rounded-full text-xs font-medium transition-colors",
              // 선택 상태: indigo — ADR-0008/0013 브랜드 일관성
              isSelected
                ? "bg-indigo-600 text-white border border-indigo-600 hover:bg-indigo-700"
                : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700"
            )}
          >
            {cat.name}
          </Link>
        );
      })}
    </div>
  );
}
