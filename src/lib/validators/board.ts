// src/lib/validators/board.ts
// 게시판 글 생성/수정·목록 쿼리 Zod 검증 스키마
// 본문은 plain text(Markdown 미사용). 유형은 NOTICE/GENERAL.
import { z } from "zod";

export const boardTypeSchema = z.enum(["NOTICE", "GENERAL"]);

export const boardCreateSchema = z.object({
  type: boardTypeSchema.default("GENERAL"),
  title: z.string().trim().min(1, "제목을 입력하세요.").max(200, "제목은 200자 이하여야 합니다."),
  content: z
    .string()
    .trim()
    .min(1, "내용을 입력하세요.")
    .max(50_000, "내용은 50,000자 이하여야 합니다."),
});

// PATCH에서 부분 수정 허용 — 모든 필드 optional
export const boardUpdateSchema = boardCreateSchema.partial();

// GET /api/boards (및 /admin/board 목록) 쿼리 파라미터 검증
export const boardListQuerySchema = z.object({
  // 검색어 (title + content 대상, ILIKE)
  q: z.string().trim().max(80).optional(),
  // 유형 필터 — 미지정 시 전체
  type: boardTypeSchema.optional(),
  // 1-base 페이지 번호
  page: z
    .string()
    .optional()
    .transform((v) => (v ? Math.max(1, parseInt(v, 10) || 1) : 1)),
});

export type BoardType = z.infer<typeof boardTypeSchema>;
export type BoardCreateInput = z.infer<typeof boardCreateSchema>;
export type BoardUpdateInput = z.infer<typeof boardUpdateSchema>;
export type BoardListQuery = z.infer<typeof boardListQuerySchema>;
