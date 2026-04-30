"use client";

// 정렬 셀렉터 — 클라이언트 컴포넌트
// GET form 안에 <select>를 두어 onChange 시 자동 submit
// q, tags, sort 상태를 URL에 보존

import type { SortOption } from "@/lib/listQuery";

interface SortSelectProps {
  /** 현재 정렬 값 */
  initial: SortOption;
  /** form action 대상 URL (예: "/" 또는 "/admin/solutions") */
  baseUrl: string;
  /** 현재 검색어 — sort 변경 시 보존 */
  q: string;
  /** 현재 선택된 태그 문자열 (콤마 구분) — sort 변경 시 보존 */
  tags: string;
}

/**
 * 정렬 옵션 셀렉터.
 * onChange 시 form.requestSubmit() 으로 자동 제출.
 * page=1 hidden field로 정렬 변경 시 항상 1페이지로 리셋.
 */
export function SortSelect({ initial, baseUrl, q, tags }: SortSelectProps) {
  return (
    <form method="get" action={baseUrl} className="flex items-center gap-2">
      {/* 정렬 변경 시 1페이지로 리셋 */}
      <input type="hidden" name="page" value="1" />
      {/* 검색어 보존 */}
      {q && <input type="hidden" name="q" value={q} />}
      {/* 태그 필터 보존 */}
      {tags && <input type="hidden" name="tags" value={tags} />}

      <label
        htmlFor="sort-select"
        className="text-sm text-slate-500 dark:text-slate-400 shrink-0"
      >
        정렬
      </label>
      <select
        id="sort-select"
        name="sort"
        defaultValue={initial}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
        className="text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:ring-offset-1 cursor-pointer"
        aria-label="정렬 순서 선택"
      >
        <option value="recent">최신순</option>
        <option value="name">이름순</option>
      </select>
    </form>
  );
}
