// src/lib/validators/comment.ts
// 솔루션 댓글 검증 스키마 (ADR-0020) — plain text, 관리자 작성
import { z } from "zod";

export const commentCreateSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, "댓글 내용을 입력하세요.")
    .max(1000, "댓글은 1000자 이하여야 합니다."),
  // 대댓글 — 부모 댓글 id (최상위 댓글이면 생략). 1단계만 허용
  parentId: z.string().min(1).optional(),
});

export type CommentCreateInput = z.infer<typeof commentCreateSchema>;
