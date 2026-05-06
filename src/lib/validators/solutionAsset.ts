// src/lib/validators/solutionAsset.ts
// SolutionAsset 생성/수정 입력값 Zod 검증 스키마 — D3
import { z } from "zod";

// url: thumbnailUrl과 동일 패턴 — https?://, /uploads/, /seed/ 허용
const assetUrlSchema = z
  .string()
  .regex(
    /^(https?:\/\/|\/uploads\/|\/seed\/)/,
    "url은 https://, /uploads/ 또는 /seed/ 로 시작해야 합니다."
  )
  .max(500, "url은 500자 이하여야 합니다.");

export const solutionAssetCreateSchema = z.object({
  url: assetUrlSchema,
  // caption: 200자 이하, 선택
  caption: z.string().max(200, "caption은 200자 이하여야 합니다.").optional(),
  // sortOrder: 0 이상 정수, 선택 (기본값 0은 Prisma 스키마에서 처리)
  sortOrder: z
    .number()
    .int("sortOrder는 정수여야 합니다.")
    .min(0, "sortOrder는 0 이상이어야 합니다.")
    .optional(),
});

// PATCH 용 — 모든 필드 optional
export const solutionAssetUpdateSchema = z.object({
  url: assetUrlSchema.optional(),
  caption: z
    .string()
    .max(200, "caption은 200자 이하여야 합니다.")
    .nullable()
    .optional(),
  sortOrder: z
    .number()
    .int("sortOrder는 정수여야 합니다.")
    .min(0, "sortOrder는 0 이상이어야 합니다.")
    .optional(),
});

export type SolutionAssetCreateInput = z.infer<typeof solutionAssetCreateSchema>;
export type SolutionAssetUpdateInput = z.infer<typeof solutionAssetUpdateSchema>;
