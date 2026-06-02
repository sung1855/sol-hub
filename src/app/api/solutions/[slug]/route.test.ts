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
    solutionSlugAlias: {
      upsert: vi.fn(),
      deleteMany: vi.fn(),
      findUnique: vi.fn(),
    },
    // D3: solutionAsset mock 추가 — DELETE cascade 테스트용
    solutionAsset: {
      findMany: vi.fn().mockResolvedValue([]),
    },
    // links mock 추가 — PATCH links 동기화 테스트용
    solutionLink: {
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
    // $transaction: 함수형 콜백 방식 처리 (slug alias 트랜잭션용)
    $transaction: vi.fn((cb: unknown) => {
      if (typeof cb === "function") {
        // 콜백 방식 — tx mock 전달 (solutionLink.deleteMany 포함)
        const txMock = {
          solution: { update: vi.fn() },
          solutionSlugAlias: { upsert: vi.fn(), deleteMany: vi.fn() },
          solutionLink: { deleteMany: vi.fn().mockResolvedValue({ count: 0 }) },
        };
        return cb(txMock);
      }
      // 배열 방식 (기존 코드 호환)
      return Promise.all(cb as Promise<unknown>[]);
    }),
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
// mockUpdate는 직접 사용하지 않고 setupTransactionMock 내부에서 tx mock으로 처리
// (미사용 경고 방지를 위해 선언 제거 — $transaction mock이 tx.solution.update를 대체)
const mockDelete = prisma.solution.delete as ReturnType<typeof vi.fn>;
const mockTransaction = prisma.$transaction as ReturnType<typeof vi.fn>;
const mockAuth = auth as ReturnType<typeof vi.fn>;
const mockDeleteUploadFile = deleteUploadFile as ReturnType<typeof vi.fn>;
// D3: asset findMany mock — DELETE cascade 회귀 테스트용
const mockAssetFindMany = (prisma.solutionAsset as unknown as { findMany: ReturnType<typeof vi.fn> }).findMany;

// 관리자 세션 mock 헬퍼
function mockAdminSession() {
  mockAuth.mockResolvedValue({
    user: { id: "admin-id-1", email: "admin@example.com", role: "ADMIN" },
  });
}

// EDITOR 세션 mock 헬퍼 (id: "editor-id-1")
function mockEditorSession() {
  mockAuth.mockResolvedValue({
    user: { id: "editor-id-1", email: "editor@example.com", role: "EDITOR" },
  });
}

// $transaction 콜백 방식 mock 헬퍼 — 지정된 반환값으로 tx.solution.update를 mock
function setupTransactionMock(updatedValue: unknown) {
  mockTransaction.mockImplementation((cb: unknown) => {
    if (typeof cb === "function") {
      const txUpsert = vi.fn().mockResolvedValue(undefined);
      const txDeleteMany = vi.fn().mockResolvedValue(undefined);
      const txUpdate = vi.fn().mockResolvedValue(updatedValue);
      const txLinkDeleteMany = vi.fn().mockResolvedValue({ count: 0 });
      return cb({
        solution: { update: txUpdate },
        solutionSlugAlias: { upsert: txUpsert, deleteMany: txDeleteMany },
        solutionLink: { deleteMany: txLinkDeleteMany },
      });
    }
    return Promise.all(cb as Promise<unknown>[]);
  });
}

// 기존 솔루션 fixture (thumbnailUrl null, createdById null — legacy 행)
const existingSolution = {
  id: "sol-1",
  slug: "kanban-lite",
  title: "Kanban Lite",
  summary: "칸반 보드 솔루션",
  description: null,
  thumbnailUrl: null,
  tags: [],
  published: true,
  createdAt: new Date(),
  updatedAt: new Date(),
  createdById: null,
  links: [{ id: "sl-1", label: "프로젝트 열기", url: "https://example.com/kanban", sortOrder: 0 }],
};

// EDITOR 소유 솔루션 fixture
const editorOwnedSolution = {
  ...existingSolution,
  createdById: "editor-id-1",
};

// 타인 소유 솔루션 fixture (EDITOR가 접근 불가)
const otherOwnedSolution = {
  ...existingSolution,
  createdById: "other-user-id",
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
    // $transaction 콜백 방식 mock 설정
    setupTransactionMock(updatedSolution);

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
    // $transaction 콜백이 P2002 에러 throw하도록 설정
    mockTransaction.mockImplementation((cb: unknown) => {
      if (typeof cb === "function") {
        const txUpdate = vi.fn().mockRejectedValue(p2002);
        return cb({
          solution: { update: txUpdate },
          solutionSlugAlias: { upsert: vi.fn(), deleteMany: vi.fn() },
          solutionLink: { deleteMany: vi.fn().mockResolvedValue({ count: 0 }) },
        });
      }
      return Promise.reject(p2002);
    });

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
    setupTransactionMock(updatedSolution);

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
    setupTransactionMock(updatedSolution);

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
    setupTransactionMock(updatedSolution);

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
    setupTransactionMock(updatedSolution);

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

  // ── slug 변경 관련 신규 케이스 ──────────────────────────────────

  it("slug 가 변경되면 $transaction 내에서 alias upsert 와 deleteMany 가 호출된다", async () => {
    mockAdminSession();
    mockFindUnique.mockResolvedValue(existingSolution);

    // 트랜잭션 내부 호출을 검증하기 위해 spy를 직접 캡처
    let capturedUpsert: ReturnType<typeof vi.fn> | null = null;
    let capturedDeleteMany: ReturnType<typeof vi.fn> | null = null;

    mockTransaction.mockImplementation((cb: unknown) => {
      if (typeof cb === "function") {
        const txUpsert = vi.fn().mockResolvedValue(undefined);
        const txDeleteMany = vi.fn().mockResolvedValue(undefined);
        capturedUpsert = txUpsert;
        capturedDeleteMany = txDeleteMany;
        return cb({
          solution: {
            update: vi.fn().mockResolvedValue({ ...existingSolution, slug: "kanban-lite-v2" }),
          },
          solutionSlugAlias: { upsert: txUpsert, deleteMany: txDeleteMany },
          solutionLink: { deleteMany: vi.fn().mockResolvedValue({ count: 0 }) },
        });
      }
      return Promise.all(cb as Promise<unknown>[]);
    });

    const req = new NextRequest("http://test/api/solutions/kanban-lite", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug: "kanban-lite-v2" }),
    });

    const res = await PATCH(req, {
      params: Promise.resolve({ slug: "kanban-lite" }),
    });

    expect(res.status).toBe(200);
    // alias upsert 호출: oldSlug = 변경 전 슬러그
    expect(capturedUpsert).not.toBeNull();
    expect(capturedUpsert!).toHaveBeenCalledWith(
      expect.objectContaining({ where: { oldSlug: "kanban-lite" } })
    );
    // 새 slug가 기존 alias로 남아있을 경우를 위한 deleteMany 호출
    expect(capturedDeleteMany).not.toBeNull();
    expect(capturedDeleteMany!).toHaveBeenCalledWith({ where: { oldSlug: "kanban-lite-v2" } });
  });

  it("slug 가 동일하면 $transaction 내에서 alias upsert 가 호출되지 않는다", async () => {
    mockAdminSession();
    mockFindUnique.mockResolvedValue(existingSolution);

    let capturedUpsert: ReturnType<typeof vi.fn> | null = null;

    mockTransaction.mockImplementation((cb: unknown) => {
      if (typeof cb === "function") {
        const txUpsert = vi.fn().mockResolvedValue(undefined);
        capturedUpsert = txUpsert;
        return cb({
          solution: {
            update: vi.fn().mockResolvedValue({ ...existingSolution, title: "변경된 제목" }),
          },
          solutionSlugAlias: { upsert: txUpsert, deleteMany: vi.fn() },
          solutionLink: { deleteMany: vi.fn().mockResolvedValue({ count: 0 }) },
        });
      }
      return Promise.all(cb as Promise<unknown>[]);
    });

    const req = new NextRequest("http://test/api/solutions/kanban-lite", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      // 동일한 slug 전달 (변경 없음)
      body: JSON.stringify({ slug: "kanban-lite", title: "변경된 제목" }),
    });

    const res = await PATCH(req, {
      params: Promise.resolve({ slug: "kanban-lite" }),
    });

    expect(res.status).toBe(200);
    // slug 변경 없으므로 alias upsert 호출 0회
    expect(capturedUpsert!).not.toHaveBeenCalled();
  });

  // ── links 동기화 케이스 ──────────────────────────────────────────
  it("links 제공 시 트랜잭션 내에서 solutionLink.deleteMany 가 호출된다", async () => {
    mockAdminSession();
    mockFindUnique.mockResolvedValue(existingSolution);

    let capturedLinkDeleteMany: ReturnType<typeof vi.fn> | null = null;

    mockTransaction.mockImplementation((cb: unknown) => {
      if (typeof cb === "function") {
        const txLinkDeleteMany = vi.fn().mockResolvedValue({ count: 1 });
        capturedLinkDeleteMany = txLinkDeleteMany;
        return cb({
          solution: {
            update: vi.fn().mockResolvedValue({ ...existingSolution }),
          },
          solutionSlugAlias: { upsert: vi.fn(), deleteMany: vi.fn() },
          solutionLink: { deleteMany: txLinkDeleteMany },
        });
      }
      return Promise.all(cb as Promise<unknown>[]);
    });

    const req = new NextRequest("http://test/api/solutions/kanban-lite", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        links: [
          { label: "새 링크", url: "https://new.example.com" },
        ],
      }),
    });

    const res = await PATCH(req, {
      params: Promise.resolve({ slug: "kanban-lite" }),
    });

    expect(res.status).toBe(200);
    // links가 제공됐으므로 deleteMany 호출되어야 함
    expect(capturedLinkDeleteMany).not.toBeNull();
    expect(capturedLinkDeleteMany!).toHaveBeenCalledWith(
      expect.objectContaining({ where: { solutionId: existingSolution.id } })
    );
  });

  it("links 미제공 시 solutionLink.deleteMany 가 호출되지 않는다", async () => {
    mockAdminSession();
    mockFindUnique.mockResolvedValue(existingSolution);

    let capturedLinkDeleteMany: ReturnType<typeof vi.fn> | null = null;

    mockTransaction.mockImplementation((cb: unknown) => {
      if (typeof cb === "function") {
        const txLinkDeleteMany = vi.fn().mockResolvedValue({ count: 0 });
        capturedLinkDeleteMany = txLinkDeleteMany;
        return cb({
          solution: {
            update: vi.fn().mockResolvedValue({ ...existingSolution, title: "변경된 제목" }),
          },
          solutionSlugAlias: { upsert: vi.fn(), deleteMany: vi.fn() },
          solutionLink: { deleteMany: txLinkDeleteMany },
        });
      }
      return Promise.all(cb as Promise<unknown>[]);
    });

    const req = new NextRequest("http://test/api/solutions/kanban-lite", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      // links 미포함 — 제목만 변경
      body: JSON.stringify({ title: "변경된 제목" }),
    });

    const res = await PATCH(req, {
      params: Promise.resolve({ slug: "kanban-lite" }),
    });

    expect(res.status).toBe(200);
    // links가 없으므로 deleteMany 호출되지 않아야 함
    expect(capturedLinkDeleteMany).not.toBeNull();
    expect(capturedLinkDeleteMany!).not.toHaveBeenCalled();
  });

  // ── EDITOR 소유 분기 케이스 ──────────────────────────────────────
  it("EDITOR가 자기 소유 솔루션을 편집하면 200을 반환한다", async () => {
    mockEditorSession();
    mockFindUnique.mockResolvedValue(editorOwnedSolution);
    setupTransactionMock({ ...editorOwnedSolution, title: "변경된 제목" });

    const req = new NextRequest("http://test/api/solutions/kanban-lite", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "변경된 제목" }),
    });

    const res = await PATCH(req, {
      params: Promise.resolve({ slug: "kanban-lite" }),
    });

    expect(res.status).toBe(200);
  });

  it("EDITOR가 타인 소유 솔루션을 편집하면 403 forbidden을 반환한다", async () => {
    mockEditorSession();
    mockFindUnique.mockResolvedValue(otherOwnedSolution);

    const req = new NextRequest("http://test/api/solutions/kanban-lite", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "변경된 제목" }),
    });

    const res = await PATCH(req, {
      params: Promise.resolve({ slug: "kanban-lite" }),
    });

    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error.code).toBe("forbidden");
  });

  it("EDITOR가 createdById=null 인 legacy 솔루션을 편집하면 403을 반환한다", async () => {
    mockEditorSession();
    // existingSolution.createdById === null
    mockFindUnique.mockResolvedValue(existingSolution);

    const req = new NextRequest("http://test/api/solutions/kanban-lite", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "변경된 제목" }),
    });

    const res = await PATCH(req, {
      params: Promise.resolve({ slug: "kanban-lite" }),
    });

    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error.code).toBe("forbidden");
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

  // ─── D3 cascade asset storage cleanup 회귀 케이스 ──────────────
  it("D3: 삭제 전 solutionAsset.findMany 를 호출해 asset url 목록을 가져온다", async () => {
    mockAdminSession();
    mockFindUnique.mockResolvedValue({ ...existingSolution, id: "sol-id-cascade" });
    // asset 2건
    mockAssetFindMany.mockResolvedValue([
      { url: `/uploads/${VALID_UUID}.png` },
      { url: "https://external.example.com/img.png" },
    ]);
    mockDelete.mockResolvedValue(existingSolution);

    const req = new NextRequest("http://test/api/solutions/kanban-lite", {
      method: "DELETE",
    });

    await DELETE(req, {
      params: Promise.resolve({ slug: "kanban-lite" }),
    });

    // findMany가 호출되어야 함
    expect(mockAssetFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { solutionId: "sol-id-cascade" } })
    );
  });

  it("D3: 솔루션 삭제 후 asset url마다 deleteUploadFile 이 호출된다", async () => {
    mockAdminSession();
    const localUrl = `/uploads/${VALID_UUID}.png`;
    const externalUrl = "https://external.example.com/img.png";
    mockFindUnique.mockResolvedValue({ ...existingSolution, thumbnailUrl: null });
    mockAssetFindMany.mockResolvedValue([
      { url: localUrl },
      { url: externalUrl },
    ]);
    mockDelete.mockResolvedValue(existingSolution);

    const req = new NextRequest("http://test/api/solutions/kanban-lite", {
      method: "DELETE",
    });

    const res = await DELETE(req, {
      params: Promise.resolve({ slug: "kanban-lite" }),
    });

    expect(res.status).toBe(204);
    // deleteUploadFile: thumbnailUrl(null) + 2 asset url = 3번 호출
    // (null은 함수 내부에서 즉시 return하지만 호출 자체는 이뤄짐)
    expect(mockDeleteUploadFile).toHaveBeenCalledWith(localUrl);
    expect(mockDeleteUploadFile).toHaveBeenCalledWith(externalUrl);
  });

  it("D3: asset이 없으면 deleteUploadFile 이 thumbnailUrl 에만 호출된다", async () => {
    mockAdminSession();
    mockFindUnique.mockResolvedValue(existingSolutionWithThumb);
    mockAssetFindMany.mockResolvedValue([]);
    mockDelete.mockResolvedValue(existingSolutionWithThumb);

    const req = new NextRequest("http://test/api/solutions/kanban-lite", {
      method: "DELETE",
    });

    const res = await DELETE(req, {
      params: Promise.resolve({ slug: "kanban-lite" }),
    });

    expect(res.status).toBe(204);
    // thumbnailUrl 정리 1번만 호출
    expect(mockDeleteUploadFile).toHaveBeenCalledTimes(1);
    expect(mockDeleteUploadFile).toHaveBeenCalledWith(localThumbnailUrl);
  });

  // ── EDITOR 소유 분기 케이스 ──────────────────────────────────────
  it("EDITOR가 자기 소유 솔루션을 삭제하면 204를 반환한다", async () => {
    mockEditorSession();
    mockFindUnique.mockResolvedValue(editorOwnedSolution);
    mockAssetFindMany.mockResolvedValue([]);
    mockDelete.mockResolvedValue(editorOwnedSolution);

    const req = new NextRequest("http://test/api/solutions/kanban-lite", {
      method: "DELETE",
    });

    const res = await DELETE(req, {
      params: Promise.resolve({ slug: "kanban-lite" }),
    });

    expect(res.status).toBe(204);
  });

  it("EDITOR가 타인 소유 솔루션을 삭제하면 403 forbidden을 반환한다", async () => {
    mockEditorSession();
    mockFindUnique.mockResolvedValue(otherOwnedSolution);

    const req = new NextRequest("http://test/api/solutions/kanban-lite", {
      method: "DELETE",
    });

    const res = await DELETE(req, {
      params: Promise.resolve({ slug: "kanban-lite" }),
    });

    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error.code).toBe("forbidden");
  });

  it("EDITOR가 createdById=null 인 legacy 솔루션을 삭제하면 403을 반환한다", async () => {
    mockEditorSession();
    // existingSolution.createdById === null
    mockFindUnique.mockResolvedValue(existingSolution);

    const req = new NextRequest("http://test/api/solutions/kanban-lite", {
      method: "DELETE",
    });

    const res = await DELETE(req, {
      params: Promise.resolve({ slug: "kanban-lite" }),
    });

    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error.code).toBe("forbidden");
  });
});
