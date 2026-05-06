// src/lib/validators/category.test.ts
// categoryCreateSchema / categoryUpdateSchema 단위 테스트
import { describe, it, expect } from "vitest";
import { categoryCreateSchema, categoryUpdateSchema } from "./category";

// ──────────────────────────────────────────────────────────────
// 정상 케이스 기준 payload
// ──────────────────────────────────────────────────────────────
const validBase = {
  slug: "developer-tools",
  name: "개발자 도구",
};

describe("categoryCreateSchema", () => {
  // ─────────────────────────────
  // 정상 케이스
  // ─────────────────────────────
  it("최소 필수 필드(slug+name)만 있어도 success 다", () => {
    const result = categoryCreateSchema.safeParse(validBase);
    expect(result.success).toBe(true);
  });

  it("sortOrder 미제공 시 default 0이 된다", () => {
    const result = categoryCreateSchema.safeParse(validBase);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.sortOrder).toBe(0);
    }
  });

  it("sortOrder 명시 시 해당 값이 된다", () => {
    const result = categoryCreateSchema.safeParse({ ...validBase, sortOrder: 30 });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.sortOrder).toBe(30);
    }
  });

  it("sortOrder 0은 success 다 (경계값)", () => {
    const result = categoryCreateSchema.safeParse({ ...validBase, sortOrder: 0 });
    expect(result.success).toBe(true);
  });

  it("sortOrder 음수도 success 다", () => {
    const result = categoryCreateSchema.safeParse({ ...validBase, sortOrder: -10 });
    expect(result.success).toBe(true);
  });

  // ─────────────────────────────
  // slug 형식 오류
  // ─────────────────────────────
  it("slug 에 대문자가 포함되면 fail 이다", () => {
    const result = categoryCreateSchema.safeParse({ ...validBase, slug: "DeveloperTools" });
    expect(result.success).toBe(false);
  });

  it("slug 에 공백이 포함되면 fail 이다", () => {
    const result = categoryCreateSchema.safeParse({ ...validBase, slug: "developer tools" });
    expect(result.success).toBe(false);
  });

  it("slug 에 연속 하이픈(--)이 있으면 fail 이다", () => {
    const result = categoryCreateSchema.safeParse({ ...validBase, slug: "developer--tools" });
    expect(result.success).toBe(false);
  });

  it("slug 가 하이픈으로 시작하면 fail 이다", () => {
    const result = categoryCreateSchema.safeParse({ ...validBase, slug: "-developer-tools" });
    expect(result.success).toBe(false);
  });

  it("slug 가 하이픈으로 끝나면 fail 이다", () => {
    const result = categoryCreateSchema.safeParse({ ...validBase, slug: "developer-tools-" });
    expect(result.success).toBe(false);
  });

  it("slug 가 빈 문자열이면 fail 이다", () => {
    const result = categoryCreateSchema.safeParse({ ...validBase, slug: "" });
    expect(result.success).toBe(false);
  });

  it("slug 가 80자를 초과하면 fail 이다", () => {
    const result = categoryCreateSchema.safeParse({ ...validBase, slug: "a".repeat(81) });
    expect(result.success).toBe(false);
  });

  it("slug 가 정확히 80자이면 success 다 (경계값)", () => {
    const result = categoryCreateSchema.safeParse({ ...validBase, slug: "a".repeat(80) });
    expect(result.success).toBe(true);
  });

  // ─────────────────────────────
  // name 길이
  // ─────────────────────────────
  it("name 이 100자를 초과하면 fail 이다", () => {
    const result = categoryCreateSchema.safeParse({ ...validBase, name: "가".repeat(101) });
    expect(result.success).toBe(false);
  });

  it("name 이 정확히 100자이면 success 다 (경계값)", () => {
    const result = categoryCreateSchema.safeParse({ ...validBase, name: "가".repeat(100) });
    expect(result.success).toBe(true);
  });

  it("name 이 빈 문자열이면 fail 이다", () => {
    const result = categoryCreateSchema.safeParse({ ...validBase, name: "" });
    expect(result.success).toBe(false);
  });

  // ─────────────────────────────
  // sortOrder 정수 검증
  // ─────────────────────────────
  it("sortOrder 가 소수이면 fail 이다", () => {
    const result = categoryCreateSchema.safeParse({ ...validBase, sortOrder: 1.5 });
    expect(result.success).toBe(false);
  });

  it("sortOrder 가 문자열이면 fail 이다", () => {
    const result = categoryCreateSchema.safeParse({ ...validBase, sortOrder: "10" });
    expect(result.success).toBe(false);
  });
});

// ──────────────────────────────────────────────────────────────
// categoryUpdateSchema — 부분 수정 전용
// ──────────────────────────────────────────────────────────────
describe("categoryUpdateSchema", () => {
  it("빈 객체를 전달해도 success 다 (모든 필드 optional)", () => {
    const result = categoryUpdateSchema.safeParse({});
    expect(result.success).toBe(true);
  });

  it("name 만 전달해도 success 다", () => {
    const result = categoryUpdateSchema.safeParse({ name: "그래픽" });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.name).toBe("그래픽");
    }
  });

  it("sortOrder 만 전달해도 success 다", () => {
    const result = categoryUpdateSchema.safeParse({ sortOrder: 50 });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.sortOrder).toBe(50);
    }
  });

  it("잘못된 slug 형식은 여전히 fail 이다", () => {
    const result = categoryUpdateSchema.safeParse({ slug: "Invalid Slug" });
    expect(result.success).toBe(false);
  });

  it("sortOrder 가 소수이면 fail 이다", () => {
    const result = categoryUpdateSchema.safeParse({ sortOrder: 3.14 });
    expect(result.success).toBe(false);
  });
});
