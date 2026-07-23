// src/app/api/solutions/[slug]/comments/route.test.ts
// 댓글 목록/작성 라우트 테스트 (ADR-0020)
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/db", () => ({
  prisma: {
    solution: { findUnique: vi.fn() },
    solutionComment: {
      findMany: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      findUnique: vi.fn(),
    },
    $transaction: vi.fn(),
  },
}));
vi.mock("@/lib/auth", () => ({ auth: vi.fn().mockResolvedValue(null) }));
vi.mock("@/lib/logger", () => ({ audit: vi.fn(), logger: { error: vi.fn() } }));

import { GET, POST } from "./route";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { NextRequest } from "next/server";

const mAuth = auth as ReturnType<typeof vi.fn>;
const mSolFind = prisma.solution.findUnique as ReturnType<typeof vi.fn>;
const mFindMany = prisma.solutionComment.findMany as ReturnType<typeof vi.fn>;
const mCount = prisma.solutionComment.count as ReturnType<typeof vi.fn>;
const mCreate = prisma.solutionComment.create as ReturnType<typeof vi.fn>;
const mCommentFind = prisma.solutionComment.findUnique as ReturnType<typeof vi.fn>;
const mTx = prisma.$transaction as ReturnType<typeof vi.fn>;

const ctx = (slug = "demo") => ({ params: Promise.resolve({ slug }) });
function admin() {
  mAuth.mockResolvedValue({ user: { id: "a1", email: "a@x.com", role: "ADMIN" } });
}

beforeEach(() => {
  vi.clearAllMocks();
  mAuth.mockResolvedValue(null);
  mSolFind.mockResolvedValue({ id: "sol1" });
  mTx.mockImplementation((arr: Promise<unknown>[]) => Promise.all(arr));
});

describe("GET /comments — 공개", () => {
  it("목록 + 페이지네이션 메타 반환, author 평탄화, 답글 중첩", async () => {
    mFindMany.mockResolvedValue([
      {
        id: "c1",
        content: "hi",
        createdAt: new Date("2026-06-08T00:00:00Z"),
        adminUser: { id: "a1", email: "a@x.com" },
        replies: [
          {
            id: "r1",
            content: "re",
            createdAt: new Date("2026-06-08T01:00:00Z"),
            adminUser: { id: "a1", email: "a@x.com" },
          },
        ],
      },
      {
        id: "c2",
        content: "bye",
        createdAt: new Date("2026-06-07T00:00:00Z"),
        adminUser: null,
        replies: [],
      },
    ]);
    mCount.mockResolvedValue(2);

    const res = await GET(new NextRequest("http://t/c?page=1&pageSize=20"), ctx());
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.total).toBe(2);
    expect(body.items[0]).toEqual({
      id: "c1",
      content: "hi",
      createdAt: "2026-06-08T00:00:00.000Z",
      author: { id: "a1", email: "a@x.com" },
      replies: [
        {
          id: "r1",
          content: "re",
          createdAt: "2026-06-08T01:00:00.000Z",
          author: { id: "a1", email: "a@x.com" },
          replies: [],
        },
      ],
    });
    expect(body.items[1].author).toBeNull();
    expect(body.items[1].replies).toEqual([]);
  });

  it("솔루션 없으면 404", async () => {
    mSolFind.mockResolvedValue(null);
    const res = await GET(new NextRequest("http://t/c"), ctx());
    expect(res.status).toBe(404);
  });
});

describe("POST /comments — 관리자 전용", () => {
  function req(content: unknown) {
    return new NextRequest("http://t/c", {
      method: "POST",
      body: JSON.stringify({ content }),
    });
  }

  it("비로그인 401", async () => {
    const res = await POST(req("hello"), ctx());
    expect(res.status).toBe(401);
    expect(mCreate).not.toHaveBeenCalled();
  });

  it("관리자 정상 — create 호출 + 직렬화 반환(201)", async () => {
    admin();
    mCreate.mockResolvedValue({
      id: "c9",
      content: "hello",
      createdAt: new Date("2026-06-08T00:00:00Z"),
      adminUser: { id: "a1", email: "a@x.com" },
    });
    const res = await POST(req("hello"), ctx());
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.id).toBe("c9");
    expect(body.data.author.email).toBe("a@x.com");
  });

  it("빈 내용 400", async () => {
    admin();
    const res = await POST(req("   "), ctx());
    expect(res.status).toBe(400);
    expect(mCreate).not.toHaveBeenCalled();
  });
});

describe("POST /comments — 답글(parentId)", () => {
  function replyReq(content: string, parentId: string) {
    return new NextRequest("http://t/c", {
      method: "POST",
      body: JSON.stringify({ content, parentId }),
    });
  }

  it("정상 답글 — 부모(최상위, 동일 솔루션) 검증 후 parentId로 생성", async () => {
    admin();
    mCommentFind.mockResolvedValue({ id: "p1", solutionId: "sol1", parentId: null });
    mCreate.mockResolvedValue({
      id: "r9",
      content: "re",
      createdAt: new Date("2026-06-08T00:00:00Z"),
      adminUser: { id: "a1", email: "a@x.com" },
    });
    const res = await POST(replyReq("re", "p1"), ctx());
    expect(res.status).toBe(201);
    expect(mCreate).toHaveBeenCalledTimes(1);
    expect(mCreate.mock.calls[0][0].data.parentId).toBe("p1");
    const body = await res.json();
    expect(body.data.replies).toEqual([]);
  });

  it("부모가 다른 솔루션이면 404", async () => {
    admin();
    mCommentFind.mockResolvedValue({ id: "p1", solutionId: "other", parentId: null });
    const res = await POST(replyReq("re", "p1"), ctx());
    expect(res.status).toBe(404);
    expect(mCreate).not.toHaveBeenCalled();
  });

  it("답글에 다시 답글(부모가 이미 답글)이면 400", async () => {
    admin();
    mCommentFind.mockResolvedValue({ id: "p1", solutionId: "sol1", parentId: "root" });
    const res = await POST(replyReq("re", "p1"), ctx());
    expect(res.status).toBe(400);
    expect(mCreate).not.toHaveBeenCalled();
  });
});
