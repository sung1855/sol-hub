// src/lib/slugify.ts
// title → slug 정규화 + DB 충돌 없는 unique slug 생성 유틸리티
import { prisma } from "@/lib/db";
import crypto from "node:crypto";

/**
 * title을 슬러그 규칙(영소문자·숫자·하이픈)으로 정규화.
 * - NFKD 정규화 후 발음 구별 기호(combining diacritical marks) 제거
 * - 소문자 변환
 * - 영문·숫자 외 문자 → 하이픈
 * - 앞뒤 하이픈 제거, 연속 하이픈 압축
 * - 80자 컷
 */
export function slugifyTitle(title: string): string {
  return title
    .normalize("NFKD")
    // combining diacritical marks (U+0300–U+036F) 제거
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-+/g, "-")
    .slice(0, 80);
}

/**
 * 충돌 없는 unique 솔루션 슬러그를 생성한다.
 * 1. title → slugifyTitle(title) 로 기반 슬러그 생성
 * 2. 결과가 빈 문자열(한글 전용 title 등)이면 폴백: "solution-<6자 hex>"
 * 3. <base> 가 solution.slug 또는 solutionSlugAlias.oldSlug에 존재하면
 *    <base>-2, <base>-3, ... 100까지 시도
 * 4. 100회 초과 충돌이면 <base>-<random 4자 hex> 폴백
 */
export async function generateUniqueSolutionSlug(title: string): Promise<string> {
  let base = slugifyTitle(title);
  if (!base) {
    // 한글 등 비-ASCII 전체로 구성된 title — 폴백
    base = `solution-${crypto.randomBytes(3).toString("hex")}`;
  }

  // 첫 후보는 base 그 자체
  let candidate = base;
  for (let i = 2; i <= 100; i++) {
    const [solHit, aliasHit] = await Promise.all([
      prisma.solution.findUnique({ where: { slug: candidate }, select: { id: true } }),
      prisma.solutionSlugAlias.findUnique({ where: { oldSlug: candidate }, select: { id: true } }),
    ]);
    if (!solHit && !aliasHit) return candidate;
    candidate = `${base}-${i}`;
  }
  // 100개 충돌 — 랜덤 4자 hex 폴백 (사실상 발생 불가)
  return `${base}-${crypto.randomBytes(2).toString("hex")}`;
}
