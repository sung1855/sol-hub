// src/lib/validators/solutionAttachment.test.ts
// 첨부파일 검증 스키마 테스트 (ADR-0021)
import { describe, it, expect } from "vitest";
import {
  solutionAttachmentCreateSchema,
  solutionAttachmentUpdateSchema,
} from "./solutionAttachment";

const KEY = "00000000-0000-0000-0000-000000000000.pdf";
const base = {
  url: "/uploads/00000000-0000-0000-0000-000000000000.pdf",
  key: KEY,
  filename: "report.pdf",
  mime: "application/pdf",
  size: 1234,
};

describe("solutionAttachmentCreateSchema", () => {
  it("정상 입력 통과", () => {
    expect(solutionAttachmentCreateSchema.safeParse(base).success).toBe(true);
  });

  it("파일명 경로 구분자/개행 제거", () => {
    const r = solutionAttachmentCreateSchema.safeParse({
      ...base,
      filename: "a/b\\c\nd.pdf",
    });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.filename).toBe("a_b_c_d.pdf");
  });

  it("허용되지 않는 MIME 거부", () => {
    expect(
      solutionAttachmentCreateSchema.safeParse({ ...base, mime: "application/x-msdownload" })
        .success
    ).toBe(false);
  });

  it("잘못된 key(확장자) 거부", () => {
    expect(
      solutionAttachmentCreateSchema.safeParse({
        ...base,
        key: "00000000-0000-0000-0000-000000000000.exe",
      }).success
    ).toBe(false);
  });

  it("50MB 초과 거부", () => {
    expect(
      solutionAttachmentCreateSchema.safeParse({ ...base, size: 50 * 1024 * 1024 + 1 })
        .success
    ).toBe(false);
  });

  it("빈 파일(size 0) 거부", () => {
    expect(solutionAttachmentCreateSchema.safeParse({ ...base, size: 0 }).success).toBe(
      false
    );
  });
});

describe("solutionAttachmentUpdateSchema", () => {
  it("sortOrder만 허용", () => {
    expect(solutionAttachmentUpdateSchema.safeParse({ sortOrder: 3 }).success).toBe(true);
    expect(solutionAttachmentUpdateSchema.safeParse({ sortOrder: -1 }).success).toBe(false);
  });
});
