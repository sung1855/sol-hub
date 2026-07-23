// src/app/api/solutions/[slug]/ratings/route.test.ts
// 별점 라우트 핸들러 단위 테스트 (ADR-0020)
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/db", () => ({
  prisma: {
    solution: { findUnique: vi.fn() },
    solutionRating: {
      aggregate: vi.fn(),
      findUnique: vi.fn(),
      upsert: vi.fn(),
      deleteMany: vi.fn(),
    },
  },
}));
vi.mock("@/lib/auth", () => ({ auth: vi.fn().mockResolvedValue(null) }));
vi.mock("@/lib/logger", () => ({ audit: vi.fn(), logger: { error: vi.fn() } }));

import { GET, POST, DELETE } from "./route";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { NextRequest } from "next/server";

const mAuth = auth as ReturnType<typeof vi.fn>;
const mSolFind = prisma.solution.findUnique as ReturnType<typeof vi.fn>;
const mAgg = prisma.solutionRating.aggregate as ReturnType<typeof vi.fn>;
const mRatingFind = prisma.solutionRating.findUnique as ReturnType<typeof vi.fn>;
const mUpsert = prisma.solutionRating.upsert as ReturnType<typeof vi.fn>;
const mDeleteMany = prisma.solutionRating.deleteMany as ReturnType<typeof vi.fn>;

const ctx = (slug = "demo") => ({ params: Promise.resolve({ slug }) });
function admin() {
  mAuth.mockResolvedValue({ user: { id: "a1", email: "a@x.com", role: "ADMIN" } });
}

beforeEach(() => {
  vi.clearAllMocks();
  mAuth.mockResolvedValue(null);
  mSolFind.mockResolvedValue({ id: "sol1" });
  mAgg.mockResolvedValue({ _avg: { score: 4 }, _count: 2 });
});

describe("GET /ratings — 공개", () => {
  it("비로그인: 평균·개수 반환, myScore=null", async () => {
    const res = await GET(new NextRequest("http://t/r"), ctx());
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toEqual({ average: 4, count: 2, myScore: null });
  });

  it("관리자: myScore 포함", async () => {
    admin();
    mRatingFind.mockResolvedValue({ score: 5 });
    const res = await GET(new NextRequest("http://t/r"), ctx());
    const body = await res.json();
    expect(body.data.myScore).toBe(5);
  });

  it("솔루션 없으면 404", async () => {
    mSolFind.mockResolvedValue(null);
    const res = await GET(new NextRequest("http://t/r"), ctx());
    expect(res.status).toBe(404);
  });
});

describe("POST /ratings — 관리자 전용", () => {
  function req(score: unknown) {
    return new NextRequest("http://t/r", {
      method: "POST",
      body: JSON.stringify({ score }),
    });
  }

  it("비로그인 401", async () => {
    const res = await POST(req(5), ctx());
    expect(res.status).toBe(401);
    expect(mUpsert).not.toHaveBeenCalled();
  });

  it("관리자 정상 — upsert 호출 + 집계 반환", async () => {
    admin();
    mUpsert.mockResolvedValue({});
    mAgg.mockResolvedValue({ _avg: { score: 4.5 }, _count: 2 });
    const res = await POST(req(4), ctx());
    expect(res.status).toBe(200);
    expect(mUpsert).toHaveBeenCalledTimes(1);
    const body = await res.json();
    expect(body.data).toEqual({ average: 4.5, count: 2, myScore: 4 });
  });

  it("잘못된 점수(6) 400", async () => {
    admin();
    const res = await POST(req(6), ctx());
    expect(res.status).toBe(400);
    expect(mUpsert).not.toHaveBeenCalled();
  });

  it("솔루션 없으면 404", async () => {
    admin();
    mSolFind.mockResolvedValue(null);
    const res = await POST(req(3), ctx());
    expect(res.status).toBe(404);
  });
});

describe("DELETE /ratings — 관리자 전용", () => {
  it("비로그인 401", async () => {
    const res = await DELETE(new NextRequest("http://t/r", { method: "DELETE" }), ctx());
    expect(res.status).toBe(401);
  });

  it("관리자: deleteMany 호출 + myScore=null", async () => {
    admin();
    mDeleteMany.mockResolvedValue({ count: 1 });
    mAgg.mockResolvedValue({ _avg: { score: null }, _count: 0 });
    const res = await DELETE(new NextRequest("http://t/r", { method: "DELETE" }), ctx());
    expect(res.status).toBe(200);
    expect(mDeleteMany).toHaveBeenCalledTimes(1);
    const body = await res.json();
    expect(body.data).toEqual({ average: 0, count: 0, myScore: null });
  });
});
