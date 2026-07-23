// src/lib/validators/reviewValidators.test.ts
// 댓글·별점 검증 스키마 테스트 (ADR-0020)
import { describe, it, expect } from "vitest";
import { commentCreateSchema } from "./comment";
import { ratingCreateSchema } from "./rating";

describe("commentCreateSchema", () => {
  it("정상 내용 통과 + trim 적용", () => {
    const r = commentCreateSchema.safeParse({ content: "  좋아요  " });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.content).toBe("좋아요");
  });

  it("빈 문자열 거부", () => {
    expect(commentCreateSchema.safeParse({ content: "   " }).success).toBe(false);
  });

  it("1000자 초과 거부", () => {
    expect(
      commentCreateSchema.safeParse({ content: "a".repeat(1001) }).success
    ).toBe(false);
  });
});

describe("ratingCreateSchema", () => {
  it("1~5 정수 통과", () => {
    for (const score of [1, 2, 3, 4, 5]) {
      expect(ratingCreateSchema.safeParse({ score }).success).toBe(true);
    }
  });

  it("범위 밖/비정수 거부", () => {
    expect(ratingCreateSchema.safeParse({ score: 0 }).success).toBe(false);
    expect(ratingCreateSchema.safeParse({ score: 6 }).success).toBe(false);
    expect(ratingCreateSchema.safeParse({ score: 3.5 }).success).toBe(false);
  });
});
