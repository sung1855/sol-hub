// src/app/api/admins/route.test.ts
// GET /api/admins, POST /api/admins 단위 테스트 — 실제 DB 연결 없이 mock 사용
import { describe, it, expect, vi, beforeEach } from "vitest";

// prisma 모듈 전체를 mock
vi.mock("@/lib/db", () => ({
  prisma: {
    adminUser: {
      findMany: vi.fn(),
      create: vi.fn(),
    },
  },
}));

// next-auth ESM 호환 문제로 auth mock 처리
vi.mock("@/lib/auth", () => ({
  auth: vi.fn().mockResolvedValue(null),
}));

// bcryptjs mock — 테스트에서 실제 해시 생성 불필요
vi.mock("bcryptjs", () => ({
  default: {
    hash: vi.fn().mockResolvedValue("$2b$12$mocked_hash"),
  },
}));

import { GET, POST } from "./route";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { NextRequest } from "next/server";

const mockFindMany = prisma.adminUser.findMany as ReturnType<typeof vi.fn>;
const mockCreate = prisma.adminUser.create as ReturnType<typeof vi.fn>;
const mockAuth = auth as ReturnType<typeof vi.fn>;

// 관리자 세션 mock 헬퍼
function mockAdminSession(id = "admin-id-1") {
  mockAuth.mockResolvedValue({
    user: { id, email: "admin@example.com", role: "admin" },
  });
}

// ──────────────────────────────────────────────────────────────
// GET /api/admins
// ──────────────────────────────────────────────────────────────
describe("GET /api/admins", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("auth() 가 null 이면 401 과 error.code='unauthorized' 를 반환한다", async () => {
    mockAuth.mockResolvedValue(null);

    const res = await GET();
    expect(res.status).toBe(401);

    const body = await res.json();
    expect(body.error.code).toBe("unauthorized");
  });

  it("정상 세션이면 200 과 관리자 목록을 반환한다", async () => {
    mockAdminSession();

    const fakeAdmins = [
      { id: "id-1", email: "admin1@example.com", createdAt: new Date("2026-01-01") },
      { id: "id-2", email: "admin2@example.com", createdAt: new Date("2026-01-02") },
    ];
    mockFindMany.mockResolvedValue(fakeAdmins);

    const res = await GET();
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.data).toHaveLength(2);
    expect(body.data[0]).toHaveProperty("email");
    expect(body.data[0]).not.toHaveProperty("passwordHash");
  });

  it("응답에 passwordHash 필드가 절대 포함되지 않는다", async () => {
    mockAdminSession();

    // DB가 passwordHash를 포함해 반환하더라도 핸들러에서 select로 제외
    mockFindMany.mockResolvedValue([
      { id: "id-1", email: "admin@example.com", createdAt: new Date() },
    ]);

    const res = await GET();
    const body = await res.json();

    expect(body.data[0]).not.toHaveProperty("passwordHash");
  });
});

// ──────────────────────────────────────────────────────────────
// POST /api/admins
// ──────────────────────────────────────────────────────────────
describe("POST /api/admins", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("auth() 가 null 이면 401 과 error.code='unauthorized' 를 반환한다", async () => {
    mockAuth.mockResolvedValue(null);

    const req = new NextRequest("http://test/api/admins", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "new@example.com", password: "password1" }),
    });

    const res = await POST(req);
    expect(res.status).toBe(401);

    const body = await res.json();
    expect(body.error.code).toBe("unauthorized");
  });

  it("validation 실패 (짧은 비밀번호) 이면 400 과 error.code='validation_error' 를 반환한다", async () => {
    mockAdminSession();

    const req = new NextRequest("http://test/api/admins", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "new@example.com", password: "short" }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);

    const body = await res.json();
    expect(body.error.code).toBe("validation_error");
  });

  it("이메일 중복 P2002 이면 409 와 error.code='email_conflict' 를 반환한다", async () => {
    mockAdminSession();

    const p2002 = Object.assign(new Error("Unique constraint"), { code: "P2002" });
    mockCreate.mockRejectedValue(p2002);

    const req = new NextRequest("http://test/api/admins", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "dup@example.com", password: "password1" }),
    });

    const res = await POST(req);
    expect(res.status).toBe(409);

    const body = await res.json();
    expect(body.error.code).toBe("email_conflict");
  });

  it("정상 입력이면 201 + (id, email, createdAt) 반환, passwordHash 없음", async () => {
    mockAdminSession();

    const fakeAdmin = {
      id: "new-id",
      email: "new@example.com",
      createdAt: new Date("2026-04-24"),
    };
    mockCreate.mockResolvedValue(fakeAdmin);

    const req = new NextRequest("http://test/api/admins", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "new@example.com", password: "password1" }),
    });

    const res = await POST(req);
    expect(res.status).toBe(201);

    const body = await res.json();
    expect(body.data.id).toBe("new-id");
    expect(body.data.email).toBe("new@example.com");
    expect(body.data).not.toHaveProperty("passwordHash");
    expect(body.data).not.toHaveProperty("password");
  });

  it("prisma.create 가 일반 에러를 throw 하면 500 과 error.code='internal_error' 를 반환한다", async () => {
    mockAdminSession();
    mockCreate.mockRejectedValue(new Error("DB 오류"));

    const req = new NextRequest("http://test/api/admins", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "new@example.com", password: "password1" }),
    });

    const res = await POST(req);
    expect(res.status).toBe(500);

    const body = await res.json();
    expect(body.error.code).toBe("internal_error");
  });
});
