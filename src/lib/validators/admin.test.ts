// src/lib/validators/admin.test.ts
// adminCreateSchema / adminPasswordChangeSchema / adminUpdateRoleSchema 단위 테스트
import { describe, it, expect } from "vitest";
import {
  adminCreateSchema,
  adminPasswordChangeSchema,
  adminUpdateRoleSchema,
} from "./admin";

// ──────────────────────────────────────────────────────────────
// adminCreateSchema
// ──────────────────────────────────────────────────────────────
describe("adminCreateSchema", () => {
  // 정상 케이스
  it("유효한 이메일과 비밀번호(8자 이상)를 전달하면 success 다", () => {
    const result = adminCreateSchema.safeParse({
      email: "admin@example.com",
      password: "password1",
    });
    expect(result.success).toBe(true);
  });

  // email 소문자 변환
  it("이메일이 대문자를 포함하면 소문자로 변환된다", () => {
    const result = adminCreateSchema.safeParse({
      email: "ADMIN@EXAMPLE.COM",
      password: "password1",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.email).toBe("admin@example.com");
    }
  });

  // email 앞뒤 공백 trim
  it("이메일에 앞뒤 공백이 있으면 trim 된다", () => {
    const result = adminCreateSchema.safeParse({
      email: "  admin@example.com  ",
      password: "password1",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.email).toBe("admin@example.com");
    }
  });

  // email 형식 오류
  it("이메일 형식이 아니면 fail 이다", () => {
    const result = adminCreateSchema.safeParse({
      email: "not-an-email",
      password: "password1",
    });
    expect(result.success).toBe(false);
  });

  // email 200자 초과 — localPart 195자 + "@" + "ex.com"(6자) = 202자
  it("이메일이 200자를 초과하면 fail 이다", () => {
    const localPart = "a".repeat(195);
    const result = adminCreateSchema.safeParse({
      email: `${localPart}@ex.com`,
      password: "password1",
    });
    expect(result.success).toBe(false);
  });

  // password 최소 8자
  it("비밀번호가 7자이면 fail 이다 (최소 8자 미달)", () => {
    const result = adminCreateSchema.safeParse({
      email: "admin@example.com",
      password: "1234567",
    });
    expect(result.success).toBe(false);
  });

  // password 200자 초과
  it("비밀번호가 200자를 초과하면 fail 이다", () => {
    const result = adminCreateSchema.safeParse({
      email: "admin@example.com",
      password: "a".repeat(201),
    });
    expect(result.success).toBe(false);
  });

  // password 누락
  it("password 필드가 누락되면 fail 이다", () => {
    const result = adminCreateSchema.safeParse({
      email: "admin@example.com",
    });
    expect(result.success).toBe(false);
  });

  // email 누락
  it("email 필드가 누락되면 fail 이다", () => {
    const result = adminCreateSchema.safeParse({
      password: "password1",
    });
    expect(result.success).toBe(false);
  });

  // role 누락 시 기본값 ADMIN
  it("role 필드가 누락되면 기본값 ADMIN 으로 채워진다", () => {
    const result = adminCreateSchema.safeParse({
      email: "admin@example.com",
      password: "password1",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.role).toBe("ADMIN");
    }
  });

  // role 정상 3종
  it("role=SUPERADMIN 은 success 다", () => {
    const result = adminCreateSchema.safeParse({
      email: "admin@example.com",
      password: "password1",
      role: "SUPERADMIN",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.role).toBe("SUPERADMIN");
    }
  });

  it("role=ADMIN 은 success 다", () => {
    const result = adminCreateSchema.safeParse({
      email: "admin@example.com",
      password: "password1",
      role: "ADMIN",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.role).toBe("ADMIN");
    }
  });

  it("role=EDITOR 는 success 다", () => {
    const result = adminCreateSchema.safeParse({
      email: "admin@example.com",
      password: "password1",
      role: "EDITOR",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.role).toBe("EDITOR");
    }
  });

  // 잘못된 role 값
  it("role 이 잘못된 값이면 fail 이다", () => {
    const result = adminCreateSchema.safeParse({
      email: "admin@example.com",
      password: "password1",
      role: "MODERATOR",
    });
    expect(result.success).toBe(false);
  });
});

// ──────────────────────────────────────────────────────────────
// adminPasswordChangeSchema
// ──────────────────────────────────────────────────────────────
describe("adminPasswordChangeSchema", () => {
  // 정상 케이스
  it("8자 이상 비밀번호는 success 다", () => {
    const result = adminPasswordChangeSchema.safeParse({
      password: "newpassword",
    });
    expect(result.success).toBe(true);
  });

  // 경계값: 8자 정확히
  it("비밀번호가 정확히 8자이면 success 다 (경계값)", () => {
    const result = adminPasswordChangeSchema.safeParse({
      password: "12345678",
    });
    expect(result.success).toBe(true);
  });

  // password 최소 미달
  it("비밀번호가 7자이면 fail 이다", () => {
    const result = adminPasswordChangeSchema.safeParse({
      password: "1234567",
    });
    expect(result.success).toBe(false);
  });

  // password 누락
  it("password 필드가 누락되면 fail 이다", () => {
    const result = adminPasswordChangeSchema.safeParse({});
    expect(result.success).toBe(false);
  });
});

// ──────────────────────────────────────────────────────────────
// adminUpdateRoleSchema
// ──────────────────────────────────────────────────────────────
describe("adminUpdateRoleSchema", () => {
  it("role=SUPERADMIN 은 success 다", () => {
    const result = adminUpdateRoleSchema.safeParse({ role: "SUPERADMIN" });
    expect(result.success).toBe(true);
  });

  it("role=ADMIN 은 success 다", () => {
    const result = adminUpdateRoleSchema.safeParse({ role: "ADMIN" });
    expect(result.success).toBe(true);
  });

  it("role=EDITOR 는 success 다", () => {
    const result = adminUpdateRoleSchema.safeParse({ role: "EDITOR" });
    expect(result.success).toBe(true);
  });

  it("잘못된 role 값이면 fail 이다", () => {
    const result = adminUpdateRoleSchema.safeParse({ role: "VIEWER" });
    expect(result.success).toBe(false);
  });

  it("role 필드 누락이면 fail 이다", () => {
    const result = adminUpdateRoleSchema.safeParse({});
    expect(result.success).toBe(false);
  });
});
