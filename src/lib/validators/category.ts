// src/lib/validators/category.ts
// Category 생성/수정 입력값 Zod 검증 스키마
import { z } from "zod";

// slug 규칙: 영어 소문자, 숫자, 하이픈만. 양 끝 하이픈 금지, 연속 하이픈 금지
const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const categoryCreateSchema = z.object({
  slug: z
    .string()
    .min(1)
    .max(80)
    .regex(slugRegex, "슬러그는 영어 소문자, 숫자, 하이픈만 사용하세요."),
  name: z.string().min(1).max(100),
  // sortOrder: 정수, 기본값 0. 작은 수가 앞에 정렬됨
  sortOrder: z.number().int("sortOrder는 정수여야 합니다.").default(0),
});

// PATCH에서 부분 수정 허용 — 모든 필드 optional
// categoryCreateSchema.partial()을 직접 쓰면 sortOrder.default(0)이 그대로 남아
// 빈 body도 { sortOrder: 0 }으로 파싱되므로, update 전용으로 재정의
export const categoryUpdateSchema = z.object({
  slug: z
    .string()
    .min(1)
    .max(80)
    .regex(slugRegex, "슬러그는 영어 소문자, 숫자, 하이픈만 사용하세요.")
    .optional(),
  name: z.string().min(1).max(100).optional(),
  // update 시 sortOrder는 명시적 지정 시에만 반영 — default 없음
  sortOrder: z.number().int("sortOrder는 정수여야 합니다.").optional(),
});

export type CategoryCreateInput = z.infer<typeof categoryCreateSchema>;
export type CategoryUpdateInput = z.infer<typeof categoryUpdateSchema>;
