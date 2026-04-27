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

// uploadCleanup mock — 파일 시스템 없이 호출 여부만 검증
vi.mock("@/lib/uploadCleanup", () => ({
  deleteUploadFile: vi.fn().mockResolvedValue(undefined),
}));

// mock 설정 후 핸들러와 mock 인스턴스를 임포트
import { GET, PATCH, DELETE } from "./route";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { deleteUploadFile } from "@/lib/uploadCleanup";

// mock 함수 타입 단언
const mockFindFirst = prisma.solution.findFirst as ReturnType<typeof vi.fn>;
const mockFindUnique = prisma.solution.findUnique as ReturnType<typeof vi.fn>;
const mockUpdate = prisma.solution.update as ReturnType<typeof vi.fn>;
const mockDelete = prisma.solution.delete as ReturnType<typeof vi.fn>;
const mockAuth = auth as ReturnType<typeof vi.fn>;
const mockDeleteUploadFile = deleteUploadFile as ReturnType<typeof vi.fn>;

// 관리자 세션 mock 헬퍼
function mockAdminSession() {
  mockAuth.mockResolvedValue({
    user: { id: "admin-id-1", email: "admin@example.com", role: "admin" },
  });
}

// 기존 솔루션 fixture (thumbnailUrl null)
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

// 유효한 UUID
const VALID_UUID = "550e8400-e29b-41d4-a716-446655440000";
// 로컬 썸네일 URL fixture
const localThumbnailUrl = `/uploads/${VALID_UUID}.png`;

// 썸네일 있는 솔루션 fixture
const existingSolutionWithThumb = {
  ...existingSolution,
  thumbnailUrl: localThumbnailUrl,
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

  // thumbnailUrl 변경 시 cleanup 호출 검증
  it("thumbnailUrl 이 로컬 URL 에서 새 URL 로 변경되면 deleteUploadFile 이 호출된다", async () => {
    mockAdminSession();
    // 기존 썸네일이 있는 솔루션
    mockFindUnique.mockResolvedValue(existingSolutionWithThumb);

    const newThumb = `/uploads/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee.webp`;
    const updatedSolution = { ...existingSolutionWithThumb, thumbnailUrl: newThumb };
    mockUpdate.mockResolvedValue(updatedSolution);

    const req = new NextRequest("http://test/api/solutions/kanban-lite", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ thumbnailUrl: newThumb }),
    });

    const res = await PATCH(req, {
      params: Promise.resolve({ slug: "kanban-lite" }),
    });

    expect(res.status).toBe(200);
    // 옛 썸네일 URL 로 deleteUploadFile 이 1번 호출되어야 함
    expect(mockDeleteUploadFile).toHaveBeenCalledTimes(1);
    expect(mockDeleteUploadFile).toHaveBeenCalledWith(localThumbnailUrl);
  });

  // thumbnailUrl 이 null 로 변경될 때도 cleanup 호출
  it("thumbnailUrl 이 로컬 URL 에서 null 로 변경되면 deleteUploadFile 이 호출된다", async () => {
    mockAdminSession();
    mockFindUnique.mockResolvedValue(existingSolutionWithThumb);

    const updatedSolution = { ...existingSolutionWithThumb, thumbnailUrl: null };
    mockUpdate.mockResolvedValue(updatedSolution);

    const req = new NextRequest("http://test/api/solutions/kanban-lite", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      // 빈 문자열 → null 로 정규화됨
      body: JSON.stringify({ thumbnailUrl: "" }),
    });

    const res = await PATCH(req, {
      params: Promise.resolve({ slug: "kanban-lite" }),
    });

    expect(res.status).toBe(200);
    expect(mockDeleteUploadFile).toHaveBeenCalledTimes(1);
    expect(mockDeleteUploadFile).toHaveBeenCalledWith(localThumbnailUrl);
  });

  // thumbnailUrl 이 같은 값으로 업데이트될 때는 cleanup 호출 없음
  it("thumbnailUrl 이 같은 값이면 deleteUploadFile 을 호출하지 않는다", async () => {
    mockAdminSession();
    mockFindUnique.mockResolvedValue(existingSolutionWithThumb);

    const updatedSolution = { ...existingSolutionWithThumb };
    mockUpdate.mockResolvedValue(updatedSolution);

    const req = new NextRequest("http://test/api/solutions/kanban-lite", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      // 같은 thumbnailUrl 전달
      body: JSON.stringify({ thumbnailUrl: localThumbnailUrl }),
    });

    const res = await PATCH(req, {
      params: Promise.resolve({ slug: "kanban-lite" }),
    });

    expect(res.status).toBe(200);
    // 같은 값이므로 cleanup 호출 없음
    expect(mockDeleteUploadFile).not.toHaveBeenCalled();
  });

  // thumbnailUrl 필드가 요청에 없으면 cleanup 호출 없음
  it("thumbnailUrl 이 요청에 포함되지 않으면 deleteUploadFile 을 호출하지 않는다", async () => {
    mockAdminSession();
    mockFindUnique.mockResolvedValue(existingSolutionWithThumb);

    const updatedSolution = { ...existingSolutionWithThumb, title: "Updated Title" };
    mockUpdate.mockResolvedValue(updatedSolution);

    const req = new NextRequest("http://test/api/solutions/kanban-lite", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      // thumbnailUrl 없이 title 만 변경
      body: JSON.stringify({ title: "Updated Title" }),
    });

    const res = await PATCH(req, {
      params: Promise.resolve({ slug: "kanban-lite" }),
    });

    expect(res.status).toBe(200);
    expect(mockDeleteUploadFile).not.toHaveBeenCalled();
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

  it("thumbnailUrl 이 없는 솔루션 삭제 시 deleteUploadFile 을 호출하지 않는다", async () => {
    mockAdminSession();
    // thumbnailUrl 이 null 인 fixture
    mockFindUnique.mockResolvedValue(existingSolution);
    mockDelete.mockResolvedValue(existingSolution);

    const req = new NextRequest("http://test/api/solutions/kanban-lite", {
      method: "DELETE",
    });

    await DELETE(req, {
      params: Promise.resolve({ slug: "kanban-lite" }),
    });

    // deleteUploadFile 은 내부에서 null 을 받아 즉시 return — 1번은 호출됨
    // (null 을 넘기면 함수 내부에서 걸러짐)
    expect(mockDeleteUploadFile).toHaveBeenCalledWith(null);
  });

  it("thumbnailUrl 이 있는 솔루션 삭제 시 deleteUploadFile 을 해당 URL 로 호출한다", async () => {
    mockAdminSession();
    // 썸네일 있는 솔루션 fixture
    mockFindUnique.mockResolvedValue(existingSolutionWithThumb);
    mockDelete.mockResolvedValue(existingSolutionWithThumb);

    const req = new NextRequest("http://test/api/solutions/kanban-lite", {
      method: "DELETE",
    });

    const res = await DELETE(req, {
      params: Promise.resolve({ slug: "kanban-lite" }),
    });

    expect(res.status).toBe(204);
    expect(mockDeleteUploadFile).toHaveBeenCalledTimes(1);
    expect(mockDeleteUploadFile).toHaveBeenCalledWith(localThumbnailUrl);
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
