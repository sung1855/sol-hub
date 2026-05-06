// 태그 필터 컴포넌트 — 서버 컴포넌트
// 태그 칩 목록, 클릭 시 URL query string에 tags 토글
// 화면 노출은 상위 N개로 제한(혼잡 방지). 선택된 태그는 N 밖이라도 항상 노출(해제 보장).
import Link from "next/link";
import { cn } from "@/lib/utils";

/** 화면에 노출할 태그 최대 수. 선택된 태그는 이 한도와 무관하게 항상 표시. */
const MAX_VISIBLE_TAGS = 12;

interface TagFilterProps {
  /** DB에서 집계된 모든 태그 목록 (usage desc 정렬 권장) */
  allTags: string[];
  /** 현재 선택된 태그 목록 */
  selectedTags: string[];
  /** 기본 URL (예: "/" 또는 "/admin/solutions") */
  baseUrl: string;
  /** 현재 검색어 — 태그 변경 시 보존 */
  q: string;
  /** 현재 선택된 카테고리 slug — 태그 변경 시 보존 */
  category?: string | null;
}

/**
 * URL 파라미터를 조합하는 헬퍼.
 * q, tags, category를 받아 `?q=...&tags=...&category=...&page=1` 형태의 query string 반환.
 */
function buildUrl(
  baseUrl: string,
  q: string,
  tags: string[],
  category?: string | null
): string {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (tags.length > 0) params.set("tags", tags.join(","));
  // 카테고리 보존 — 태그 변경 시 현재 카테고리 필터 유지
  if (category) params.set("category", category);
  params.set("page", "1");
  const qs = params.toString();
  return qs ? `${baseUrl}?${qs}` : baseUrl;
}

export function TagFilter({ allTags, selectedTags, baseUrl, q, category }: TagFilterProps) {
  // 태그가 없으면 렌더하지 않음
  if (allTags.length === 0) return null;

  const hasSelection = selectedTags.length > 0;

  // 노출 태그: 상위 MAX_VISIBLE_TAGS 개 + 선택된 태그(범위 밖이라도 항상 포함)
  // 선택된 태그가 노출되어야 사용자가 해제 가능. Set으로 중복 제거 후 배열화.
  const visibleSet = new Set<string>(allTags.slice(0, MAX_VISIBLE_TAGS));
  selectedTags.forEach((t) => visibleSet.add(t));
  // 원래 순서 보존 — allTags 순서를 따름
  const visibleTags = allTags.filter((t) => visibleSet.has(t));
  const hiddenCount = allTags.length - visibleTags.length;

  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="태그 필터">
      {/* "태그" 라벨 — 카테고리와 시각적으로 분리 */}
      <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mr-1">
        태그
      </span>

      {/* 필터 초기화 링크 — 태그 선택 시에만 표시 */}
      {hasSelection && (
        <Link
          href={buildUrl(baseUrl, q, [], category)}
          className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium border border-slate-300 dark:border-slate-600 text-slate-500 dark:text-slate-400 hover:border-slate-400 dark:hover:border-slate-500 hover:text-slate-700 dark:hover:text-slate-300 transition-colors"
          aria-label="모든 태그 필터 초기화"
        >
          초기화
        </Link>
      )}

      {visibleTags.map((tag) => {
        const isSelected = selectedTags.includes(tag);

        // 선택된 태그를 클릭하면 해제, 미선택 태그를 클릭하면 추가
        const nextTags = isSelected
          ? selectedTags.filter((t) => t !== tag)
          : [...selectedTags, tag];

        const href = buildUrl(baseUrl, q, nextTags, category);

        return (
          <Link
            key={tag}
            href={href}
            aria-pressed={isSelected}
            aria-label={isSelected ? `${tag} 태그 필터 해제` : `${tag} 태그 필터 추가`}
            className={cn(
              "inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium transition-colors",
              // 카테고리(indigo, 채움)와 시각적으로 분리: 태그는 emerald + 작은 패딩 + outlined
              isSelected
                ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-500 dark:border-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/40"
                : "bg-transparent text-slate-600 dark:text-slate-400 border border-dashed border-slate-300 dark:border-slate-600 hover:border-emerald-400 dark:hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-300"
            )}
          >
            #{tag}
          </Link>
        );
      })}

      {/* 숨겨진 태그 수 안내 — 12개 이상일 때만 */}
      {hiddenCount > 0 && (
        <span
          className="text-xs text-slate-400 dark:text-slate-500"
          aria-label={`태그 ${hiddenCount}개가 더 있지만 화면 단순화를 위해 숨김`}
        >
          +{hiddenCount}개
        </span>
      )}
    </div>
  );
}
