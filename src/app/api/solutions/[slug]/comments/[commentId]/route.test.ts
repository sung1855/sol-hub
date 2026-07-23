// src/app/api/solutions/[slug]/comments/[commentId]/route.test.ts
// 댓글 삭제 라우트 테스트 (ADR-0020) — 권한 분기
import { it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/db", () => ({
  prisma: {
    solutionComment: { findUnique: vi.fn(), delete: vi.fn() },
  },
}));
vi.mock("@/lib/auth", () => ({ auth: vi.fn().mockResolvedValue(null) }));
vi.mock("@/lib/logger", () => ({ audit: vi.fn(), logger: { error: vi.fn() } }));

import { DELETE } from "./route";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { NextRequest } from "next/server";

const mAuth = auth as ReturnType<typeof vi.fn>;
const mFind = prisma.solutionComment.findUnique as ReturnType<typeof vi.fn>;
const mDelete = prisma.solutionComment.delete as ReturnType<typeof vi.fn>;

const ctx = (commentId = "c1", slug = "demo") => ({
  params: Promise.resolve({ slug, commentId }),
});
const req = () => new NextRequest("http://t/c/c1", { method: "DELETE" });

beforeEach(() => {
  vi.clearAllMocks();
  mAuth.mockResolvedValue(null);
  mDelete.mockResolvedValue({});
});

it("비로그인 401", async () => {
  const res = await DELETE(req(), ctx());
  expect(res.status).toBe(401);
});

it("ADMIN은 타인 댓글도 삭제 가능 (204)", async () => {
  mAuth.mockResolvedValue({ user: { id: "admin1", email: "a@x.com", role: "ADMIN" } });
  mFind.mockResolvedValue({ id: "c1", adminUserId: "other" });
  const res = await DELETE(req(), ctx());
  expect(res.status).toBe(204);
  expect(mDelete).toHaveBeenCalledTimes(1);
});

it("EDITOR는 타인 댓글 삭제 403", async () => {
  mAuth.mockResolvedValue({ user: { id: "ed1", email: "e@x.com", role: "EDITOR" } });
  mFind.mockResolvedValue({ id: "c1", adminUserId: "other" });
  const res = await DELETE(req(), ctx());
  expect(res.status).toBe(403);
  expect(mDelete).not.toHaveBeenCalled();
});

it("EDITOR는 본인 댓글 삭제 가능 (204)", async () => {
  mAuth.mockResolvedValue({ user: { id: "ed1", email: "e@x.com", role: "EDITOR" } });
  mFind.mockResolvedValue({ id: "c1", adminUserId: "ed1" });
  const res = await DELETE(req(), ctx());
  expect(res.status).toBe(204);
  expect(mDelete).toHaveBeenCalledTimes(1);
});

it("없는 댓글 404", async () => {
  mAuth.mockResolvedValue({ user: { id: "admin1", email: "a@x.com", role: "ADMIN" } });
  mFind.mockResolvedValue(null);
  const res = await DELETE(req(), ctx());
  expect(res.status).toBe(404);
});
