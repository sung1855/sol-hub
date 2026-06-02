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

// BLOCK-1: javascript:/data: 등 위험 스키마 차단 — http/https만 허용 (SECURITY_NOTES §5)
const externalLinkUrlSchema = z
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
  );

// SolutionLink 단일 항목 스키마
export const solutionLinkSchema = z.object({
  // 버튼 레이블 — trim 후 1~50자
  label: z.string().trim().min(1, "레이블을 입력하세요.").max(50, "레이블은 50자 이하여야 합니다."),
  // URL — BLOCK-1과 동일한 http/https 검증
  url: externalLinkUrlSchema,
  // 정렬 순서 — 클라이언트가 0,1,2 부여
  sortOrder: z.number().int().min(0).optional(),
});

export const solutionCreateSchema = z.object({
  // slug 미제공 시 서버에서 title로 자동 생성 (POST 핸들러에서 처리)
  slug: z
    .string()
    .min(1)
    .max(80)
    .regex(slugRegex, "슬러그는 영어 소문자, 숫자, 하이픈만 사용하세요.")
    .optional(),
  title: z.string().min(1).max(200),
  // DATA_MODEL §1.1: summary <=160 제약
  summary: z.string().min(1).max(160),
  description: z.string().max(50_000).nullable().optional(),
  thumbnailUrl: thumbnailUrlSchema,
  // 외부 링크 배열 — externalUrl 단일 컬럼 대체. 0~3개 허용(없어도 등록 가능)
  // default를 두지 않는 이유: solutionUpdateSchema = partial()에서 links가
  // 명시적 미제공인지 빈 배열인지 구분이 필요 (PATCH 동기화 로직).
  // POST 핸들러에서 parsed.data.links ?? [] 형태로 폴백.
  links: z
    .array(solutionLinkSchema)
    .max(3, "URL은 최대 3개까지 등록할 수 있습니다.")
    .optional(),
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
  // 카테고리 slug 필터 — 해당 slug의 카테고리에 속한 솔루션만 반환
  category: z.string().trim().max(80).optional(),
});

export type SolutionLinkInput = z.infer<typeof solutionLinkSchema>;
export type SolutionCreateInput = z.infer<typeof solutionCreateSchema>;
export type SolutionUpdateInput = z.infer<typeof solutionUpdateSchema>;
// sort 필드 제거: 정렬은 createdAt desc 고정
export type SolutionListQuery = z.infer<typeof solutionListQuerySchema>;
