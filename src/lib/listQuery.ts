// 서버 컴포넌트에서 URL searchParams를 파싱하는 공통 헬퍼
// 홈과 어드민 목록 페이지가 공유

// 정렬 옵션 타입
export type SortOption = "recent" | "name";

export type ListQuery = {
  q: string;
  tags: string[];
  page: number;
  sort: SortOption;
};

/**
 * Next.js searchParams(Record<string, string | string[] | undefined>)를 받아
 * 안전하게 검증된 ListQuery 객체를 반환한다.
 * - q: 최대 80자 트림
 * - tags: 콤마 구분 → 배열, 최대 400자 원본
 * - page: 1 이상 정수, 기본 1
 */
export function parseListQuery(
  searchParams: Record<string, string | string[] | undefined>
): ListQuery {
  // 배열인 경우 첫 번째 값만 사용
  const get = (k: string): string | undefined => {
    const v = searchParams[k];
    return Array.isArray(v) ? v[0] : v;
  };

  const q = (get("q") ?? "").trim().slice(0, 80);

  const tagsRaw = (get("tags") ?? "").trim().slice(0, 400);
  const tags = tagsRaw
    ? tagsRaw
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean)
    : [];

  const pageRaw = parseInt(get("page") ?? "1", 10);
  const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? pageRaw : 1;

  // sort: "name"일 때만 name, 그 외(미지정·잘못된 값) recent로 fallback
  const sortRaw = get("sort");
  const sort: SortOption = sortRaw === "name" ? "name" : "recent";

  return { q, tags, page, sort };
}

// 카드 그리드 4열 × 3행에 맞춘 고정 페이지 크기
export const PAGE_SIZE = 12;
