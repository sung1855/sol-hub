// src/components/SortControl.tsx
// 정렬 기준 칩 — 서버 컴포넌트. q/tags/category 보존, 변경 시 page=1 리셋.
import Link from "next/link";

export const SORT_OPTIONS = [
  { value: "latest", label: "최신순" },
  { value: "rating", label: "평점순" },
  { value: "comments", label: "댓글순" },
] as const;

export type SortValue = (typeof SORT_OPTIONS)[number]["value"];

interface Props {
  /** 현재 정렬 값 */
  current: SortValue;
  /** 기본 URL (예: "/") */
  baseUrl: string;
  /** 보존할 필터 파라미터 */
  query: { q?: string; tags?: string; category?: string };
}

export function SortControl({ current, baseUrl, query }: Props) {
  function href(sort: SortValue): string {
    const params = new URLSearchParams();
    if (query.q) params.set("q", query.q);
    if (query.tags) params.set("tags", query.tags);
    if (query.category) params.set("category", query.category);
    // 기본값(latest)은 URL에 남기지 않음
    if (sort !== "latest") params.set("sort", sort);
    params.set("page", "1");
    const qs = params.toString();
    return `${baseUrl}${qs ? `?${qs}` : ""}`;
  }

  return (
    <div className="flex items-center gap-1.5" role="group" aria-label="정렬 기준">
      <span className="mr-1 text-sm text-muted-foreground shrink-0">정렬</span>
      {SORT_OPTIONS.map((o) => {
        const active = current === o.value;
        return (
          <Link
            key={o.value}
            href={href(o.value)}
            aria-current={active ? "true" : undefined}
            className={
              active
                ? "rounded-full bg-indigo-600 px-3 py-1 text-sm font-medium text-white"
                : "rounded-full border border-slate-300 bg-card px-3 py-1 text-sm text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-900/40 transition-colors"
            }
          >
            {o.label}
          </Link>
        );
      })}
    </div>
  );
}
