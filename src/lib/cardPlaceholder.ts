// 카드 썸네일 placeholder 헬퍼 — slug 해시로 그라디언트 색상, title로 이니셜 생성

// 5종 brand 색조 팔레트 — DESIGN_SYSTEM §1.2 color system 기반
const PALETTE = [
  "from-indigo-500 to-indigo-700",
  "from-slate-600 to-slate-800",
  "from-emerald-500 to-emerald-700",
  "from-rose-500 to-rose-700",
  "from-amber-500 to-amber-700",
] as const;

/**
 * slug → 팔레트 인덱스 결정 (동일 slug는 항상 동일 색상 반환)
 * 간단한 polynomial rolling hash (base=31, unsigned 32-bit)
 */
export function colorFor(slug: string): string {
  let h = 0;
  for (const c of slug) h = ((h * 31 + c.charCodeAt(0)) >>> 0);
  return PALETTE[h % PALETTE.length];
}

/**
 * title → 앞 두 글자 이니셜 (영문/숫자/한글만 취함, 나머지 제거)
 * 빈 결과는 "??" 폴백
 */
export function initialsFrom(title: string): string {
  const cleaned = title.replace(/[^A-Za-z0-9가-힣]/g, "");
  return cleaned.slice(0, 2).toUpperCase() || "??";
}
