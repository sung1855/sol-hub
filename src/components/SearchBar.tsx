"use client";

// 검색바 컴포넌트 — 클라이언트 컴포넌트
// debounce 자동 navigate + 폼 submit(엔터) 즉시 navigate 지원
// JS off 환경에서는 <form method="get"> 폴백 동작
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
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
  /** debounce 대기 시간(ms). 0이면 debounce 비활성. 기본 300. */
  debounceMs?: number;
}

/**
 * 검색어 입력 후 debounceMs(기본 300ms) 대기 → router.replace로 URL 갱신 (히스토리 최소화).
 * 폼 submit(엔터/버튼) 시 debounce 우회 → 즉시 router.push.
 * tags / sort / category / page 파라미터 보존.
 * 노스크립트 환경: <form action method=get> 폴백으로 기존 동작 유지.
 */
export function SearchBar({
  initialQ,
  action,
  initialTags = "",
  sort,
  category,
  debounceMs = 300,
}: SearchBarProps) {
  // 검색어 controlled state
  const [value, setValue] = useState(initialQ);
  const router = useRouter();
  // debounce 타이머 참조
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // 이전 initialQ 추적 (뒤로가기 등 외부 변경 감지용)
  const initialRef = useRef(initialQ);

  // initialQ가 외부에서 바뀌면 input value 동기화 (뒤로가기/앞으로가기)
  useEffect(() => {
    if (initialRef.current !== initialQ) {
      initialRef.current = initialQ;
      setValue(initialQ);
    }
  }, [initialQ]);

  // value 변경 → debounce → router.replace
  useEffect(() => {
    // debounce 비활성 시 skip
    if (debounceMs <= 0) return;
    // 초기 마운트 또는 외부 동기화로 인한 동일값이면 navigate skip
    if (value === initialRef.current) return;

    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      const params = buildParams(value, initialTags, sort, category);
      const qs = params.toString();
      // replace: 글자 하나마다 히스토리 쌓지 않도록
      router.replace(`${action}${qs ? `?${qs}` : ""}`);
    }, debounceMs);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, debounceMs, action, initialTags, sort, category]);

  // 폼 submit(엔터 또는 검색 버튼) — debounce 타이머 취소 후 즉시 push
  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (timerRef.current) clearTimeout(timerRef.current);
    const params = buildParams(value, initialTags, sort, category);
    const qs = params.toString();
    // push: 명시적 submit은 히스토리 엔트리 추가
    router.push(`${action}${qs ? `?${qs}` : ""}`);
  }

  return (
    <form
      method="get"
      action={action}
      onSubmit={handleSubmit}
      role="search"
      className="flex gap-2 w-full max-w-xl"
    >
      {/* 노스크립트 폴백: 새 검색 시 항상 1페이지로 리셋 */}
      <input type="hidden" name="page" value="1" />
      {/* 노스크립트 폴백: 검색 시 기존 태그 필터 보존 */}
      {initialTags && <input type="hidden" name="tags" value={initialTags} />}
      {/* 노스크립트 폴백: 정렬 옵션 보존 */}
      {sort && <input type="hidden" name="sort" value={sort} />}
      {/* 노스크립트 폴백: 카테고리 보존 */}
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
          value={value}
          onChange={(e) => setValue(e.currentTarget.value)}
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

/** URL 검색 파라미터 생성 헬퍼 — page는 항상 1로 리셋 */
function buildParams(
  q: string,
  tags: string,
  sort: "recent" | "name" | undefined,
  category: string | null | undefined,
): URLSearchParams {
  const params = new URLSearchParams();
  if (q.trim()) params.set("q", q.trim());
  if (tags) params.set("tags", tags);
  // recent는 기본값이므로 name일 때만 포함
  if (sort && sort !== "recent") params.set("sort", sort);
  if (category) params.set("category", category);
  // 새 검색 시 항상 1페이지로 리셋
  params.set("page", "1");
  return params;
}
