// src/lib/validators/rating.ts
// 솔루션 별점 검증 스키마 (ADR-0020) — 1~5 정수, 관리자 1인 1평점
import { z } from "zod";

export const ratingCreateSchema = z.object({
  score: z
    .number()
    .int("점수는 정수여야 합니다.")
    .min(1, "점수는 1 이상이어야 합니다.")
    .max(5, "점수는 5 이하여야 합니다."),
});

export type RatingCreateInput = z.infer<typeof ratingCreateSchema>;
