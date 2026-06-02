import { describe, it, expect, vi, beforeEach } from "vitest";

// prisma 모듈 전체를 mock — 실제 DB 연결 없이 핸들러 단위 테스트
// $transaction 포함
vi.mock("@/lib/db", () => ({
  prisma: {
    solution: {
      findMany: vi.fn(),
      create: vi.fn(),
      count: vi.fn(),
    },
    solutionSlugAlias: {
      findUnique: vi.fn(),
    },
    solutionLink: {
      create: vi.fn(),
    },
    $transaction: vi.fn(),
  },
}));


// next-auth가 Vitest ESM 환경에서 로드 실패하므로 auth mock 처리
vi.mock("@/lib/auth", () => ({
  auth: vi.fn().mockResolvedValue(null),
}));

// slugify 모듈 mock — 자동 slug 생성 동작을 제어
vi.mock("@/lib/slugify", () => ({
  generateUniqueSolutionSlug: vi.fn().mockResolvedValue("auto-generated-slug"),
}));

// mock 설정 후 핸들러와 mock 인스턴스를 임포트
import { GET, POST } from "./route";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { generateUniqueSolutionSlug } from "@/lib/slugify";
import { NextRequest } from "next/server";

// mock 함수 타입 단언
const mockFindMany = prisma.solution.findMany as ReturnType<typeof vi.fn>;
const mockCount = prisma.solution.count as ReturnType<typeof vi.fn>;
const mockTransaction = prisma.$transaction as ReturnType<typeof vi.fn>;
const mockCreate = prisma.solution.create as ReturnType<typeof vi.fn>;
const mockAliasFindUnique = prisma.solutionSlugAlias.findUnique as ReturnType<typeof vi.fn>;
const mockAuth = auth as ReturnType<typeof vi.fn>;
const mockGenerateSlug = generateUniqueSolutionSlug as ReturnType<typeof vi.fn>;

// $transaction이 배열 인자를 받아 각 Promise를 실행하는 기본 구현
function setupTransaction(items: unknown[], total: number) {
  mockFindMany.mockResolvedValue(items);
  mockCount.mockResolvedValue(total);
  // $transaction([findManyPromise, countPromise]) 형태를 처리
  mockTransaction.mockImplementation((arr: Promise<unknown>[]) =>
    Promise.all(arr)
  );
}

