// src/app/api/solutions/[slug]/assets/[assetId]/route.test.ts
// PATCH/DELETE /api/solutions/[slug]/assets/[assetId] 단위 테스트 — D3
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

// DB mock
vi.mock("@/lib/db", () => ({
  prisma: {
    solutionAsset: {
      findFirst: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
  },
}));

// auth mock
vi.mock("@/lib/auth", () => ({
  auth: vi.fn().mockResolvedValue(null),
}));

// deleteUploadFile mock — storage cleanup 호출 여부 검증
vi.mock("@/lib/uploadCleanup", () => ({
  deleteUploadFile: vi.fn().mockResolvedValue(undefined),
}));

import { PATCH, DELETE } from "./route";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { deleteUploadFile } from "@/lib/uploadCleanup";

const mockFindFirst = prisma.solutionAsset.findFirst as ReturnType<typeof vi.fn>;
const mockUpdate = prisma.solutionAsset.update as ReturnType<typeof vi.fn>;
const mockDelete = prisma.solutionAsset.delete as ReturnType<typeof vi.fn>;
const mockAuth = auth as ReturnType<typeof vi.fn>;
const mockDeleteUploadFile = deleteUploadFile as ReturnType<typeof vi.fn>;

const VALID_UUID = "550e8400-e29b-41d4-a716-446655440000";
const localAssetUrl = `/uploads/${VALID_UUID}.png`;

// asset fixture — solution.createdById null (SUPERADMIN용)
const assetFixture = {
  id: "asset-1",
  solutionId: "sol-1",
  url: localAssetUrl,
  caption: "스크린샷",
  sortOrder: 0,
  createdAt: new Date(),
  solution: { createdById: null },
};

// asset fixture (외부 URL — deleteUploadFile noop 케이스)
const externalAssetFixture = {
  ...assetFixture,
  url: "https://cdn.example.com/img.png",
};

// EDITOR 소유 asset fixture
const editorAssetFixture = {
  ...assetFixture,
  solution: { createdById: "editor-1" },
};

// 타인 소유 asset fixture
const otherAssetFixture = {
  ...assetFixture,
  solution: { createdById: "other-user" },
};

// 어드민 세션 헬퍼
function mockAdminSession() {
  mockAuth.mockResolvedValue({
    user: { id: "admin-1", email: "admin@example.com", role: "SUPERADMIN" },
  });
}

// EDITOR 세션 헬퍼
function mockEditorSession() {
  mockAuth.mockResolvedValue({
    user: { id: "editor-1", email: "editor@example.com", role: "EDITOR" },
  });
}

describe("PATCH /api/solutions/[slug]/assets/[assetId]", () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it("비인증 요청이면 401을 반환한다", async () => {
    mockAuth.mockResolvedValue(null);

    const req = new NextRequest("http://test/api/solutions/nspace/assets/asset-1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ caption: "변경" }),
    });

    const res = await PATCH(req, {
      params: Promise.resolve({ slug: "nspace", assetId: "asset-1" }),
    });

    expect(res.status).toBe(401);
  });

  it("asset이 없으면 404를 반환한다", async () => {
    mockAdminSession();
    mockFindFirst.mockResolvedValue(null);

    const req = new NextRequest("http://test/api/solutions/nspace/assets/nonexistent", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ caption: "변경" }),
    });

    const res = await PATCH(req, {
      params: Promise.resolve({ slug: "nspace", assetId: "nonexistent" }),
    });

    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error.code).toBe("not_found");
  });

  it("잘못된 url 패턴이면 400을 반환한다", async () => {
    mockAdminSession();

    const req = new NextRequest("http://test/api/solutions/nspace/assets/asset-1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: "/bad/path.png" }),
    });

    const res = await PATCH(req, {
      params: Promise.resolve({ slug: "nspace", assetId: "asset-1" }),
    });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe("validation_error");
  });

  it("정상 PATCH면 200과 수정된 asset을 반환한다", async () => {
    mockAdminSession();
    mockFindFirst.mockResolvedValue(assetFixture);
    const updated = { ...assetFixture, caption: "변경된 설명" };
    mockUpdate.mockResolvedValue(updated);

    const req = new NextRequest("http://test/api/solutions/nspace/assets/asset-1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ caption: "변경된 설명" }),
    });

    const res = await PATCH(req, {
      params: Promise.resolve({ slug: "nspace", assetId: "asset-1" }),
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.caption).toBe("변경된 설명");
  });

  it("invalid JSON이면 400 invalid_json을 반환한다", async () => {
    mockAdminSession();

    const req = new NextRequest("http://test/api/solutions/nspace/assets/asset-1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: "not-json",
    });

    const res = await PATCH(req, {
      params: Promise.resolve({ slug: "nspace", assetId: "asset-1" }),
    });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe("invalid_json");
  });

  // ── EDITOR 소유 분기 케이스 ──────────────────────────────────────
  it("EDITOR가 자기 소유 asset을 PATCH하면 200을 반환한다", async () => {
    mockEditorSession();
    mockFindFirst.mockResolvedValue(editorAssetFixture);
    const updated = { ...editorAssetFixture, caption: "변경된 설명" };
    mockUpdate.mockResolvedValue(updated);

    const req = new NextRequest("http://test/api/solutions/nspace/assets/asset-1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ caption: "변경된 설명" }),
    });

    const res = await PATCH(req, {
      params: Promise.resolve({ slug: "nspace", assetId: "asset-1" }),
    });

    expect(res.status).toBe(200);
  });

  it("EDITOR가 타인 소유 asset을 PATCH하면 403을 반환한다", async () => {
    mockEditorSession();
    mockFindFirst.mockResolvedValue(otherAssetFixture);

    const req = new NextRequest("http://test/api/solutions/nspace/assets/asset-1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ caption: "변경된 설명" }),
    });

    const res = await PATCH(req, {
      params: Promise.resolve({ slug: "nspace", assetId: "asset-1" }),
    });

    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error.code).toBe("forbidden");
  });

  it("EDITOR가 createdById=null 인 asset을 PATCH하면 403을 반환한다", async () => {
    mockEditorSession();
    // assetFixture.solution.createdById === null
    mockFindFirst.mockResolvedValue(assetFixture);

    const req = new NextRequest("http://test/api/solutions/nspace/assets/asset-1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ caption: "변경된 설명" }),
    });

    const res = await PATCH(req, {
      params: Promise.resolve({ slug: "nspace", assetId: "asset-1" }),
    });

    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error.code).toBe("forbidden");
  });
});

