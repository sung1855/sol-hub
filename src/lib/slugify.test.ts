// src/lib/slugify.test.ts
// slugifyTitle / generateUniqueSolutionSlug 단위 테스트
import { describe, it, expect, vi, beforeEach } from "vitest";

// prisma 모듈 mock — 실제 DB 연결 없이 테스트
vi.mock("@/lib/db", () => ({
  prisma: {
    solution: {
      findUnique: vi.fn(),
    },
    solutionSlugAlias: {
      findUnique: vi.fn(),
    },
  },
}));

import { slugifyTitle, generateUniqueSolutionSlug } from "./slugify";
import { prisma } from "@/lib/db";

const mockSolutionFindUnique = prisma.solution.findUnique as ReturnType<typeof vi.fn>;
const mockAliasFindUnique = prisma.solutionSlugAlias.findUnique as ReturnType<typeof vi.fn>;

// 충돌 없는 상태: solution과 alias 모두 null 반환
function noConflict() {
  mockSolutionFindUnique.mockResolvedValue(null);
  mockAliasFindUnique.mockResolvedValue(null);
}

describe("slugifyTitle", () => {
  it("영문 소문자 title은 그대로 반환한다", () => {
    expect(slugifyTitle("hello-world")).toBe("hello-world");
  });

  it("영문 대문자를 소문자로 변환한다", () => {
    expect(slugifyTitle("My Project")).toBe("my-project");
  });

  it("공백을 하이픈으로 변환한다", () => {
    expect(slugifyTitle("3D Planner")).toBe("3d-planner");
  });

  it("특수문자를 하이픈으로 변환하고 연속 하이픈을 압축한다", () => {
    expect(slugifyTitle("Hello & World!")).toBe("hello-world");
  });

  it("앞뒤 하이픈을 제거한다", () => {
    expect(slugifyTitle("  hello  ")).toBe("hello");
  });

  it("숫자를 포함한 혼합 title을 처리한다", () => {
    expect(slugifyTitle("React 18 + TypeScript 5")).toBe("react-18-typescript-5");
  });

  it("한글 title은 빈 문자열을 반환한다", () => {
    expect(slugifyTitle("한글 제목")).toBe("");
  });

  it("한글과 영문 혼합은 영문 부분만 남긴다", () => {
    // 한글은 제거되고 영문/숫자만 남음
    const result = slugifyTitle("React 앱");
    expect(result).toBe("react");
  });

  it("80자를 초과하면 80자로 자른다", () => {
    const long = "a".repeat(100);
    expect(slugifyTitle(long)).toHaveLength(80);
  });

  it("정확히 80자이면 그대로 반환한다 (경계값)", () => {
    const exactly80 = "a".repeat(80);
    expect(slugifyTitle(exactly80)).toBe(exactly80);
  });

  it("빈 문자열 입력 시 빈 문자열을 반환한다", () => {
    expect(slugifyTitle("")).toBe("");
  });

  it("점(.)·슬래시(/) 등 URL 구분자도 하이픈으로 처리한다", () => {
    expect(slugifyTitle("v1.0.0 / release")).toBe("v1-0-0-release");
  });

  it("NFKD 정규화 후 발음 구별 기호를 제거한다 (예: café → cafe)", () => {
    expect(slugifyTitle("café")).toBe("cafe");
  });

  it("연속 하이픈은 단일 하이픈으로 압축한다", () => {
    expect(slugifyTitle("a---b")).toBe("a-b");
  });
});

describe("generateUniqueSolutionSlug", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("충돌이 없으면 base slug를 그대로 반환한다", async () => {
    noConflict();
    const result = await generateUniqueSolutionSlug("3D Planner");
    expect(result).toBe("3d-planner");
    // DB 조회 1회만 수행 (첫 후보에서 즉시 성공)
    expect(mockSolutionFindUnique).toHaveBeenCalledTimes(1);
    expect(mockAliasFindUnique).toHaveBeenCalledTimes(1);
  });

  it("solution.slug에 충돌이 있으면 -2 접미사를 붙인다", async () => {
    // 첫 번째 호출(base): solution 충돌
    mockSolutionFindUnique
      .mockResolvedValueOnce({ id: "existing-1" }) // base 충돌
      .mockResolvedValue(null); // base-2 충돌 없음
    mockAliasFindUnique.mockResolvedValue(null);

    const result = await generateUniqueSolutionSlug("3D Planner");
    expect(result).toBe("3d-planner-2");
  });

  it("alias에 충돌이 있으면 -2 접미사를 붙인다", async () => {
    mockSolutionFindUnique.mockResolvedValue(null);
    // 첫 번째 호출(base): alias 충돌
    mockAliasFindUnique
      .mockResolvedValueOnce({ id: "alias-1" }) // base alias 충돌
      .mockResolvedValue(null); // base-2 alias 충돌 없음

    const result = await generateUniqueSolutionSlug("3D Planner");
    expect(result).toBe("3d-planner-2");
  });

  it("base와 -2 모두 충돌이면 -3을 반환한다", async () => {
    mockSolutionFindUnique
      .mockResolvedValueOnce({ id: "existing-1" }) // base 충돌
      .mockResolvedValueOnce({ id: "existing-2" }) // base-2 충돌
      .mockResolvedValue(null); // base-3 충돌 없음
    mockAliasFindUnique.mockResolvedValue(null);

    const result = await generateUniqueSolutionSlug("3D Planner");
    expect(result).toBe("3d-planner-3");
  });

  it("한글 title은 폴백 'solution-<hex>' 형식을 반환한다", async () => {
    noConflict();
    const result = await generateUniqueSolutionSlug("한글 제목");
    // solution-<6자 hex> 패턴 확인
    expect(result).toMatch(/^solution-[0-9a-f]{6}$/);
  });

  it("빈 title도 폴백 'solution-<hex>' 형식을 반환한다", async () => {
    noConflict();
    const result = await generateUniqueSolutionSlug("");
    expect(result).toMatch(/^solution-[0-9a-f]{6}$/);
  });

  it("반환된 slug는 slug 규칙(영소문자·숫자·하이픈)을 준수한다", async () => {
    noConflict();
    const result = await generateUniqueSolutionSlug("My Awesome Project 2.0");
    expect(result).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  });
});
