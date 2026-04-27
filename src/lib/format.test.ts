import { describe, it, expect } from "vitest";
import { truncate, slugify } from "./format";

describe("truncate", () => {
  it("max보다 짧은 문자열은 그대로 반환한다", () => {
    expect(truncate("hello", 10)).toBe("hello");
  });

  it("max와 길이가 같으면 그대로 반환한다", () => {
    expect(truncate("hello", 5)).toBe("hello");
  });

  it("max보다 긴 문자열은 잘라내고 말줄임표를 붙인다", () => {
    expect(truncate("hello world", 5)).toBe("hello…");
  });

  it("max가 0이면 빈 문자열을 반환한다", () => {
    expect(truncate("hello", 0)).toBe("");
  });

  it("max가 음수이면 빈 문자열을 반환한다", () => {
    expect(truncate("hello", -1)).toBe("");
  });

  it("빈 문자열에 max를 적용하면 그대로 빈 문자열이다", () => {
    expect(truncate("", 10)).toBe("");
  });
});

describe("slugify", () => {
  it("공백을 하이픈으로 변환한다", () => {
    expect(slugify("Hello World")).toBe("hello-world");
  });

  it("앞뒤 공백을 제거한다", () => {
    expect(slugify("  hello  ")).toBe("hello");
  });

  it("밑줄을 하이픈으로 변환한다", () => {
    expect(slugify("hello_world")).toBe("hello-world");
  });

  it("특수 문자를 제거한다", () => {
    expect(slugify("hello! world?")).toBe("hello-world");
  });

  it("연속 하이픈을 단일 하이픈으로 압축한다", () => {
    expect(slugify("hello   world")).toBe("hello-world");
  });

  it("이미 슬러그 형식이면 그대로 반환한다", () => {
    expect(slugify("hello-world")).toBe("hello-world");
  });
});
