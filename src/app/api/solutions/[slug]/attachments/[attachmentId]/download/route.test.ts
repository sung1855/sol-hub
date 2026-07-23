// src/app/api/solutions/[slug]/attachments/[attachmentId]/download/route.test.ts
// 첨부 다운로드 라우트 테스트 (ADR-0021)
// @vitest-environment node
import { it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/db", () => ({
  prisma: { solutionAttachment: { findFirst: vi.fn() } },
}));
vi.mock("@/lib/auth", () => ({ auth: vi.fn().mockResolvedValue(null) }));
const mockRead = vi.fn();
vi.mock("@/lib/storage", () => ({ getImageStorage: vi.fn(() => ({ read: mockRead })) }));
vi.mock("@/lib/logger", () => ({ logger: { error: vi.fn() } }));

import { GET } from "./route";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { NextRequest } from "next/server";

const mAuth = auth as ReturnType<typeof vi.fn>;
const mFind = prisma.solutionAttachment.findFirst as ReturnType<typeof vi.fn>;

const ctx = () => ({ params: Promise.resolve({ slug: "demo", attachmentId: "at1" }) });
const reqGet = () => new NextRequest("http://t/d");

beforeEach(() => {
  vi.clearAllMocks();
  mAuth.mockResolvedValue(null);
  mockRead.mockResolvedValue(Buffer.from("file-bytes"));
});

it("없는 첨부 404", async () => {
  mFind.mockResolvedValue(null);
  const res = await GET(reqGet(), ctx());
  expect(res.status).toBe(404);
});

it("공개 솔루션 — 원본 파일명으로 Content-Disposition + 본문 반환", async () => {
  mFind.mockResolvedValue({
    key: "22222222-2222-2222-2222-222222222222.pdf",
    filename: "보고서.pdf",
    mime: "application/pdf",
    solution: { published: true },
  });
  const res = await GET(reqGet(), ctx());
  expect(res.status).toBe(200);
  expect(res.headers.get("Content-Type")).toBe("application/pdf");
  const cd = res.headers.get("Content-Disposition") ?? "";
  // PDF는 inline(브라우저 뷰어로 즉시 표시)
  expect(cd).toContain("inline");
  expect(cd).toContain(`filename*=UTF-8''${encodeURIComponent("보고서.pdf")}`);
  const buf = Buffer.from(await res.arrayBuffer());
  expect(buf.toString()).toBe("file-bytes");
});

it("PDF가 아니면 attachment(다운로드)", async () => {
  mFind.mockResolvedValue({
    key: "22222222-2222-2222-2222-222222222222.zip",
    filename: "archive.zip",
    mime: "application/zip",
    solution: { published: true },
  });
  const res = await GET(reqGet(), ctx());
  expect(res.status).toBe(200);
  expect(res.headers.get("Content-Disposition") ?? "").toContain("attachment");
});

it("비공개 솔루션 — 비로그인 401", async () => {
  mFind.mockResolvedValue({
    key: "22222222-2222-2222-2222-222222222222.pdf",
    filename: "secret.pdf",
    mime: "application/pdf",
    solution: { published: false },
  });
  const res = await GET(reqGet(), ctx());
  expect(res.status).toBe(401);
});

it("비공개 솔루션 — 관리자 다운로드 허용", async () => {
  mAuth.mockResolvedValue({ user: { id: "a1", email: "a@x.com", role: "ADMIN" } });
  mFind.mockResolvedValue({
    key: "22222222-2222-2222-2222-222222222222.pdf",
    filename: "secret.pdf",
    mime: "application/pdf",
    solution: { published: false },
  });
  const res = await GET(reqGet(), ctx());
  expect(res.status).toBe(200);
});
