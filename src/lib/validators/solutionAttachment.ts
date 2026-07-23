// src/lib/validators/solutionAttachment.ts
// SolutionAttachment 생성/수정 입력값 Zod 검증 (ADR-0021)
import { z } from "zod";
import {
  MAX_ATTACHMENT_SIZE,
  ALLOWED_ATTACHMENT_MIME,
  ATTACHMENT_KEY_REGEX,
} from "@/lib/attachments";

const urlSchema = z
  .string()
  .regex(/^(https?:\/\/|\/uploads\/)/, "url 형식이 올바르지 않습니다.")
  .max(500);

export const solutionAttachmentCreateSchema = z.object({
  url: urlSchema,
  key: z.string().regex(ATTACHMENT_KEY_REGEX, "잘못된 파일 키입니다."),
  // 원본 파일명 — 경로 구분자 제거(헤더 안전), 1~255자
  filename: z
    .string()
    .trim()
    .min(1, "파일명이 필요합니다.")
    .max(255, "파일명은 255자 이하여야 합니다.")
    .transform((s) => s.replace(/[\\/\r\n]/g, "_")),
  mime: z
    .string()
    .refine((m) => ALLOWED_ATTACHMENT_MIME.has(m), "허용되지 않는 파일 형식입니다."),
  size: z
    .number()
    .int("size는 정수여야 합니다.")
    .min(1, "빈 파일은 첨부할 수 없습니다.")
    .max(MAX_ATTACHMENT_SIZE, "파일 크기는 50MB 이하여야 합니다."),
  sortOrder: z.number().int().min(0).optional(),
});

export const solutionAttachmentUpdateSchema = z.object({
  sortOrder: z.number().int().min(0).optional(),
});

export type SolutionAttachmentCreateInput = z.infer<
  typeof solutionAttachmentCreateSchema
>;
export type SolutionAttachmentUpdateInput = z.infer<
  typeof solutionAttachmentUpdateSchema
>;
