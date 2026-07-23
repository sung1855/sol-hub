// src/lib/sampleDescription.test.ts
import { describe, it, expect } from "vitest";
import { buildSampleDescription, categoryEmoji } from "./sampleDescription";

describe("buildSampleDescription", () => {
  it("제목·요약·카테고리·태그를 출력에 반영한다", () => {
    const md = buildSampleDescription({
      title: "테스트솔루션",
      summary: "한 줄 요약입니다.",
      tags: ["react", "ts"],
      categoryName: "생산성",
    });
    expect(md).toContain("테스트솔루션");
    expect(md).toContain("한 줄 요약입니다.");
    expect(md).toContain("생산성");
    expect(md).toContain("`#react`");
    expect(md).toContain("`#ts`");
  });

  it("주요 섹션 헤딩(이모지 포함)을 포함한다", () => {
    const md = buildSampleDescription({ title: "X", summary: "", tags: [] });
    expect(md).toContain("## 📋 개요");
    expect(md).toContain("## ✨ 주요 기능");
    expect(md).toContain("## 🚀 사용 방법");
    expect(md).toContain("## 💡 활용 예시");
  });

  it("빈 입력도 예외 없이 골격을 생성한다", () => {
    const md = buildSampleDescription({ title: "", summary: "", tags: [] });
    expect(md.length).toBeGreaterThan(0);
    expect(md).toContain("## 📋 개요");
    // 태그 없으면 관련 태그 섹션 미포함
    expect(md).not.toContain("관련 태그");
  });

  it("상단에 H1 제목 중복을 넣지 않는다", () => {
    const md = buildSampleDescription({ title: "제목", summary: "요약", tags: [] });
    expect(md.startsWith("# ")).toBe(false);
  });

  it("대분류에 맞는 이모지를 개요에 반영한다", () => {
    const md = buildSampleDescription({
      title: "X",
      summary: "요약",
      tags: [],
      categoryName: "생산성",
    });
    expect(md).toContain("⚡");
  });
});

describe("categoryEmoji", () => {
  it("분류 키워드별 이모지 매핑", () => {
    expect(categoryEmoji("개발자 도구")).toBe("🛠️");
    expect(categoryEmoji("그래픽·3D")).toBe("🎨");
    expect(categoryEmoji("생산성")).toBe("⚡");
    expect(categoryEmoji("협업")).toBe("🤝");
  });
  it("미지정/미매칭은 기본 이모지", () => {
    expect(categoryEmoji(null)).toBe("📦");
    expect(categoryEmoji("기타분류")).toBe("📦");
  });
});
