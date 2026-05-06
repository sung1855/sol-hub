// src/lib/validators/solution.ts
// Solution 생성/수정 입력값 Zod 검증 스키마
import { z } from "zod";

// slug 규칙: 영어 소문자, 숫자, 하이픈만. 양 끝 하이픈 금지, 연속 하이픈 금지
const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// thumbnailUrl: 절대 URL(https?://) 또는 자체 /uploads/ / /seed/ 경로만 허용
// 빈 문자열은 null로 변환하여 처리
// /seed/ 는 시드 정적 자산 전용 (public/seed/*.svg)
const thumbnailUrlSchema = z
  .string()
  .regex(
    /^(https?:\/\/|\/uploads\/|\/seed\/)/,
    "썸네일 URL은 https://, /uploads/ 또는 /seed/ 로 시작해야 합니다."
  )
  .max(500)
  .nullable()
  .optional()
  .transform((val) => (val === "" ? null : val));

export const solutionCreateSchema = z.object({
  slug: z
    .string()
    .min(1)
    .max(80)
    .regex(slugRegex, "슬러그는 영어 소문자, 숫자, 하이픈만 사용하세요."),
  title: z.string().min(1).max(200),
  // DATA_MODEL §1.1: summary <=160 제약
  summary: z.string().min(1).max(160),
  description: z.string().max(50_000).nullable().optional(),
  thumbnailUrl: thumbnailUrlSchema,
  // BLOCK-1: javascript:/data: 등 위험 스키마 차단 — http/https만 허용 (SECURITY_NOTES §5)
  externalUrl: z
    .string()
    .url("올바른 URL 형식이 아닙니다.")
    .max(500)
    .refine(
      (val) => {
        try {
          const { protocol } = new URL(val);
          return protocol === "https:" || protocol === "http:";
        } catch {
          return false;
        }
      },
      { message: "http:// 또는 https:// 스키마만 허용됩니다." }
    ),
  tags: z.array(z.string().min(1).max(40)).max(20).default([]),
  published: z.boolean().default(true),
  // 카테고리 ID — nullable (미분류 허용), 선택 사항
  categoryId: z.string().nullable().optional(),
});

// PATCH에서 부분 수정 허용 — 모든 필드 optional
export const solutionUpdateSchema = solutionCreateSchema.partial();

// GET /api/solutions 쿼리 파라미터 검증
export const solutionListQuerySchema = z.object({
  // 검색어 (title + summary 대상, ILIKE)
  q: z.string().trim().max(80).optional(),
  // 태그 필터 — 콤마 구분 입력. 모두 포함하는 항목만.
  // 빈 문자열은 무시.
  tags: z
    .string()
    .max(400)
    .optional()
    .transform((v) =>
      v
        ? v
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean)
        : []
    ),
  // 1-base 페이지 번호 (URL 직관)
  page: z
    .string()
    .optional()
    .transform((v) => (v ? Math.max(1, parseInt(v, 10) || 1) : 1)),
  // 페이지 크기 — 카드 그리드(4열 × 3행)에 맞춰 12 기본
  pageSize: z
    .string()
    .optional()
    .transform((v) => {
      const parsed = v ? parseInt(v, 10) : 12;
      // 1~50 클램프
      return Math.max(1, Math.min(50, Number.isFinite(parsed) ? parsed : 12));
    }),
  // 정렬 옵션: recent(기본, createdAt desc) / name(title asc)
  // 잘못된 값은 recent로 fallback (.catch)
  sort: z
    .enum(["recent", "name"])
    .optional()
    .default("recent")
    .catch("recent"),
  // 카테고리 slug 필터 — 해당 slug의 카테고리에 속한 솔루션만 반환
  category: z.string().trim().max(80).optional(),
});

export type SolutionCreateInput = z.infer<typeof solutionCreateSchema>;
export type SolutionUpdateInput = z.infer<typeof solutionUpdateSchema>;
export type SolutionListQuery = z.infer<typeof solutionListQuerySchema>;