describe("GET /api/solutions", () => {
  beforeEach(() => {
    // 각 테스트 전 mock 상태 초기화
    vi.clearAllMocks();
  });

  it("findMany가 빈 배열을 반환하면 items=[], total=0, pageCount=1, page=1, pageSize=12 를 반환한다", async () => {
    setupTransaction([], 0);

    const res = await GET(new NextRequest("http://test/api/solutions"));

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.items).toEqual([]);
    expect(body.total).toBe(0);
    expect(body.pageCount).toBe(1);
    expect(body.page).toBe(1);
    expect(body.pageSize).toBe(12);
  });

  it("findMany가 3건을 반환하면 items.length===3, total===3, pageCount===1, 첫 번째에 slug 필드", async () => {
    // 시드 데이터와 유사한 더미 솔루션 3건
    const fakeItems = [
      { id: "1", slug: "3d-planner", title: "3D Planner", published: true },
      { id: "2", slug: "kanban-lite", title: "Kanban Lite", published: true },
      { id: "3", slug: "diagram-studio", title: "Diagram Studio", published: true },
    ];
    setupTransaction(fakeItems, 3);

    const res = await GET(new NextRequest("http://test/api/solutions"));

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.items).toHaveLength(3);
    expect(body.total).toBe(3);
    expect(body.pageCount).toBe(1);
    // 첫 번째 항목에 slug 필드가 존재해야 함
    expect(body.items[0]).toHaveProperty("slug");
  });

  it("$transaction 내부 findMany 가 throw 하면 status 500 과 error.code='internal_error' 를 반환한다", async () => {
    // $transaction 자체가 실패하는 상황 시뮬레이션
    mockTransaction.mockRejectedValue(new Error("DB 연결 실패"));

    const res = await GET(new NextRequest("http://test/api/solutions"));

    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error.code).toBe("internal_error");
  });

  it("200 응답에 Cache-Control: no-store 헤더가 포함된다", async () => {
    setupTransaction([], 0);

    const res = await GET(new NextRequest("http://test/api/solutions"));

    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });

  it("q 파라미터 전달 시 findMany 가 OR 조건(title+summary contains)을 받는다", async () => {
    setupTransaction([], 0);

    await GET(new NextRequest("http://test/api/solutions?q=planner"));

    // $transaction에 전달된 배열의 첫 번째 원소(findMany call) 확인
    const findManyCallArgs = mockFindMany.mock.calls[0][0];
    expect(findManyCallArgs.where.AND).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          OR: expect.arrayContaining([
            { title: { contains: "planner", mode: "insensitive" } },
            { summary: { contains: "planner", mode: "insensitive" } },
          ]),
        }),
      ])
    );
  });

  it("tags=foo,bar 전달 시 findMany 가 tags.hasEvery=['foo','bar'] 조건을 받는다", async () => {
    setupTransaction([], 0);

    await GET(new NextRequest("http://test/api/solutions?tags=foo,bar"));

    const findManyCallArgs = mockFindMany.mock.calls[0][0];
    expect(findManyCallArgs.where.AND).toEqual(
      expect.arrayContaining([
        { tags: { hasEvery: ["foo", "bar"] } },
      ])
    );
  });

  it("page=2&pageSize=5 전달 시 skip=5, take=5 로 findMany 를 호출한다", async () => {
    setupTransaction([], 0);

    await GET(new NextRequest("http://test/api/solutions?page=2&pageSize=5"));

    const findManyCallArgs = mockFindMany.mock.calls[0][0];
    expect(findManyCallArgs.skip).toBe(5);
    expect(findManyCallArgs.take).toBe(5);
  });

  it("pageSize=999 전달 시 50으로 클램프되어 take=50 으로 findMany 를 호출한다", async () => {
    setupTransaction([], 0);

    await GET(new NextRequest("http://test/api/solutions?pageSize=999"));

    const findManyCallArgs = mockFindMany.mock.calls[0][0];
    expect(findManyCallArgs.take).toBe(50);
  });

  it("sort 파라미터 무관하게 findMany 가 orderBy { createdAt: 'desc' } 를 받는다 (정렬 고정)", async () => {
    setupTransaction([], 0);

    await GET(new NextRequest("http://test/api/solutions"));

    const findManyCallArgs = mockFindMany.mock.calls[0][0];
    expect(findManyCallArgs.orderBy).toEqual({ createdAt: "desc" });
  });

  it("q 가 80자를 초과하면 400 과 error.code='validation_error' 를 반환한다", async () => {
    const longQ = "a".repeat(81);

    const res = await GET(
      new NextRequest(`http://test/api/solutions?q=${encodeURIComponent(longQ)}`)
    );

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe("validation_error");
  });

  it("category=developer-tools 전달 시 findMany 가 category.slug 조건을 받는다", async () => {
    setupTransaction([], 0);

    await GET(new NextRequest("http://test/api/solutions?category=developer-tools"));

    const findManyCallArgs = mockFindMany.mock.calls[0][0];
    // where에 category: { slug: "developer-tools" } 가 포함되어야 함
    expect(findManyCallArgs.where).toMatchObject({
      category: { slug: "developer-tools" },
    });
  });

  it("category 파라미터 미전달 시 category 조건이 where 에 없다", async () => {
    setupTransaction([], 0);

    await GET(new NextRequest("http://test/api/solutions"));

    const findManyCallArgs = mockFindMany.mock.calls[0][0];
    // category 키 자체가 없어야 함 (undefined 또는 key 없음)
    expect(findManyCallArgs.where).not.toHaveProperty("category");
  });

  it("존재하지 않는 category slug 전달 시 빈 배열과 total=0 을 반환한다", async () => {
    setupTransaction([], 0);

    const res = await GET(new NextRequest("http://test/api/solutions?category=nonexistent-slug"));

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.items).toEqual([]);
    expect(body.total).toBe(0);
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
    links: [{ label: "프로젝트 열기", url: "https://example.com" }],
    ...overrides,
  };
}

// 관리자 세션 mock 헬퍼
function mockAdminSession() {
  mockAuth.mockResolvedValue({
    user: { id: "admin-id-1", email: "admin@example.com", role: "ADMIN" },
  });
}

