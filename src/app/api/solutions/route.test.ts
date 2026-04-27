import { describe, it, expect, vi, beforeEach } from "vitest";

// prisma 모듈 전체를 mock — 실제 DB 연결 없이 핸들러 단위 테스트
vi.mock("@/lib/db", () => ({
  prisma: {
    solution: {
      findMany: vi.fn(),
    },
  },
}));

// mock 설정 후 핸들러와 mock 인스턴스를 임포트
import { GET } from "./route";
import { prisma } from "@/lib/db";

// findMany mock 함수 타입 단언
const mockFindMany = prisma.solution.findMany as ReturnType<typeof vi.fn>;

describe("GET /api/solutions", () => {
  beforeEach(() => {
    // 각 테스트 전 mock 상태 초기화
    vi.clearAllMocks();
  });

  it("findMany가 빈 배열을 반환하면 items=[] 과 status 200 을 반환한다", async () => {
    mockFindMany.mockResolvedValue([]);

    const res = await GET(new Request("http://test/api/solutions"));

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

    const res = await GET(new Request("http://test/api/solutions"));

    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.items).toHaveLength(3);
    // 첫 번째 항목에 slug 필드가 존재해야 함
    expect(body.items[0]).toHaveProperty("slug");
  });

  it("findMany가 throw 하면 status 500 과 error.code='internal_error' 를 반환한다", async () => {
    mockFindMany.mockRejectedValue(new Error("DB 연결 실패"));

    const res = await GET(new Request("http://test/api/solutions"));

    expect(res.status).toBe(500);

    const body = await res.json();
    expect(body.error.code).toBe("internal_error");
  });

  it("200 응답에 Cache-Control: no-store 헤더가 포함된다", async () => {
    mockFindMany.mockResolvedValue([]);

    const res = await GET(new Request("http://test/api/solutions"));

    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });
});
