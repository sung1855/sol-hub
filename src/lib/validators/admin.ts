// src/lib/validators/admin.ts
// 관리자 계정 생성/비밀번호 변경/역할 변경 입력값 Zod 검증 스키마
import { z } from "zod";

// 비밀번호 최소 8자, 최대 200자 (정책: bcrypt cost 12 해시 대상)
const passwordSchema = z
  .string()
  .min(8, "비밀번호는 8자 이상이어야 합니다.")
  .max(200);

// AdminRole enum 값 — prisma enum과 동기화
export const adminRoleSchema = z.enum(["SUPERADMIN", "ADMIN", "EDITOR"]);
export type AdminRoleValue = z.infer<typeof adminRoleSchema>;

// 사용자명(이름) — 표시용, 100자 이하. 빈 문자열 허용(저장 시 null 처리)
const nameSchema = z.string().trim().max(100, "이름은 100자 이하여야 합니다.");

export const adminCreateSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("이메일 형식이 아닙니다.")
    .max(200),
  // 이름 — 선택
  name: nameSchema.optional(),
  password: passwordSchema,
  // role 미전달 시 기본값 ADMIN — 기존 동작 호환
  role: adminRoleSchema.default("ADMIN"),
});

export const adminPasswordChangeSchema = z.object({
  password: passwordSchema,
});

// 관리자 수정(이름/비밀번호) — 최소 한 항목 필요
export const adminUpdateSchema = z
  .object({
    name: nameSchema.optional(),
    password: passwordSchema.optional(),
  })
  .refine((d) => d.name !== undefined || d.password !== undefined, {
    message: "변경할 항목이 없습니다.",
  });

// 역할 변경 전용 스키마 — PATCH /api/admins/[id]/role
export const adminUpdateRoleSchema = z.object({
  role: adminRoleSchema,
});

export type AdminCreateInput = z.infer<typeof adminCreateSchema>;
export type AdminPasswordChangeInput = z.infer<typeof adminPasswordChangeSchema>;
export type AdminUpdateRoleInput = z.infer<typeof adminUpdateRoleSchema>;
