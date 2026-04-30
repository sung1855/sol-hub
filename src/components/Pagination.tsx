// 페이지네이션 컴포넌트 — 서버 컴포넌트
// 현재 ±2 범위 + 양 끝 1, N + 생략 표시
import Link from "next/link";

interface PaginationProps {
  /** 현재 페이지 (1-base) */
  page: number;
  /** 전체 페이지 수 */
  pageCount: number;
  /** 기본 URL (예: "/" 또는 "/admin/solutions") */
  baseUrl: string;
  /** q, tags, sort 등 보존할 query 파라미터 */
  query: Record<string, string>;
}

/**
 * 페이지 이동 URL 생성 헬퍼.
 * query의 q/tags를 유지하면서 page만 교체.
 */
function buildPageUrl(
  baseUrl: string,
  query: Record<string, string>,
  targetPage: number
): string {
  const params = new URLSearchParams(query);
  params.set("page", String(targetPage));
  return `${baseUrl}?${params.toString()}`;
}

/**
 * 표시할 페이지 번호 배열 생성.
 * 현재 ±2 범위 + 양 끝 1, N 포함. 간격이 1보다 크면 null(생략 표시).
 */
function getPageNumbers(page: number, pageCount: number): (number | null)[] {
  const visibleSet = new Set<number>();

  // 양 끝 항상 포함
  visibleSet.add(1);
  visibleSet.add(pageCount);

  // 현재 페이지 ±2 범위
  for (let i = page - 2; i <= page + 2; i++) {
    if (i >= 1 && i <= pageCount) visibleSet.add(i);
  }

  const sorted = Array.from(visibleSet).sort((a, b) => a - b);

  // 연속되지 않는 구간에 null(생략) 삽입
  const result: (number | null)[] = [];
  for (let i = 0; i < sorted.length; i++) {
    if (i > 0 && sorted[i] - sorted[i - 1] > 1) {
      result.push(null); // 생략 표시
    }
    result.push(sorted[i]);
  }
  return result;
}

export function Pagination({ page, pageCount, baseUrl, query }: PaginationProps) {
  // 페이지가 1개 이하이면 렌더하지 않음
  if (pageCount <= 1) return null;

  const pageNumbers = getPageNumbers(page, pageCount);
  const isFirst = page <= 1;
  const isLast = page >= pageCount;

  return (
    <nav
      aria-label="페이지 탐색"
      className="flex items-center justify-center gap-1 flex-wrap"
    >
      {/* 이전 버튼 */}
      {isFirst ? (
        <span
          aria-disabled="true"
          aria-label="이전 페이지 (비활성)"
          className="inline-flex items-center px-3 py-1.5 rounded-md text-sm text-slate-300 dark:text-slate-600 cursor-not-allowed select-none"
        >
          ← 이전
        </span>
      ) : (
        <Link
          href={buildPageUrl(baseUrl, query, page - 1)}
          aria-label="이전 페이지"
          className="inline-flex items-center px-3 py-1.5 rounded-md text-sm text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-1"
        >
          ← 이전
        </Link>
      )}

      {/* 페이지 번호 목록 */}
      {pageNumbers.map((num, idx) =>
        num === null ? (
          // 생략 표시
          <span
            key={`ellipsis-${idx}`}
            className="inline-flex items-center px-2 py-1.5 text-sm text-slate-400 dark:text-slate-600 select-none"
            aria-hidden="true"
          >
            …
          </span>
        ) : num === page ? (
          // 현재 페이지 — 활성 스타일, aria-current
          <span
            key={num}
            aria-current="page"
            className="inline-flex items-center justify-center w-9 h-8 rounded-md text-sm font-semibold bg-indigo-600 text-white select-none"
          >
            {num}
          </span>
        ) : (
          // 일반 페이지 링크
          <Link
            key={num}
            href={buildPageUrl(baseUrl, query, num)}
            aria-label={`${num}페이지`}
            className="inline-flex items-center justify-center w-9 h-8 rounded-md text-sm text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-1"
          >
            {num}
          </Link>
        )
      )}

      {/* 다음 버튼 */}
      {isLast ? (
        <span
          aria-disabled="true"
          aria-label="다음 페이지 (비활성)"
          className="inline-flex items-center px-3 py-1.5 rounded-md text-sm text-slate-300 dark:text-slate-600 cursor-not-allowed select-none"
        >
          다음 →
        </span>
      ) : (
        <Link
          href={buildPageUrl(baseUrl, query, page + 1)}
          aria-label="다음 페이지"
          className="inline-flex items-center px-3 py-1.5 rounded-md text-sm text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-1"
        >
          다음 →
        </Link>
      )}
    </nav>
  );
}
