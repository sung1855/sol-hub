import { describe, it, expect, vi, beforeEach } from "vitest";

// prisma 모듈 전체를 mock — 실제 DB 연결 없이 핸들러 단위 테스트
vi.mock("@/lib/db", () => ({
  prisma: {
    solution: {
      findMany: vi.fn(),
      create: vi.fn(),
    },
  },
}));

// next-auth가 Vitest ESM 환경에서 로드 실패하므로 auth mock 처리
vi.mock("@/lib/auth", () => ({
  auth: vi.fn().mockResolvedValue(null),
}));

// mock 설정 후 핸들러와 mock 인스턴스를 임포트
import { GET, POST } from "./route";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { NextRequest } from "next/server";

// findMany mock 함수 타입 단언
const mockFindMany = prisma.solution.findMany as ReturnType<typeof vi.fn>;
const mockCreate = prisma.solution.create as ReturnType<typeof vi.fn>;
const mockAuth = auth as ReturnType<typeof vi.fn>;

describe("GET /api/solutions", () => {
  beforeEach(() => {
    // 각 테스트 전 mock 상태 초기화
    vi.clearAllMocks();
  });

  it("findMany가 빈 배열을 반환하면 items=[] 과 status 200 을 반환한다", async () => {
    mockFindMany.mockResolvedValue([]);

    const res = await GET(new NextRequest("http://test/api/solutions"));

    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body).toEqual({ items: [] });
  });

  it("findMany가 3건을 반환하면 items.length===3 이고 첫 번째 객체에 slug 필드가 있다", async () => {
    // 시드 데이터와 유사한 더미 솔루션 3건
    const fakeItems = [
      { id: "1", slug: "3d-planner", title: "3D Planner", published: true },
      { id: "2", slug: "kanban-lite", title: "Kanban Lite", published: true },
      { id: "3", slug: "diagram-studio", title: "Diagram Studio", published: true },
    ];
    mockFindMany.mockResolvedValue(fakeItems);

    const res = await GET(new NextRequest("http://test/api/solutions"));

    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.items).toHaveLength(3);
    // 첫 번째 항목에 slug 필드가 존재해야 함
    expect(body.items[0]).toHaveProperty("slug");
  });

  it("findMany가 throw 하면 status 500 과 error.code='internal_error' 를 반환한다", async () => {
    mockFindMany.mockRejectedValue(new Error("DB 연결 실패"));

    const res = await GET(new NextRequest("http://test/api/solutions"));

    expect(res.status).toBe(500);

    const body = await res.json();
    expect(body.error.code).toBe("internal_error");
  });

  it("200 응답에 Cache-Control: no-store 헤더가 포함된다", async () => {
    mockFindMany.mockResolvedValue([]);

    const res = await GET(new NextRequest("http://test/api/solutions"));

    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });
});

// ──────────────────────────────────────────────────────────────
// POST /api/solutions — 솔루션 생성 (관리자 전용)
// ──────────────────────────────────────────────────────────────

// 테스트에 사용할 유효한 솔루션 payload 헬퍼
function makeValidPayload(overrides: Record<string, unknown> = {}) {
  return {
    slug: "test-solution",
    title: "테스트 솔루션",
    summary: "짧은 요약",
    externalUrl: "https://example.com",
    ...overrides,
  };
}

// 관리자 세션 mock 헬퍼
function mockAdminSession() {
  mockAuth.mockResolvedValue({
    user: { id: "admin-id-1", email: "admin@example.com", role: "admin" },
  });
}

describe("POST /api/solutions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("auth() 가 null 이면 401 과 error.code='unauthorized' 를 반환한다", async () => {
    // auth mock 기본값이 null — 명시적 재확인
    mockAuth.mockResolvedValue(null);

    const req = new NextRequest("http://test/api/solutions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(makeValidPayload()),
    });

    const res = await POST(req);
    expect(res.status).toBe(401);

    const body = await res.json();
    expect(body.error.code).toBe("unauthorized");
  });

  it("role 이 admin 이 아닌 세션이면 401 을 반환한다", async () => {
    // role 없는 일반 사용자 세션 mock
    mockAuth.mockResolvedValue({
      user: { id: "user-id-1", email: "user@example.com", role: "user" },
    });

    const req = new NextRequest("http://test/api/solutions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(makeValidPayload()),
    });

    const res = await POST(req);
    expect(res.status).toBe(401);

    const body = await res.json();
    expect(body.error.code).toBe("unauthorized");
  });

  it("잘못된 JSON body 이면 400 과 error.code='invalid_json' 을 반환한다", async () => {
    mockAdminSession();

    // 유효하지 않은 JSON 문자열 전송
    const req = new NextRequest("http://test/api/solutions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{ invalid json }",
    });

    const res = await POST(req);
    expect(res.status).toBe(400);

    const body = await res.json();
    expect(body.error.code).toBe("invalid_json");
  });

  it("validation 실패(빈 slug) 이면 400, error.code='validation_error', fields 포함", async () => {
    mockAdminSession();

    const req = new NextRequest("http://test/api/solutions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(makeValidPayload({ slug: "" })),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);

    const body = await res.json();
    expect(body.error.code).toBe("validation_error");
    expect(body.error.fields).toBeDefined();
    expect(typeof body.error.fields).toBe("object");
  });

  it("정상 입력 + prisma.create 성공 시 201 과 data.slug 를 반환한다", async () => {
    mockAdminSession();

    const payload = makeValidPayload({ slug: "new-solution" });
    const fakeSolution = {
      id: "sol-1",
      ...payload,
      description: null,
      thumbnailUrl: null,
      tags: [],
      published: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    mockCreate.mockResolvedValue(fakeSolution);

    const req = new NextRequest("http://test/api/solutions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const res = await POST(req);
    expect(res.status).toBe(201);

    const body = await res.json();
    expect(body.data.slug).toBe("new-solution");
  });

  it("prisma.create 가 P2002(unique 위반) 이면 409 와 error.code='slug_conflict' 를 반환한다", async () => {
    mockAdminSession();

    // Prisma P2002 에러 시뮬레이션
    const p2002Error = Object.assign(new Error("Unique constraint violation"), {
      code: "P2002",
    });
    mockCreate.mockRejectedValue(p2002Error);

    const req = new NextRequest("http://test/api/solutions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(makeValidPayload()),
    });

    const res = await POST(req);
    expect(res.status).toBe(409);

    const body = await res.json();
    expect(body.error.code).toBe("slug_conflict");
  });

  it("prisma.create 가 일반 에러를 throw 하면 500 과 error.code='internal_error' 를 반환한다", async () => {
    mockAdminSession();
    mockCreate.mockRejectedValue(new Error("DB 연결 끊김"));

    const req = new NextRequest("http://test/api/solutions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(makeValidPayload()),
    });

    const res = await POST(req);
    expect(res.status).toBe(500);

    const body = await res.json();
    expect(body.error.code).toBe("internal_error");
  });
});
