// src/app/api/admins/[id]/role/route.test.ts
// PATCH /api/admins/[id]/role 단위 테스트
import { describe, it, expect, vi, beforeEach } from "vitest";

// prisma mock
vi.mock("@/lib/db", () => ({
  prisma: {
    adminUser: {
      findUnique: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
    },
  },
}));

// next-auth ESM 호환 문제로 auth mock
vi.mock("@/lib/auth", () => ({
  auth: vi.fn().mockResolvedValue(null),
}));

import { PATCH } from "./route";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { NextRequest } from "next/server";

const mockFindUnique = prisma.adminUser.findUnique as ReturnType<typeof vi.fn>;
const mockUpdate = prisma.adminUser.update as ReturnType<typeof vi.fn>;
const mockCount = prisma.adminUser.count as ReturnType<typeof vi.fn>;
const mockAuth = auth as ReturnType<typeof vi.fn>;

// 세션 mock 헬퍼
function mockSession(role: "SUPERADMIN" | "ADMIN" | "EDITOR", id = "actor-id") {
  mockAuth.mockResolvedValue({
    user: { id, email: "admin@example.com", role },
  });
}

// params Promise 헬퍼
function makeParams(id: string): { params: Promise<{ id: string }> } {
  return { params: Promise.resolve({ id }) };
}

// ──────────────────────────────────────────────────────────────
// PATCH /api/admins/[id]/role
// ──────────────────────────────────────────────────────────────
describe("PATCH /api/admins/[id]/role", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("auth() 가 null 이면 401 을 반환한다", async () => {
    mockAuth.mockResolvedValue(null);

    const req = new NextRequest("http://test/api/admins/target-id/role", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: "ADMIN" }),
    });

    const res = await PATCH(req, makeParams("target-id"));
    expect(res.status).toBe(401);
  });

  it("ADMIN 세션이면 403 forbidden 을 반환한다", async () => {
    mockSession("ADMIN");

    const req = new NextRequest("http://test/api/admins/target-id/role", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: "EDITOR" }),
    });

    const res = await PATCH(req, makeParams("target-id"));
    expect(res.status).toBe(403);

    const body = await res.json();
    expect(body.error.code).toBe("forbidden");
  });

  it("EDITOR 세션이면 403 forbidden 을 반환한다", async () => {
    mockSession("EDITOR");

    const req = new NextRequest("http://test/api/admins/target-id/role", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: "ADMIN" }),
    });

    const res = await PATCH(req, makeParams("target-id"));
    expect(res.status).toBe(403);
  });

  it("잘못된 role 값이면 400 validation_error 를 반환한다", async () => {
    mockSession("SUPERADMIN");

    const req = new NextRequest("http://test/api/admins/target-id/role", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: "MODERATOR" }),
    });

    const res = await PATCH(req, makeParams("target-id"));
    expect(res.status).toBe(400);

    const body = await res.json();
    expect(body.error.code).toBe("validation_error");
  });

  it("대상 관리자가 없으면 404 를 반환한다", async () => {
    mockSession("SUPERADMIN");
    mockFindUnique.mockResolvedValue(null);

    const req = new NextRequest("http://test/api/admins/nonexistent-id/role", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: "ADMIN" }),
    });

    const res = await PATCH(req, makeParams("nonexistent-id"));
    expect(res.status).toBe(404);
  });

  it("마지막 SUPERADMIN 강등 시 400 last_superadmin_locked 를 반환한다", async () => {
    mockSession("SUPERADMIN", "actor-id");

    const fakeTarget = { id: "target-id", email: "super@example.com", role: "SUPERADMIN" };
    mockFindUnique.mockResolvedValue(fakeTarget);
    // SUPERADMIN 수 1명 — 마지막
    mockCount.mockResolvedValue(1);

    const req = new NextRequest("http://test/api/admins/target-id/role", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: "ADMIN" }),
    });

    const res = await PATCH(req, makeParams("target-id"));
    expect(res.status).toBe(400);

    const body = await res.json();
    expect(body.error.code).toBe("last_superadmin_locked");
  });

  it("SUPERADMIN이 2명일 때 한 명 강등은 성공한다 (200)", async () => {
    mockSession("SUPERADMIN", "actor-id");

    const fakeTarget = { id: "target-id", email: "super2@example.com", role: "SUPERADMIN" };
    mockFindUnique.mockResolvedValue(fakeTarget);
    // SUPERADMIN 수 2명
    mockCount.mockResolvedValue(2);
    mockUpdate.mockResolvedValue({ ...fakeTarget, role: "ADMIN" });

    const req = new NextRequest("http://test/api/admins/target-id/role", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: "ADMIN" }),
    });

    const res = await PATCH(req, makeParams("target-id"));
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.data.role).toBe("ADMIN");
  });

  it("ADMIN → SUPERADMIN 승격은 성공한다 (200, count 불필요)", async () => {
    mockSession("SUPERADMIN", "actor-id");

    const fakeTarget = { id: "target-id", email: "admin@example.com", role: "ADMIN" };
    mockFindUnique.mockResolvedValue(fakeTarget);
    // ADMIN → SUPERADMIN은 강등이 아니므로 count 호출 없음
    mockUpdate.mockResolvedValue({ ...fakeTarget, role: "SUPERADMIN" });

    const req = new NextRequest("http://test/api/admins/target-id/role", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: "SUPERADMIN" }),
    });

    const res = await PATCH(req, makeParams("target-id"));
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.data.role).toBe("SUPERADMIN");
  });
});
