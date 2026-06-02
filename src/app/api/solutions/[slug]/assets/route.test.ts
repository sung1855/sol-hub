// src/app/api/solutions/[slug]/assets/route.test.ts
// GET /api/solutions/[slug]/assets + POST /api/solutions/[slug]/assets 단위 테스트 — D3
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

// DB mock — createdById 포함 (EDITOR 소유 검사용)
vi.mock("@/lib/db", () => ({
  prisma: {
    solution: {
      findUnique: vi.fn(),
    },
    solutionAsset: {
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

const mockFindUnique = prisma.solution.findUnique as ReturnType<typeof vi.fn>;
const mockFindMany = prisma.solutionAsset.findMany as ReturnType<typeof vi.fn>;
const mockCreate = prisma.solutionAsset.create as ReturnType<typeof vi.fn>;
const mockAuth = auth as ReturnType<typeof vi.fn>;

// 어드민 세션 헬퍼 (SUPERADMIN)
function mockAdminSession() {
  mockAuth.mockResolvedValue({
    user: { id: "admin-1", email: "admin@example.com", role: "SUPERADMIN" },
  });
}

// 공개 솔루션 fixture (createdById null — GET용)
const publishedSolution = { id: "sol-1", published: true, createdById: null };
// 비공개 솔루션 fixture
const unpublishedSolution = { id: "sol-2", published: false, createdById: null };
// EDITOR 소유 솔루션 fixture
const editorOwnedSolution = { id: "sol-3", published: true, createdById: "editor-1" };
// 타인 소유 솔루션 fixture
const otherOwnedSolution = { id: "sol-4", published: true, createdById: "other-user" };

// asset fixture
const assetFixture = {
  id: "asset-1",
  solutionId: "sol-1",
  url: "/uploads/550e8400-e29b-41d4-a716-446655440000.png",
  caption: "스크린샷",
  sortOrder: 0,
  createdAt: new Date(),
};

describe("GET /api/solutions/[slug]/assets", () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it("솔루션이 없으면 404를 반환한다", async () => {
    mockFindUnique.mockResolvedValue(null);

    const res = await GET(
      new NextRequest("http://test/api/solutions/missing/assets"),
      { params: Promise.resolve({ slug: "missing" }) }
    );

    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error.code).toBe("not_found");
  });

  it("비공개 솔루션이면 401을 반환한다", async () => {
    mockFindUnique.mockResolvedValue(unpublishedSolution);

    const res = await GET(
      new NextRequest("http://test/api/solutions/unpublished/assets"),
      { params: Promise.resolve({ slug: "unpublished" }) }
    );

    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error.code).toBe("unauthorized");
  });

  it("공개 솔루션이면 200과 asset 목록을 반환한다", async () => {
    mockFindUnique.mockResolvedValue(publishedSolution);
    mockFindMany.mockResolvedValue([assetFixture]);

    const res = await GET(
      new NextRequest("http://test/api/solutions/nspace/assets"),
      { params: Promise.resolve({ slug: "nspace" }) }
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.data)).toBe(true);
    expect(body.data).toHaveLength(1);
    expect(body.data[0].id).toBe("asset-1");
  });

  it("DB가 throw하면 500을 반환한다", async () => {
    mockFindUnique.mockResolvedValue(publishedSolution);
    mockFindMany.mockRejectedValue(new Error("DB 오류"));

    const res = await GET(
      new NextRequest("http://test/api/solutions/nspace/assets"),
      { params: Promise.resolve({ slug: "nspace" }) }
    );

    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error.code).toBe("internal_error");
  });
});

