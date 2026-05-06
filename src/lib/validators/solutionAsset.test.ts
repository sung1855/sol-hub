// src/lib/validators/solutionAsset.test.ts
// solutionAssetCreateSchema / solutionAssetUpdateSchema 단위 테스트 — D3
import { describe, it, expect } from "vitest";
import {
  solutionAssetCreateSchema,
  solutionAssetUpdateSchema,
} from "./solutionAsset";

describe("solutionAssetCreateSchema", () => {
  // ─────────────────────────────
  // 정상 케이스
  // ─────────────────────────────
  it("url만 있어도 success다", () => {
    const result = solutionAssetCreateSchema.safeParse({ url: "/uploads/abc.png" });
    expect(result.success).toBe(true);
  });

  it("모든 필드를 포함한 payload도 success다", () => {
    const result = solutionAssetCreateSchema.safeParse({
      url: "https://cdn.example.com/shot.png",
      caption: "스크린샷 설명",
      sortOrder: 2,
    });
    expect(result.success).toBe(true);
  });

  it("/seed/ 로 시작하는 url도 success다", () => {
    const result = solutionAssetCreateSchema.safeParse({ url: "/seed/nspace.svg" });
    expect(result.success).toBe(true);
  });

  it("http:// url도 success다", () => {
    const result = solutionAssetCreateSchema.safeParse({ url: "http://example.com/img.jpg" });
    expect(result.success).toBe(true);
  });

  // ─────────────────────────────
  // url 오류
  // ─────────────────────────────
  it("url이 없으면 fail이다", () => {
    const result = solutionAssetCreateSchema.safeParse({ caption: "설명만" });
    expect(result.success).toBe(false);
  });

  it("url이 ftp:// 로 시작하면 fail이다", () => {
    const result = solutionAssetCreateSchema.safeParse({ url: "ftp://example.com/img.png" });
    expect(result.success).toBe(false);
  });

  it("url이 상대경로(/images/)이면 fail이다", () => {
    const result = solutionAssetCreateSchema.safeParse({ url: "/images/shot.png" });
    expect(result.success).toBe(false);
  });

  it("url이 500자를 초과하면 fail이다", () => {
    const result = solutionAssetCreateSchema.safeParse({
      url: "https://example.com/" + "a".repeat(490),
    });
    expect(result.success).toBe(false);
  });

  it("url이 정확히 500자면 success다 (경계값)", () => {
    // https://example.com/ = 20자 → 나머지 480자 채움
    const base = "https://example.com/";
    const result = solutionAssetCreateSchema.safeParse({
      url: base + "a".repeat(500 - base.length),
    });
    expect(result.success).toBe(true);
  });

  // ─────────────────────────────
  // caption 길이
  // ─────────────────────────────
  it("caption이 200자면 success다 (경계값)", () => {
    const result = solutionAssetCreateSchema.safeParse({
      url: "/uploads/a.png",
      caption: "가".repeat(200),
    });
    expect(result.success).toBe(true);
  });

  it("caption이 201자면 fail이다", () => {
    const result = solutionAssetCreateSchema.safeParse({
      url: "/uploads/a.png",
      caption: "가".repeat(201),
    });
    expect(result.success).toBe(false);
  });

  it("caption을 생략해도 success다", () => {
    const result = solutionAssetCreateSchema.safeParse({ url: "/uploads/a.png" });
    expect(result.success).toBe(true);
  });

  // ─────────────────────────────
  // sortOrder 정수 검증
  // ─────────────────────────────
  it("sortOrder가 0이면 success다 (경계값)", () => {
    const result = solutionAssetCreateSchema.safeParse({
      url: "/uploads/a.png",
      sortOrder: 0,
    });
    expect(result.success).toBe(true);
  });

  it("sortOrder가 양의 정수면 success다", () => {
    const result = solutionAssetCreateSchema.safeParse({
      url: "/uploads/a.png",
      sortOrder: 5,
    });
    expect(result.success).toBe(true);
  });

  it("sortOrder가 음수면 fail이다", () => {
    const result = solutionAssetCreateSchema.safeParse({
      url: "/uploads/a.png",
      sortOrder: -1,
    });
    expect(result.success).toBe(false);
  });

  it("sortOrder가 소수(1.5)면 fail이다", () => {
    const result = solutionAssetCreateSchema.safeParse({
      url: "/uploads/a.png",
      sortOrder: 1.5,
    });
    expect(result.success).toBe(false);
  });

  it("sortOrder를 생략해도 success다", () => {
    const result = solutionAssetCreateSchema.safeParse({ url: "/uploads/a.png" });
    expect(result.success).toBe(true);
  });
});

describe("solutionAssetUpdateSchema", () => {
  it("빈 객체를 전달해도 success다 (모든 필드 optional)", () => {
    const result = solutionAssetUpdateSchema.safeParse({});
    expect(result.success).toBe(true);
  });

  it("url만 변경해도 success다", () => {
    const result = solutionAssetUpdateSchema.safeParse({ url: "/uploads/new.png" });
    expect(result.success).toBe(true);
  });

  it("caption을 null로 설정해도 success다", () => {
    const result = solutionAssetUpdateSchema.safeParse({ caption: null });
    expect(result.success).toBe(true);
  });

  it("sortOrder만 변경해도 success다", () => {
    const result = solutionAssetUpdateSchema.safeParse({ sortOrder: 3 });
    expect(result.success).toBe(true);
  });

  it("잘못된 url 형식은 여전히 fail이다", () => {
    const result = solutionAssetUpdateSchema.safeParse({ url: "/bad/path.png" });
    expect(result.success).toBe(false);
  });

  it("caption이 201자면 fail이다", () => {
    const result = solutionAssetUpdateSchema.safeParse({ caption: "가".repeat(201) });
    expect(result.success).toBe(false);
  });

  it("sortOrder가 음수면 fail이다", () => {
    const result = solutionAssetUpdateSchema.safeParse({ sortOrder: -1 });
    expect(result.success).toBe(false);
  });
});
