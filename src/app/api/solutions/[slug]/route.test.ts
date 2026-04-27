import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

// prisma 모듈 전체를 mock — 실제 DB 연결 없이 핸들러 단위 테스트
vi.mock("@/lib/db", () => ({
  prisma: {
    solution: {
      findFirst: vi.fn(),
    },
  },
}));

// mock 설정 후 핸들러와 mock 인스턴스를 임포트
import { GET } from "./route";
import { prisma } from "@/lib/db";

// findFirst mock 함수 타입 단언
const mockFindFirst = prisma.solution.findFirst as ReturnType<typeof vi.fn>;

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