describe("POST /api/solutions/[slug]/assets", () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it("비인증 요청이면 401을 반환한다", async () => {
    mockAuth.mockResolvedValue(null);

    const req = new NextRequest("http://test/api/solutions/nspace/assets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: "/uploads/a.png" }),
    });

    const res = await POST(req, { params: Promise.resolve({ slug: "nspace" }) });

    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error.code).toBe("unauthorized");
  });

  it("EDITOR가 자기 소유 솔루션에 asset을 POST하면 201을 반환한다", async () => {
    mockAuth.mockResolvedValue({
      user: { id: "editor-1", email: "editor@example.com", role: "EDITOR" },
    });
    // createdById가 자기 id인 솔루션
    mockFindUnique.mockResolvedValue(editorOwnedSolution);
    mockCreate.mockResolvedValue(assetFixture);

    const req = new NextRequest("http://test/api/solutions/nspace/assets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: "/uploads/a.png", caption: "테스트" }),
    });

    const res = await POST(req, { params: Promise.resolve({ slug: "nspace" }) });

    expect(res.status).toBe(201);
  });

  it("EDITOR가 타인 소유 솔루션에 asset을 POST하면 403을 반환한다", async () => {
    mockAuth.mockResolvedValue({
      user: { id: "editor-1", email: "editor@example.com", role: "EDITOR" },
    });
    // createdById가 타인인 솔루션
    mockFindUnique.mockResolvedValue(otherOwnedSolution);

    const req = new NextRequest("http://test/api/solutions/nspace/assets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: "/uploads/a.png" }),
    });

    const res = await POST(req, { params: Promise.resolve({ slug: "nspace" }) });

    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error.code).toBe("forbidden");
  });

  it("EDITOR가 createdById=null 인 솔루션에 asset을 POST하면 403을 반환한다", async () => {
    mockAuth.mockResolvedValue({
      user: { id: "editor-1", email: "editor@example.com", role: "EDITOR" },
    });
    // createdById가 null인 솔루션 (legacy)
    mockFindUnique.mockResolvedValue(publishedSolution);

    const req = new NextRequest("http://test/api/solutions/nspace/assets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: "/uploads/a.png" }),
    });

    const res = await POST(req, { params: Promise.resolve({ slug: "nspace" }) });

    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error.code).toBe("forbidden");
  });

  it("솔루션이 없으면 404를 반환한다", async () => {
    mockAdminSession();
    mockFindUnique.mockResolvedValue(null);

    const req = new NextRequest("http://test/api/solutions/nonexistent/assets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: "/uploads/a.png" }),
    });

    const res = await POST(req, { params: Promise.resolve({ slug: "nonexistent" }) });

    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error.code).toBe("not_found");
  });

  it("url이 없으면 400 validation_error를 반환한다", async () => {
    mockAdminSession();

    const req = new NextRequest("http://test/api/solutions/nspace/assets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ caption: "설명만" }),
    });

    const res = await POST(req, { params: Promise.resolve({ slug: "nspace" }) });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe("validation_error");
  });

  it("url이 잘못된 패턴이면 400을 반환한다", async () => {
    mockAdminSession();

    const req = new NextRequest("http://test/api/solutions/nspace/assets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: "/bad/path.png" }),
    });

    const res = await POST(req, { params: Promise.resolve({ slug: "nspace" }) });

    expect(res.status).toBe(400);
  });

  it("정상 요청이면 201과 생성된 asset을 반환한다", async () => {
    mockAdminSession();
    mockFindUnique.mockResolvedValue({ id: "sol-1" });
    mockCreate.mockResolvedValue(assetFixture);

    const req = new NextRequest("http://test/api/solutions/nspace/assets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: "/uploads/a.png", caption: "도면 평면도", sortOrder: 0 }),
    });

    const res = await POST(req, { params: Promise.resolve({ slug: "nspace" }) });

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.id).toBe("asset-1");
  });

  it("invalid JSON이면 400 invalid_json을 반환한다", async () => {
    mockAdminSession();

    const req = new NextRequest("http://test/api/solutions/nspace/assets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "not-json",
    });

    const res = await POST(req, { params: Promise.resolve({ slug: "nspace" }) });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe("invalid_json");
  });
});
