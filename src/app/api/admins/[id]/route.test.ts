// src/app/api/admins/[id]/route.test.ts
// PATCH /api/admins/[id], DELETE /api/admins/[id] 단위 테스트
import { describe, it, expect, vi, beforeEach } from "vitest";

// prisma mock
vi.mock("@/lib/db", () => ({
  prisma: {
    adminUser: {
      findUnique: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
  },
}));

// next-auth ESM 호환 문제로 auth mock
vi.mock("@/lib/auth", () => ({
  auth: vi.fn().mockResolvedValue(null),
}));

// bcryptjs mock
vi.mock("bcryptjs", () => ({
  default: {
    hash: vi.fn().mockResolvedValue("$2b$12$mocked_hash"),
  },
}));

import { PATCH, DELETE } from "./route";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { NextRequest } from "next/server";

const mockFindUnique = prisma.adminUser.findUnique as ReturnType<typeof vi.fn>;
const mockUpdate = prisma.adminUser.update as ReturnType<typeof vi.fn>;
const mockDelete = prisma.adminUser.delete as ReturnType<typeof vi.fn>;
const mockAuth = auth as ReturnType<typeof vi.fn>;

// 관리자 세션 mock 헬퍼
function mockAdminSession(id = "actor-id-1") {
  mockAuth.mockResolvedValue({
    user: { id, email: "admin@example.com", role: "admin" },
  });
}

// params Promise 헬퍼
function makeParams(id: string): { params: Promise<{ id: string }> } {
  return { params: Promise.resolve({ id }) };
}

// ──────────────────────────────────────────────────────────────
// PATCH /api/admins/[id] — 비밀번호 변경
// ──────────────────────────────────────────────────────────────
describe("PATCH /api/admins/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("auth() 가 null 이면 401 과 error.code='unauthorized' 를 반환한다", async () => {
    mockAuth.mockResolvedValue(null);

    const req = new NextRequest("http://test/api/admins/target-id", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: "newpassword1" }),
    });

    const res = await PATCH(req, makeParams("target-id"));
    expect(res.status).toBe(401);

    const body = await res.json();
    expect(body.error.code).toBe("unauthorized");
  });

  it("validation 실패 (짧은 비밀번호) 이면 400 과 error.code='validation_error' 를 반환한다", async () => {
    mockAdminSession();

    const req = new NextRequest("http://test/api/admins/target-id", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: "short" }),
    });

    const res = await PATCH(req, makeParams("target-id"));
    expect(res.status).toBe(400);

    const body = await res.json();
    expect(body.error.code).toBe("validation_error");
  });

  it("대상 관리자가 없으면 404 와 error.code='not_found' 를 반환한다", async () => {
    mockAdminSession();
    mockFindUnique.mockResolvedValue(null);

    const req = new NextRequest("http://test/api/admins/nonexistent-id", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: "newpassword1" }),
    });

    const res = await PATCH(req, makeParams("nonexistent-id"));
    expect(res.status).toBe(404);

    const body = await res.json();
    expect(body.error.code).toBe("not_found");
  });

  it("정상 요청이면 200 과 (id, email) 반환, passwordHash 없음", async () => {
    mockAdminSession();

    const fakeAdmin = { id: "target-id", email: "target@example.com" };
    mockFindUnique.mockResolvedValue(fakeAdmin);
    mockUpdate.mockResolvedValue({ ...fakeAdmin, passwordHash: "$2b$12$hash" });

    const req = new NextRequest("http://test/api/admins/target-id", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: "newpassword1" }),
    });

    const res = await PATCH(req, makeParams("target-id"));
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.data.id).toBe("target-id");
    expect(body.data).not.toHaveProperty("passwordHash");
    expect(body.data).not.toHaveProperty("password");
  });
});

// ──────────────────────────────────────────────────────────────
// DELETE /api/admins/[id] — 관리자 삭제
// ──────────────────────────────────────────────────────────────
describe("DELETE /api/admins/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("auth() 가 null 이면 401 과 error.code='unauthorized' 를 반환한다", async () => {
    mockAuth.mockResolvedValue(null);

    const req = new NextRequest("http://test/api/admins/target-id", {
      method: "DELETE",
    });

    const res = await DELETE(req, makeParams("target-id"));
    expect(res.status).toBe(401);

    const body = await res.json();
    expect(body.error.code).toBe("unauthorized");
  });

  it("자기 자신을 삭제하려 하면 400 과 error.code='cannot_delete_self' 를 반환한다", async () => {
    // 액터 id = 삭제 대상 id
    mockAdminSession("self-id");

    const req = new NextRequest("http://test/api/admins/self-id", {
      method: "DELETE",
    });

    const res = await DELETE(req, makeParams("self-id"));
    expect(res.status).toBe(400);

    const body = await res.json();
    expect(body.error.code).toBe("cannot_delete_self");
  });

  it("대상 관리자가 없으면 404 와 error.code='not_found' 를 반환한다", async () => {
    mockAdminSession("actor-id");
    mockFindUnique.mockResolvedValue(null);

    const req = new NextRequest("http://test/api/admins/nonexistent-id", {
      method: "DELETE",
    });

    const res = await DELETE(req, makeParams("nonexistent-id"));
    expect(res.status).toBe(404);

    const body = await res.json();
    expect(body.error.code).toBe("not_found");
  });

  it("정상 삭제 시 204 를 반환한다", async () => {
    mockAdminSession("actor-id");

    const fakeAdmin = { id: "target-id", email: "target@example.com" };
    mockFindUnique.mockResolvedValue(fakeAdmin);
    mockDelete.mockResolvedValue(fakeAdmin);

    const req = new NextRequest("http://test/api/admins/target-id", {
      method: "DELETE",
    });

    const res = await DELETE(req, makeParams("target-id"));
    expect(res.status).toBe(204);
  });
});
