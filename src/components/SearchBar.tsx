// 검색바 컴포넌트 — 서버 컴포넌트 (GET form, 향후 client 확장 여지)
// form submit(엔터 또는 버튼)으로 URL query string 동기화
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";

interface SearchBarProps {
  /** 현재 검색어 (URL에서 파싱된 값) */
  initialQ: string;
  /** form 제출 대상 URL (예: "/" 또는 "/admin/solutions") */
  action: string;
  /** 현재 선택된 태그 문자열 (콤마 구분) — 검색 시 보존 */
  initialTags?: string;
  /** 현재 정렬 옵션 — 검색 시 보존 */
  sort?: "recent" | "name";
  /** 현재 선택된 카테고리 slug — 검색 시 보존 */
  category?: string | null;
}

/**
 * GET method form — 제출 시 브라우저가 action URL에 query string 자동 조합.
 * page=1 hidden field로 새 검색마다 1페이지로 리셋.
 * tags hidden field로 기존 태그 필터 보존.
 */
export function SearchBar({ initialQ, action, initialTags = "", sort, category }: SearchBarProps) {
  return (
    <form method="get" action={action} role="search" className="flex gap-2 w-full max-w-xl">
      {/* 새 검색 시 항상 1페이지로 리셋 */}
      <input type="hidden" name="page" value="1" />
      {/* 검색바 변경 시 기존 태그 필터 보존 */}
      {initialTags && <input type="hidden" name="tags" value={initialTags} />}
      {/* 정렬 옵션 보존 — recent(기본)는 생략해도 동일하지만 명시적으로 전달 */}
      {sort && <input type="hidden" name="sort" value={sort} />}
      {/* 카테고리 보존 — 검색 시 현재 카테고리 필터 유지 */}
      {category && <input type="hidden" name="category" value={category} />}

      <div className="relative flex-1">
        {/* 검색 아이콘 */}
        <Search
          size={16}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
          aria-hidden="true"
        />
        <Input
          type="search"
          name="q"
          defaultValue={initialQ}
          placeholder="솔루션 검색..."
          className="pl-9"
          aria-label="솔루션 검색"
        />
      </div>

      <button
        type="submit"
        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 transition-colors"
        aria-label="검색 실행"
      >
        검색
      </button>
    </form>
  );
}
