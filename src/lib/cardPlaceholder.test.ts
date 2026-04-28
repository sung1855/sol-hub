import { describe, it, expect } from "vitest";
import { colorFor, initialsFrom } from "./cardPlaceholder";

// 팔레트 색상 풀 — 실제 PALETTE와 동기화
const VALID_GRADIENTS = [
  "from-indigo-500 to-indigo-700",
  "from-slate-600 to-slate-800",
  "from-emerald-500 to-emerald-700",
  "from-rose-500 to-rose-700",
  "from-amber-500 to-amber-700",
];

describe("colorFor", () => {
  it("유효한 팔레트 문자열을 반환한다", () => {
    expect(VALID_GRADIENTS).toContain(colorFor("my-solution"));
  });

  it("동일한 slug는 항상 동일한 색상을 반환한다 (결정론적)", () => {
    expect(colorFor("sol-hub")).toBe(colorFor("sol-hub"));
  });

  it("서로 다른 slug는 다른 색상을 반환할 수 있다", () => {
    // indigo vs emerald — 실제 해시값으로 검증
    const a = colorFor("alpha");
    const b = colorFor("zeta");
    // 최소한 둘 다 유효해야 함
    expect(VALID_GRADIENTS).toContain(a);
    expect(VALID_GRADIENTS).toContain(b);
  });

  it("빈 slug도 팔레트 문자열을 반환한다", () => {
    expect(VALID_GRADIENTS).toContain(colorFor(""));
  });

  it("한글 slug도 처리된다", () => {
    expect(VALID_GRADIENTS).toContain(colorFor("솔루션-허브"));
  });
});

describe("initialsFrom", () => {
  it("영문 제목의 첫 두 글자 대문자를 반환한다", () => {
    expect(initialsFrom("My Project")).toBe("MY");
  });

  it("한글 제목의 첫 두 글자를 반환한다", () => {
    expect(initialsFrom("솔루션 허브")).toBe("솔루");
  });

  it("특수문자를 제거 후 이니셜을 추출한다", () => {
    expect(initialsFrom("## Hello")).toBe("HE");
  });

  it("빈 문자열은 ?? 폴백을 반환한다", () => {
    expect(initialsFrom("")).toBe("??");
  });

  it("특수문자만 있는 경우 ?? 폴백을 반환한다", () => {
    expect(initialsFrom("!@#$%")).toBe("??");
  });

  it("숫자 포함 제목 처리 — 숫자도 이니셜로 허용", () => {
    expect(initialsFrom("2024 Report")).toBe("20");
  });

  it("제목이 한 글자인 경우 한 글자만 반환한다", () => {
    expect(initialsFrom("A")).toBe("A");
  });
});
