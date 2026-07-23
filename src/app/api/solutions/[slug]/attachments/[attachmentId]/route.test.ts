// src/app/api/solutions/[slug]/attachments/[attachmentId]/route.test.ts
// 첨부 수정/삭제 권한 테스트 (ADR-0021)
import { it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/db", () => ({
  prisma: {
    solutionAttachment: { findFirst: vi.fn(), update: vi.fn(), delete: vi.fn() },
  },
}));
vi.mock("@/lib/auth", () => ({ auth: vi.fn().mockResolvedValue(null) }));
vi.mock("@/lib/uploadCleanup", () => ({ deleteUploadFile: vi.fn() }));
vi.mock("@/lib/logger", () => ({ logger: { error: vi.fn() } }));

import { PATCH, DELETE } from "./route";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { deleteUploadFile } from "@/lib/uploadCleanup";
import { NextRequest } from "next/server";

const mAuth = auth as ReturnType<typeof vi.fn>;
const mFind = prisma.solutionAttachment.findFirst as ReturnType<typeof vi.fn>;
const mDelete = prisma.solutionAttachment.delete as ReturnType<typeof vi.fn>;
const mUpdate = prisma.solutionAttachment.update as ReturnType<typeof vi.fn>;
const mCleanup = deleteUploadFile as ReturnType<typeof vi.fn>;

const ctx = () => ({ params: Promise.resolve({ slug: "demo", attachmentId: "at1" }) });

beforeEach(() => {
  vi.clearAllMocks();
  mAuth.mockResolvedValue(null);
});

it("DELETE 비로그인 401", async () => {
  const res = await DELETE(new NextRequest("http://t/a", { method: "DELETE" }), ctx());
  expect(res.status).toBe(401);
});

it("DELETE EDITOR 타인 솔루션 403", async () => {
  mAuth.mockResolvedValue({ user: { id: "ed1", email: "e@x.com", role: "EDITOR" } });
  mFind.mockResolvedValue({
    id: "at1",
    url: "/uploads/x.pdf",
    solution: { createdById: "other" },
  });
  const res = await DELETE(new NextRequest("http://t/a", { method: "DELETE" }), ctx());
  expect(res.status).toBe(403);
  expect(mDelete).not.toHaveBeenCalled();
});

it("DELETE ADMIN 정상 — 204 + 파일 정리", async () => {
  mAuth.mockResolvedValue({ user: { id: "a1", email: "a@x.com", role: "ADMIN" } });
  mFind.mockResolvedValue({
    id: "at1",
    url: "/uploads/22222222-2222-2222-2222-222222222222.pdf",
    solution: { createdById: "other" },
  });
  mDelete.mockResolvedValue({});
  const res = await DELETE(new NextRequest("http://t/a", { method: "DELETE" }), ctx());
  expect(res.status).toBe(204);
  expect(mCleanup).toHaveBeenCalledWith(
    "/uploads/22222222-2222-2222-2222-222222222222.pdf"
  );
});

it("PATCH sortOrder 정상 — 200", async () => {
  mAuth.mockResolvedValue({ user: { id: "a1", email: "a@x.com", role: "ADMIN" } });
  mFind.mockResolvedValue({ id: "at1", solution: { createdById: "a1" } });
  mUpdate.mockResolvedValue({ id: "at1", sortOrder: 2 });
  const req = new NextRequest("http://t/a", {
    method: "PATCH",
    body: JSON.stringify({ sortOrder: 2 }),
  });
  const res = await PATCH(req, ctx());
  expect(res.status).toBe(200);
});