describe("POST /api/solutions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // alias 충돌 없는 상태가 기본 — 각 케이스에서 필요 시 재설정
    mockAliasFindUnique.mockResolvedValue(null);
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
      slug: "new-solution",
      title: "테스트 솔루션",
      summary: "짧은 요약",
      description: null,
      thumbnailUrl: null,
      tags: [],
      published: true,
      createdAt: new Date(),
      updatedAt: new Date(),
      createdById: "admin-id-1",
      links: [{ id: "sl-1", label: "프로젝트 열기", url: "https://example.com", sortOrder: 0 }],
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
    // createdById가 세션 사용자 id로 설정되어야 함
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ createdById: "admin-id-1" }),
      })
    );
    // links가 create 데이터에 포함되어야 함
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          links: expect.objectContaining({ create: expect.any(Array) }),
        }),
      })
    );
  });

  it("links 4개 전달 시 400 과 error.code='validation_error' 를 반환한다", async () => {
    mockAdminSession();

    const req = new NextRequest("http://test/api/solutions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        makeValidPayload({
          links: [
            { label: "링크1", url: "https://a.example.com" },
            { label: "링크2", url: "https://b.example.com" },
            { label: "링크3", url: "https://c.example.com" },
            { label: "링크4", url: "https://d.example.com" },
          ],
        })
      ),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe("validation_error");
  });

  it("links 빈 배열 전달 시 201 로 성공한다 (0개 등록 허용)", async () => {
    mockAdminSession();

    mockCreate.mockResolvedValue({
      id: "sol-empty-links",
      slug: "no-links",
      title: "테스트 솔루션",
      summary: "짧은 요약",
      description: null,
      thumbnailUrl: null,
      tags: [],
      published: true,
      createdAt: new Date(),
      updatedAt: new Date(),
      createdById: "admin-id-1",
      links: [],
    });

    const req = new NextRequest("http://test/api/solutions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(makeValidPayload({ slug: "no-links", links: [] })),
    });

    const res = await POST(req);
    expect(res.status).toBe(201);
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

  it("slug 가 이미 alias 로 존재하면 409 와 error.code='slug_conflict' 를 반환한다", async () => {
    mockAdminSession();
    // 해당 slug 가 alias 테이블에 이미 존재 (이전 슬러그)
    mockAliasFindUnique.mockResolvedValue({
      id: "alias-1",
      oldSlug: "test-solution",
      solutionId: "sol-99",
      createdAt: new Date(),
    });

    const req = new NextRequest("http://test/api/solutions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(makeValidPayload({ slug: "test-solution" })),
    });

    const res = await POST(req);
    expect(res.status).toBe(409);

    const body = await res.json();
    expect(body.error.code).toBe("slug_conflict");
    // alias 충돌이므로 prisma.create 는 호출되지 않아야 함
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it("slug 미제공 시 generateUniqueSolutionSlug 를 호출하고 자동 생성된 slug로 201 을 반환한다", async () => {
    mockAdminSession();
    // slug 없이 payload 구성
    const { slug: _slug, ...payloadWithoutSlug } = makeValidPayload();
    const autoSlug = "auto-generated-slug";
    mockGenerateSlug.mockResolvedValue(autoSlug);

    const fakeSolution = {
      id: "sol-auto",
      slug: autoSlug,
      title: payloadWithoutSlug.title,
      summary: payloadWithoutSlug.summary,
      description: null,
      thumbnailUrl: null,
      tags: [],
      published: true,
      createdAt: new Date(),
      updatedAt: new Date(),
      createdById: "admin-id-1",
      links: [{ id: "sl-auto", label: "프로젝트 열기", url: "https://example.com", sortOrder: 0 }],
    };
    mockCreate.mockResolvedValue(fakeSolution);

    const req = new NextRequest("http://test/api/solutions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payloadWithoutSlug),
    });

    const res = await POST(req);
    expect(res.status).toBe(201);

    const body = await res.json();
    // 응답에 자동 생성된 slug가 포함되어야 함
    expect(body.data.slug).toBe(autoSlug);
    // generateUniqueSolutionSlug 가 title을 인자로 호출되었는지 확인
    expect(mockGenerateSlug).toHaveBeenCalledWith(payloadWithoutSlug.title);
    // alias 충돌 가드는 slug 미제공 시 수행하지 않아야 함
    expect(mockAliasFindUnique).not.toHaveBeenCalled();
  });

  it("slug 미제공 + alias 충돌 가드 미수행 확인 — generateUniqueSolutionSlug 만 사용한다", async () => {
    mockAdminSession();
    const { slug: _slug, ...payloadWithoutSlug } = makeValidPayload();
    mockGenerateSlug.mockResolvedValue("title-based-slug");

    const fakeSolution = {
      id: "sol-2",
      slug: "title-based-slug",
      title: payloadWithoutSlug.title,
      summary: payloadWithoutSlug.summary,
      description: null,
      thumbnailUrl: null,
      tags: [],
      published: true,
      createdAt: new Date(),
      updatedAt: new Date(),
      createdById: "admin-id-1",
      links: [],
    };
    mockCreate.mockResolvedValue(fakeSolution);

    const req = new NextRequest("http://test/api/solutions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payloadWithoutSlug),
    });

    await POST(req);

    // slug 자동 생성 경로는 alias 테이블을 직접 조회하지 않음
    // (generateUniqueSolutionSlug 내부에서 이미 충돌 확인 완료)
    expect(mockAliasFindUnique).not.toHaveBeenCalled();
  });
});
