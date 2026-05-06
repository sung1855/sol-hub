// src/app/api/categories/route.test.ts
// GET /api/categories, POST /api/categories 단위 테스트
import { describe, it, expect, vi, beforeEach } from "vitest";

// prisma 전체 mock
vi.mock("@/lib/db", () => ({
  prisma: {
    category: {
      findMany: vi.fn(),
      create: vi.fn(),
    },
  },
}));

// auth mock
vi.mock("@/lib/auth", () => ({
  auth: vi.fn().mockResolvedValue(null),
}));

import { GET, POST } from "./route";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { NextRequest } from "next/server";

const mockFindMany = prisma.category.findMany as ReturnType<typeof vi.fn>;
const mockCreate = prisma.category.create as ReturnType<typeof vi.fn>;
const mockAuth = auth as ReturnType<typeof vi.fn>;

// SUPERADMIN 세션 mock 헬퍼
function mockSuperAdminSession() {
  mockAuth.mockResolvedValue({
    user: { id: "admin-1", email: "admin@example.com", role: "SUPERADMIN" },
  });
}

// ADMIN 세션 mock 헬퍼
function mockAdminSession() {
  mockAuth.mockResolvedValue({
    user: { id: "admin-2", email: "admin2@example.com", role: "ADMIN" },
  });
}

// EDITOR 세션 mock 헬퍼 (카테고리 CUD 불가)
function mockEditorSession() {
  mockAuth.mockResolvedValue({
    user: { id: "editor-1", email: "editor@example.com", role: "EDITOR" },
  });
}

describe("GET /api/categories", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("카테고리 목록을 200으로 반환한다", async () => {
    const fakeCategories = [
      { id: "cat-1", slug: "developer-tools", name: "개발자 도구", sortOrder: 10, _count: { solutions: 3 } },
      { id: "cat-2", slug: "productivity", name: "생산성", sortOrder: 30, _count: { solutions: 1 } },
    ];
    mockFindMany.mockResolvedValue(fakeCategories);

    const res = await GET();

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toHaveLength(2);
    expect(body.data[0].slug).toBe("developer-tools");
  });

  it("findMany 실패 시 500 과 error.code='internal_error' 를 반환한다", async () => {
    mockFindMany.mockRejectedValue(new Error("DB 오류"));

    const res = await GET();

    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error.code).toBe("internal_error");
  });
});

describe("POST /api/categories", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const validPayload = { slug: "new-cat", name: "새 카테고리", sortOrder: 50 };

  it("인증 없으면 403 을 반환한다", async () => {
    mockAuth.mockResolvedValue(null);

    const req = new NextRequest("http://test/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(validPayload),
    });

    const res = await POST(req);
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error.code).toBe("forbidden");
  });

  it("EDITOR 역할은 403 을 반환한다", async () => {
    mockEditorSession();

    const req = new NextRequest("http://test/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(validPayload),
    });

    const res = await POST(req);
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error.code).toBe("forbidden");
  });

  it("ADMIN 역할은 카테고리 생성 가능 (201)", async () => {
    mockAdminSession();
    const fakeCreated = { id: "cat-new", ...validPayload, createdAt: new Date(), updatedAt: new Date() };
    mockCreate.mockResolvedValue(fakeCreated);

    const req = new NextRequest("http://test/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(validPayload),
    });

    const res = await POST(req);
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.slug).toBe("new-cat");
  });

  it("SUPERADMIN 역할은 카테고리 생성 가능 (201)", async () => {
    mockSuperAdminSession();
    const fakeCreated = { id: "cat-new2", ...validPayload, createdAt: new Date(), updatedAt: new Date() };
    mockCreate.mockResolvedValue(fakeCreated);

    const req = new NextRequest("http://test/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(validPayload),
    });

    const res = await POST(req);
    expect(res.status).toBe(201);
  });

  it("잘못된 JSON body 이면 400 과 error.code='invalid_json' 을 반환한다", async () => {
    mockSuperAdminSession();

    const req = new NextRequest("http://test/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{ invalid }",
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe("invalid_json");
  });

  it("validation 실패(빈 slug) 이면 400 과 error.code='validation_error' 를 반환한다", async () => {
    mockSuperAdminSession();

    const req = new NextRequest("http://test/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug: "", name: "이름" }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe("validation_error");
  });

  it("P2002 slug 중복 시 409 과 error.code='slug_conflict' 를 반환한다", async () => {
    mockSuperAdminSession();
    mockCreate.mockRejectedValue(Object.assign(new Error("Unique"), { code: "P2002" }));

    const req = new NextRequest("http://test/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(validPayload),
    });

    const res = await POST(req);
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error.code).toBe("slug_conflict");
  });

  it("일반 에러 시 500 과 error.code='internal_error' 를 반환한다", async () => {
    mockSuperAdminSession();
    mockCreate.mockRejectedValue(new Error("DB 다운"));

    const req = new NextRequest("http://test/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(validPayload),
    });

    const res = await POST(req);
    expect(res.status).toBe(500);
  });
});
