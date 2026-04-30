// src/lib/listQuery.test.ts
// parseListQuery 유닛 테스트 — URL searchParams 파싱 검증
import { describe, it, expect } from "vitest";
import { parseListQuery } from "./listQuery";

describe("parseListQuery", () => {
  // ─────────────────────────────
  // 기본값 케이스
  // ─────────────────────────────

  it("빈 객체 전달 시 기본값 { q: '', tags: [], page: 1 } 반환", () => {
    const result = parseListQuery({});
    expect(result.q).toBe("");
    expect(result.tags).toEqual([]);
    expect(result.page).toBe(1);
  });

  // ─────────────────────────────
  // q 처리
  // ─────────────────────────────

  it("q 정상 값은 그대로 반환된다", () => {
    const result = parseListQuery({ q: "hello" });
    expect(result.q).toBe("hello");
  });

  it("q 가 80자를 초과하면 80자로 자른다", () => {
    // 81자 문자열을 넣으면 80자로 슬라이싱돼야 한다
    const longQ = "a".repeat(81);
    const result = parseListQuery({ q: longQ });
    expect(result.q.length).toBe(80);
    expect(result.q).toBe("a".repeat(80));
  });

  it("q 앞뒤 공백은 trim 된다", () => {
    const result = parseListQuery({ q: "  hello  " });
    expect(result.q).toBe("hello");
  });

  // ─────────────────────────────
  // tags 처리
  // ─────────────────────────────

  it("tags='a,b,c' 전달 시 ['a','b','c'] 반환", () => {
    const result = parseListQuery({ tags: "a,b,c" });
    expect(result.tags).toEqual(["a", "b", "c"]);
  });

  it("tags='a, , b ,' 전달 시 빈 항목 제거 후 ['a','b'] 반환", () => {
    // 공백만인 항목과 끝 콤마는 제거돼야 한다
    const result = parseListQuery({ tags: "a, , b ," });
    expect(result.tags).toEqual(["a", "b"]);
  });

  it("tags='' 전달 시 빈 배열 반환", () => {
    const result = parseListQuery({ tags: "" });
    expect(result.tags).toEqual([]);
  });

  // ─────────────────────────────
  // page 처리
  // ─────────────────────────────

  it("page='abc' 전달 시 1로 fallback 된다", () => {
    const result = parseListQuery({ page: "abc" });
    expect(result.page).toBe(1);
  });

  it("page='0' 전달 시 1로 클램프된다", () => {
    // 0 이하는 유효하지 않으므로 1로 정규화
    const result = parseListQuery({ page: "0" });
    expect(result.page).toBe(1);
  });

  it("page='3' 전달 시 3 반환", () => {
    const result = parseListQuery({ page: "3" });
    expect(result.page).toBe(3);
  });

  // ─────────────────────────────
  // 배열 값 처리 (Next.js searchParams는 string | string[] | undefined)
  // ─────────────────────────────

  it("q 가 배열 ['a', 'b'] 이면 첫 번째 요소 'a' 만 사용한다", () => {
    const result = parseListQuery({ q: ["a", "b"] });
    expect(result.q).toBe("a");
  });

  it("tags 가 배열 ['x,y', 'z'] 이면 첫 번째 요소 'x,y' 를 파싱하여 ['x','y'] 반환", () => {
    // 배열인 경우 첫 번째 문자열만 콤마 분리 처리
    const result = parseListQuery({ tags: ["x,y", "z"] });
    expect(result.tags).toEqual(["x", "y"]);
  });

  // ─────────────────────────────
  // sort 처리
  // ─────────────────────────────

  it("sort 누락 시 기본값 'recent' 반환", () => {
    const result = parseListQuery({});
    expect(result.sort).toBe("recent");
  });

  it("sort='name' 전달 시 'name' 반환", () => {
    const result = parseListQuery({ sort: "name" });
    expect(result.sort).toBe("name");
  });

  it("sort='recent' 전달 시 'recent' 반환", () => {
    const result = parseListQuery({ sort: "recent" });
    expect(result.sort).toBe("recent");
  });

  it("sort='unknown' 전달 시 'recent' 로 fallback 된다", () => {
    const result = parseListQuery({ sort: "unknown" });
    expect(result.sort).toBe("recent");
  });
});
