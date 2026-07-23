// src/app/api/solutions/[slug]/attachments/route.test.ts
// 첨부 목록/생성 라우트 테스트 (ADR-0021)
import { it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/db", () => ({
  prisma: {
    solution: { findUnique: vi.fn() },
    solutionAttachment: { findMany: vi.fn(), create: vi.fn() },
  },
}));
vi.mock("@/lib/auth", () => ({ auth: vi.fn().mockResolvedValue(null) }));
vi.mock("@/lib/logger", () => ({ audit: vi.fn(), logger: { error: vi.fn() } }));

import { GET, POST } from "./route";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { NextRequest } from "next/server";

const mAuth = auth as ReturnType<typeof vi.fn>;
const mSolFind = prisma.solution.findUnique as ReturnType<typeof vi.fn>;
const mFindMany = prisma.solutionAttachment.findMany as ReturnType<typeof vi.fn>;
const mCreate = prisma.solutionAttachment.create as ReturnType<typeof vi.fn>;

const ctx = (slug = "demo") => ({ params: Promise.resolve({ slug }) });
const validBody = {
  url: "/uploads/22222222-2222-2222-2222-222222222222.pdf",
  key: "22222222-2222-2222-2222-222222222222.pdf",
  filename: "guide.pdf",
  mime: "application/pdf",
  size: 100,
};
function admin() {
  mAuth.mockResolvedValue({ user: { id: "a1", email: "a@x.com", role: "ADMIN" } });
}

beforeEach(() => {
  vi.clearAllMocks();
  mAuth.mockResolvedValue(null);
});

it("GET 공개 — published 솔루션 목록 반환", async () => {
  mSolFind.mockResolvedValue({ id: "sol1", published: true });
  mFindMany.mockResolvedValue([{ id: "at1", filename: "g.pdf" }]);
  const res = await GET(new NextRequest("http://t/a"), ctx());
  expect(res.status).toBe(200);
  const body = await res.json();
  expect(body.data).toHaveLength(1);
});

it("GET 비공개 솔루션 401", async () => {
  mSolFind.mockResolvedValue({ id: "sol1", published: false });
  const res = await GET(new NextRequest("http://t/a"), ctx());
  expect(res.status).toBe(401);
});

it("POST 비로그인 401", async () => {
  const req = new NextRequest("http://t/a", { method: "POST", body: JSON.stringify(validBody) });
  const res = await POST(req, ctx());
  expect(res.status).toBe(401);
  expect(mCreate).not.toHaveBeenCalled();
});

it("POST 관리자 정상 — 201 생성", async () => {
  admin();
  mSolFind.mockResolvedValue({ id: "sol1", createdById: "a1" });
  mCreate.mockResolvedValue({ id: "at9", ...validBody, sortOrder: 0 });
  const req = new NextRequest("http://t/a", { method: "POST", body: JSON.stringify(validBody) });
  const res = await POST(req, ctx());
  expect(res.status).toBe(201);
  expect(mCreate).toHaveBeenCalledTimes(1);
});

it("POST 잘못된 형식(mime) 400", async () => {
  admin();
  const req = new NextRequest("http://t/a", {
    method: "POST",
    body: JSON.stringify({ ...validBody, mime: "application/x-msdownload" }),
  });
  const res = await POST(req, ctx());
  expect(res.status).toBe(400);
  expect(mCreate).not.toHaveBeenCalled();
});
