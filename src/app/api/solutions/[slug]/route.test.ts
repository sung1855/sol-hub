import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

// prisma 모듈 전체를 mock — 실제 DB 연결 없이 핸들러 단위 테스트
vi.mock("@/lib/db", () => ({
  prisma: {
    solution: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
  },
}));

// next-auth가 Vitest ESM 환경에서 로드 실패하므로 auth mock 처리
vi.mock("@/lib/auth", () => ({
  auth: vi.fn().mockResolvedValue(null),
}));

// mock 설정 후 핸들러와 mock 인스턴스를 임포트
import { GET, PATCH, DELETE } from "./route";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";

// mock 함수 타입 단언
const mockFindFirst = prisma.solution.findFirst as ReturnType<typeof vi.fn>;
const mockFindUnique = prisma.solution.findUnique as ReturnType<typeof vi.fn>;
const mockUpdate = prisma.solution.update as ReturnType<typeof vi.fn>;
const mockDelete = prisma.solution.delete as ReturnType<typeof vi.fn>;
const mockAuth = auth as ReturnType<typeof vi.fn>;

// 관리자 세션 mock 헬퍼
function mockAdminSession() {
  mockAuth.mockResolvedValue({
    user: { id: "admin-id-1", email: "admin@example.com", role: "admin" },
  });
}

// 기존 솔루션 fixture
const existingSolution = {
  id: "sol-1",
  slug: "kanban-lite",
  title: "Kanban Lite",
  summary: "칸반 보드 솔루션",
  description: null,
  thumbnailUrl: null,
  externalUrl: "https://example.com/kanban",
  tags: [],
  published: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe("GET /api/solutions/[slug]", () => {
  beforeEach(() => {
    // 각 테스트 전 mock 상태 초기화
    vi.clearAllMocks();
  });

  it("findFirst가 null을 반환하면 status 404 와 error.code='not_found' 를 반환한다", async () => {
    mockFindFirst.mockResolvedValue(null);

    const res = await GET(
      new NextRequest("http://test/api/solutions/missing"),
      { params: Promise.resolve({ slug: "missing" }) }
    );

    expect(res.status).toBe(404);

    const body = await res.json();
    expect(body.error.code).toBe("not_found");
  });

  it("findFirst가 객체를 반환하면 status 200 이고 body에 slug가 있다", async () => {
    const fakeSolution = {
      id: "abc",
      slug: "3d-planner",
      title: "3D Planner",
      published: true,
    };
    mockFindFirst.mockResolvedValue(fakeSolution);

    const res = await GET(
      new NextRequest("http://test/api/solutions/3d-planner"),
      { params: Promise.resolve({ slug: "3d-planner" }) }
    );

    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body).toHaveProperty("slug", "3d-planner");
  });

  it("findFirst가 throw 하면 status 500 을 반환한다", async () => {
    mockFindFirst.mockRejectedValue(new Error("DB 연결 실패"));

    const res = await GET(
      new NextRequest("http://test/api/solutions/any"),
      { params: Promise.resolve({ slug: "any" }) }
    );

    expect(res.status).toBe(500);

    const body = await res.json();
    expect(body.error.code).toBe("internal_error");
  });

  it("params가 Promise 형태로 전달되어도 await 로 slug 를 정상 추출한다", async () => {
    const fakeSolution = { id: "1", slug: "kanban-lite", title: "Kanban Lite", published: true };
    mockFindFirst.mockResolvedValue(fakeSolution);

    // params를 명시적으로 Promise.resolve 로 감싸서 전달
    const res = await GET(
      new NextRequest("http://test/api/solutions/kanban-lite"),
      { params: Promise.resolve({ slug: "kanban-lite" }) }
    );

    expect(res.status).toBe(200);

    // findFirst가 올바른 slug 인자로 호출됐는지 확인
    expect(mockFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ slug: "kanban-lite" }) })
    );
  });
});

