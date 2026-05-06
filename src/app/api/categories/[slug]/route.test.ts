// src/app/api/categories/[slug]/route.test.ts
// PATCH /api/categories/[slug], DELETE /api/categories/[slug] 단위 테스트
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/db", () => ({
  prisma: {
    category: {
      update: vi.fn(),
      delete: vi.fn(),
    },
  },
}));

vi.mock("@/lib/auth", () => ({
  auth: vi.fn().mockResolvedValue(null),
}));

import { PATCH, DELETE } from "./route";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { NextRequest } from "next/server";

const mockUpdate = prisma.category.update as ReturnType<typeof vi.fn>;
const mockDelete = prisma.category.delete as ReturnType<typeof vi.fn>;
const mockAuth = auth as ReturnType<typeof vi.fn>;

/** params 헬퍼 — Next.js 16 App Router params는 Promise */
function makeParams(slug: string) {
  return { params: Promise.resolve({ slug }) };
}

function mockSuperAdmin() {
  mockAuth.mockResolvedValue({
    user: { id: "admin-1", email: "admin@example.com", role: "SUPERADMIN" },
  });
}

function mockEditor() {
  mockAuth.mockResolvedValue({
    user: { id: "editor-1", email: "editor@example.com", role: "EDITOR" },
  });
}

describe("PATCH /api/categories/[slug]", () => {
  beforeEach(() => vi.clearAllMocks());

  it("인증 없으면 403", async () => {
    mockAuth.mockResolvedValue(null);
    const req = new NextRequest("http://test/api/categories/developer-tools", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "수정됨" }),
    });
    const res = await PATCH(req, makeParams("developer-tools"));
    expect(res.status).toBe(403);
  });

  it("EDITOR 는 403", async () => {
    mockEditor();
    const req = new NextRequest("http://test/api/categories/developer-tools", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "수정됨" }),
    });
    const res = await PATCH(req, makeParams("developer-tools"));
    expect(res.status).toBe(403);
  });

  it("SUPERADMIN + 정상 입력 시 200 반환", async () => {
    mockSuperAdmin();
    const fake = { id: "cat-1", slug: "developer-tools", name: "수정됨", sortOrder: 10, createdAt: new Date(), updatedAt: new Date() };
    mockUpdate.mockResolvedValue(fake);

    const req = new NextRequest("http://test/api/categories/developer-tools", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "수정됨" }),
    });

    const res = await PATCH(req, makeParams("developer-tools"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.name).toBe("수정됨");
  });

  it("빈 body 이면 400 과 no_changes", async () => {
    mockSuperAdmin();

    const req = new NextRequest("http://test/api/categories/developer-tools", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });

    const res = await PATCH(req, makeParams("developer-tools"));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe("no_changes");
  });

  it("P2025 not found 시 404", async () => {
    mockSuperAdmin();
    mockUpdate.mockRejectedValue(Object.assign(new Error("Not found"), { code: "P2025" }));

    const req = new NextRequest("http://test/api/categories/nonexistent", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "업데이트" }),
    });

    const res = await PATCH(req, makeParams("nonexistent"));
    expect(res.status).toBe(404);
  });

  it("P2002 slug 중복 시 409", async () => {
    mockSuperAdmin();
    mockUpdate.mockRejectedValue(Object.assign(new Error("Unique"), { code: "P2002" }));

    const req = new NextRequest("http://test/api/categories/developer-tools", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug: "existing-slug" }),
    });

    const res = await PATCH(req, makeParams("developer-tools"));
    expect(res.status).toBe(409);
  });
});

describe("DELETE /api/categories/[slug]", () => {
  beforeEach(() => vi.clearAllMocks());

  it("인증 없으면 403", async () => {
    mockAuth.mockResolvedValue(null);
    const req = new NextRequest("http://test/api/categories/developer-tools", {
      method: "DELETE",
    });
    const res = await DELETE(req, makeParams("developer-tools"));
    expect(res.status).toBe(403);
  });

  it("EDITOR 는 403", async () => {
    mockEditor();
    const req = new NextRequest("http://test/api/categories/developer-tools", {
      method: "DELETE",
    });
    const res = await DELETE(req, makeParams("developer-tools"));
    expect(res.status).toBe(403);
  });

  it("SUPERADMIN + 정상 slug 시 200 반환", async () => {
    mockSuperAdmin();
    mockDelete.mockResolvedValue({ id: "cat-1", slug: "developer-tools" });

    const req = new NextRequest("http://test/api/categories/developer-tools", {
      method: "DELETE",
    });
    const res = await DELETE(req, makeParams("developer-tools"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.slug).toBe("developer-tools");
  });

  it("P2025 not found 시 404", async () => {
    mockSuperAdmin();
    mockDelete.mockRejectedValue(Object.assign(new Error("Not found"), { code: "P2025" }));

    const req = new NextRequest("http://test/api/categories/nonexistent", {
      method: "DELETE",
    });
    const res = await DELETE(req, makeParams("nonexistent"));
    expect(res.status).toBe(404);
  });

  it("일반 에러 시 500", async () => {
    mockSuperAdmin();
    mockDelete.mockRejectedValue(new Error("DB 오류"));

    const req = new NextRequest("http://test/api/categories/developer-tools", {
      method: "DELETE",
    });
    const res = await DELETE(req, makeParams("developer-tools"));
    expect(res.status).toBe(500);
  });
});
