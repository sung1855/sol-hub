// 태그 필터 컴포넌트 — 서버 컴포넌트
// 태그 칩 목록, 클릭 시 URL query string에 tags 토글
import Link from "next/link";
import { cn } from "@/lib/utils";

interface TagFilterProps {
  /** DB에서 집계된 모든 태그 목록 */
  allTags: string[];
  /** 현재 선택된 태그 목록 */
  selectedTags: string[];
  /** 기본 URL (예: "/" 또는 "/admin/solutions") */
  baseUrl: string;
  /** 현재 검색어 — 태그 변경 시 보존 */
  q: string;
  /** 현재 정렬 옵션 — 태그 변경 시 보존 */
  sort?: "recent" | "name";
  /** 현재 선택된 카테고리 slug — 태그 변경 시 보존 */
  category?: string | null;
}

/**
 * URL 파라미터를 조합하는 헬퍼.
 * q, tags, sort, category를 받아 `?q=...&tags=...&sort=...&category=...&page=1` 형태의 query string 반환.
 */
function buildUrl(
  baseUrl: string,
  q: string,
  tags: string[],
  sort?: "recent" | "name",
  category?: string | null
): string {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (tags.length > 0) params.set("tags", tags.join(","));
  // sort=recent 은 기본값이므로 생략 가능하지만, name일 때는 반드시 포함
  if (sort && sort !== "recent") params.set("sort", sort);
  // 카테고리 보존 — 태그 변경 시 현재 카테고리 필터 유지
  if (category) params.set("category", category);
  params.set("page", "1");
  const qs = params.toString();
  return qs ? `${baseUrl}?${qs}` : baseUrl;
}

export function TagFilter({ allTags, selectedTags, baseUrl, q, sort, category }: TagFilterProps) {
  // 태그가 없으면 렌더하지 않음
  if (allTags.length === 0) return null;

  const hasSelection = selectedTags.length > 0;

  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="태그 필터">
      {/* 필터 초기화 링크 — 태그 선택 시에만 표시 */}
      {hasSelection && (
        <Link
          href={buildUrl(baseUrl, q, [], sort, category)}
          className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium border border-slate-300 dark:border-slate-600 text-slate-500 dark:text-slate-400 hover:border-slate-400 dark:hover:border-slate-500 hover:text-slate-700 dark:hover:text-slate-300 transition-colors"
          aria-label="모든 태그 필터 초기화"
        >
          초기화
        </Link>
      )}

      {allTags.map((tag) => {
        const isSelected = selectedTags.includes(tag);

        // 선택된 태그를 클릭하면 해제, 미선택 태그를 클릭하면 추가
        const nextTags = isSelected
          ? selectedTags.filter((t) => t !== tag)
          : [...selectedTags, tag];

        const href = buildUrl(baseUrl, q, nextTags, sort, category);

        return (
          <Link
            key={tag}
            href={href}
            aria-pressed={isSelected}
            aria-label={isSelected ? `${tag} 태그 필터 해제` : `${tag} 태그 필터 추가`}
            className={cn(
              "inline-flex items-center px-3 py-1 rounded-full text-xs font-medium transition-colors",
              // 선택 상태: indigo bg — DESIGN_SYSTEM primary 색상
              // 선택 상태: indigo — 라이트·다크 동일 (ADR-0013 브랜드 일관성)
              isSelected
                ? "bg-indigo-600 text-white border border-indigo-600 hover:bg-indigo-700"
                // 미선택 — 다크 변형 추가
                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 hover:text-slate-800 dark:hover:text-slate-200"
            )}
          >
            {tag}
          </Link>
        );
      })}
    </div>
  );
}