// ──────────────────────────────────────────────────────────────
// PATCH /api/solutions/[slug] — 솔루션 부분 수정
// ──────────────────────────────────────────────────────────────
describe("PATCH /api/solutions/[slug]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("auth() 가 null 이면 401 과 error.code='unauthorized' 를 반환한다", async () => {
    mockAuth.mockResolvedValue(null);

    const req = new NextRequest("http://test/api/solutions/kanban-lite", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "변경된 제목" }),
    });

    const res = await PATCH(req, {
      params: Promise.resolve({ slug: "kanban-lite" }),
    });

    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error.code).toBe("unauthorized");
  });

  it("대상 솔루션이 존재하지 않으면 404 와 error.code='not_found' 를 반환한다", async () => {
    mockAdminSession();
    // findUnique 가 null 반환 → 존재하지 않음
    mockFindUnique.mockResolvedValue(null);

    const req = new NextRequest("http://test/api/solutions/nonexistent", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "변경된 제목" }),
    });

    const res = await PATCH(req, {
      params: Promise.resolve({ slug: "nonexistent" }),
    });

    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error.code).toBe("not_found");
  });

  it("정상 patch 시 200 과 갱신된 data 를 반환한다", async () => {
    mockAdminSession();
    mockFindUnique.mockResolvedValue(existingSolution);

    const updatedSolution = { ...existingSolution, title: "Kanban Lite Pro" };
    mockUpdate.mockResolvedValue(updatedSolution);

    const req = new NextRequest("http://test/api/solutions/kanban-lite", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Kanban Lite Pro" }),
    });

    const res = await PATCH(req, {
      params: Promise.resolve({ slug: "kanban-lite" }),
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.title).toBe("Kanban Lite Pro");
  });

  it("새 slug 가 기존과 충돌하면(P2002) 409 와 error.code='slug_conflict' 를 반환한다", async () => {
    mockAdminSession();
    mockFindUnique.mockResolvedValue(existingSolution);

    const p2002 = Object.assign(new Error("Unique constraint violation"), {
      code: "P2002",
    });
    mockUpdate.mockRejectedValue(p2002);

    const req = new NextRequest("http://test/api/solutions/kanban-lite", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug: "3d-planner" }),
    });

    const res = await PATCH(req, {
      params: Promise.resolve({ slug: "kanban-lite" }),
    });

    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error.code).toBe("slug_conflict");
  });

  it("validation 실패(slug 형식 오류) 이면 400 과 error.code='validation_error' 를 반환한다", async () => {
    mockAdminSession();

    const req = new NextRequest("http://test/api/solutions/kanban-lite", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      // slug에 대문자 포함 → validation 실패
      body: JSON.stringify({ slug: "InvalidSlug" }),
    });

    const res = await PATCH(req, {
      params: Promise.resolve({ slug: "kanban-lite" }),
    });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe("validation_error");
  });
});

// ──────────────────────────────────────────────────────────────
// DELETE /api/solutions/[slug] — 솔루션 삭제
// ──────────────────────────────────────────────────────────────
describe("DELETE /api/solutions/[slug]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("auth() 가 null 이면 401 과 error.code='unauthorized' 를 반환한다", async () => {
    mockAuth.mockResolvedValue(null);

    const req = new NextRequest("http://test/api/solutions/kanban-lite", {
      method: "DELETE",
    });

    const res = await DELETE(req, {
      params: Promise.resolve({ slug: "kanban-lite" }),
    });

    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error.code).toBe("unauthorized");
  });

  it("대상 솔루션이 존재하지 않으면 404 와 error.code='not_found' 를 반환한다", async () => {
    mockAdminSession();
    mockFindUnique.mockResolvedValue(null);

    const req = new NextRequest("http://test/api/solutions/nonexistent", {
      method: "DELETE",
    });

    const res = await DELETE(req, {
      params: Promise.resolve({ slug: "nonexistent" }),
    });

    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error.code).toBe("not_found");
  });

  it("정상 삭제 시 204 를 반환하고 body 가 비어있다", async () => {
    mockAdminSession();
    mockFindUnique.mockResolvedValue(existingSolution);
    mockDelete.mockResolvedValue(existingSolution);

    const req = new NextRequest("http://test/api/solutions/kanban-lite", {
      method: "DELETE",
    });

    const res = await DELETE(req, {
      params: Promise.resolve({ slug: "kanban-lite" }),
    });

    expect(res.status).toBe(204);
    // 204 No Content — body 가 null 이어야 함
    const text = await res.text();
    expect(text).toBe("");
  });

  it("prisma.delete 가 throw 하면 500 과 error.code='internal_error' 를 반환한다", async () => {
    mockAdminSession();
    mockFindUnique.mockResolvedValue(existingSolution);
    mockDelete.mockRejectedValue(new Error("DB 오류"));

    const req = new NextRequest("http://test/api/solutions/kanban-lite", {
      method: "DELETE",
    });

    const res = await DELETE(req, {
      params: Promise.resolve({ slug: "kanban-lite" }),
    });

    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error.code).toBe("internal_error");
  });
});
