// src/lib/validators/admin.ts
// 관리자 계정 생성/비밀번호 변경 입력값 Zod 검증 스키마
import { z } from "zod";

// 비밀번호 최소 8자, 최대 200자 (정책: bcrypt cost 12 해시 대상)
const passwordSchema = z
  .string()
  .min(8, "비밀번호는 8자 이상이어야 합니다.")
  .max(200);

export const adminCreateSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("이메일 형식이 아닙니다.")
    .max(200),
  password: passwordSchema,
});

export const adminPasswordChangeSchema = z.object({
  password: passwordSchema,
});

export type AdminCreateInput = z.infer<typeof adminCreateSchema>;
export type AdminPasswordChangeInput = z.infer<typeof adminPasswordChangeSchema>;