describe("DELETE /api/solutions/[slug]/assets/[assetId]", () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it("비인증 요청이면 401을 반환한다", async () => {
    mockAuth.mockResolvedValue(null);

    const req = new NextRequest("http://test/api/solutions/nspace/assets/asset-1", {
      method: "DELETE",
    });

    const res = await DELETE(req, {
      params: Promise.resolve({ slug: "nspace", assetId: "asset-1" }),
    });

    expect(res.status).toBe(401);
  });

  it("asset이 없으면 404를 반환한다", async () => {
    mockAdminSession();
    mockFindFirst.mockResolvedValue(null);

    const req = new NextRequest("http://test/api/solutions/nspace/assets/nonexistent", {
      method: "DELETE",
    });

    const res = await DELETE(req, {
      params: Promise.resolve({ slug: "nspace", assetId: "nonexistent" }),
    });

    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error.code).toBe("not_found");
  });

  it("정상 삭제면 204를 반환하고 deleteUploadFile을 호출한다", async () => {
    mockAdminSession();
    mockFindFirst.mockResolvedValue(assetFixture);
    mockDelete.mockResolvedValue(assetFixture);

    const req = new NextRequest("http://test/api/solutions/nspace/assets/asset-1", {
      method: "DELETE",
    });

    const res = await DELETE(req, {
      params: Promise.resolve({ slug: "nspace", assetId: "asset-1" }),
    });

    expect(res.status).toBe(204);
    // 로컬 업로드 파일은 deleteUploadFile 호출 1회
    expect(mockDeleteUploadFile).toHaveBeenCalledTimes(1);
    expect(mockDeleteUploadFile).toHaveBeenCalledWith(localAssetUrl);
  });

  it("외부 URL asset 삭제 시에도 deleteUploadFile을 호출한다 (내부에서 noop 처리됨)", async () => {
    mockAdminSession();
    mockFindFirst.mockResolvedValue(externalAssetFixture);
    mockDelete.mockResolvedValue(externalAssetFixture);

    const req = new NextRequest("http://test/api/solutions/nspace/assets/asset-1", {
      method: "DELETE",
    });

    const res = await DELETE(req, {
      params: Promise.resolve({ slug: "nspace", assetId: "asset-1" }),
    });

    expect(res.status).toBe(204);
    // 외부 URL이어도 deleteUploadFile은 호출됨 (내부에서 패턴 불일치로 noop)
    expect(mockDeleteUploadFile).toHaveBeenCalledWith(externalAssetFixture.url);
  });

  it("DB가 throw하면 500을 반환한다", async () => {
    mockAdminSession();
    mockFindFirst.mockResolvedValue(assetFixture);
    mockDelete.mockRejectedValue(new Error("DB 오류"));

    const req = new NextRequest("http://test/api/solutions/nspace/assets/asset-1", {
      method: "DELETE",
    });

    const res = await DELETE(req, {
      params: Promise.resolve({ slug: "nspace", assetId: "asset-1" }),
    });

    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error.code).toBe("internal_error");
  });

  // ── EDITOR 소유 분기 케이스 ──────────────────────────────────────
  it("EDITOR가 자기 소유 asset을 DELETE하면 204를 반환한다", async () => {
    mockEditorSession();
    mockFindFirst.mockResolvedValue(editorAssetFixture);
    mockDelete.mockResolvedValue(editorAssetFixture);

    const req = new NextRequest("http://test/api/solutions/nspace/assets/asset-1", {
      method: "DELETE",
    });

    const res = await DELETE(req, {
      params: Promise.resolve({ slug: "nspace", assetId: "asset-1" }),
    });

    expect(res.status).toBe(204);
  });

  it("EDITOR가 타인 소유 asset을 DELETE하면 403을 반환한다", async () => {
    mockEditorSession();
    mockFindFirst.mockResolvedValue(otherAssetFixture);

    const req = new NextRequest("http://test/api/solutions/nspace/assets/asset-1", {
      method: "DELETE",
    });

    const res = await DELETE(req, {
      params: Promise.resolve({ slug: "nspace", assetId: "asset-1" }),
    });

    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error.code).toBe("forbidden");
  });

  it("EDITOR가 createdById=null 인 asset을 DELETE하면 403을 반환한다", async () => {
    mockEditorSession();
    // assetFixture.solution.createdById === null
    mockFindFirst.mockResolvedValue(assetFixture);

    const req = new NextRequest("http://test/api/solutions/nspace/assets/asset-1", {
      method: "DELETE",
    });

    const res = await DELETE(req, {
      params: Promise.resolve({ slug: "nspace", assetId: "asset-1" }),
    });

    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error.code).toBe("forbidden");
  });
});
