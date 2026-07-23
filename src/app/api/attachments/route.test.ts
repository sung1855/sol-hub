// src/app/api/attachments/route.test.ts
// 첨부파일 원시 업로드 핸들러 테스트 (ADR-0021)
// @vitest-environment node
import { it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/auth", () => ({ auth: vi.fn().mockResolvedValue(null) }));
const mockPut = vi.fn();
vi.mock("@/lib/storage", () => ({
  getImageStorage: vi.fn(() => ({ put: mockPut })),
}));
vi.mock("file-type", () => ({ fileTypeFromBuffer: vi.fn() }));

import { POST } from "./route";
import { auth } from "@/lib/auth";
import * as fileType from "file-type";

const mAuth = auth as ReturnType<typeof vi.fn>;
const mDetect = fileType.fileTypeFromBuffer as ReturnType<typeof vi.fn>;

function admin() {
  mAuth.mockResolvedValue({ user: { id: "a1", email: "a@x.com", role: "ADMIN" } });
}
function req(file: File | null) {
  const fd = new FormData();
  if (file) fd.append("file", file);
  return new NextRequest("http://t/api/attachments", { method: "POST", body: fd });
}

beforeEach(() => {
  vi.clearAllMocks();
  mAuth.mockResolvedValue(null);
  mockPut.mockResolvedValue({
    url: "/uploads/11111111-1111-1111-1111-111111111111.pdf",
    key: "11111111-1111-1111-1111-111111111111.pdf",
    mime: "application/pdf",
    size: 8,
  });
});

it("비로그인 401", async () => {
  const res = await POST(req(new File(["x"], "a.pdf", { type: "application/pdf" })));
  expect(res.status).toBe(401);
});

it("허용되지 않는 형식(감지 실패) 400", async () => {
  admin();
  mDetect.mockResolvedValue(undefined);
  const res = await POST(req(new File(["x"], "a.exe", { type: "application/x-msdownload" })));
  expect(res.status).toBe(400);
  expect(mockPut).not.toHaveBeenCalled();
});

it("PDF 정상 업로드 — 201 + url/key/mime/size 반환", async () => {
  admin();
  mDetect.mockResolvedValue({ mime: "application/pdf", ext: "pdf" });
  const res = await POST(req(new File(["%PDF-1.4"], "report.pdf", { type: "application/pdf" })));
  expect(res.status).toBe(201);
  const body = await res.json();
  expect(body.data.mime).toBe("application/pdf");
  expect(body.data.key).toMatch(/\.pdf$/);
  expect(typeof body.data.size).toBe("number");
  expect(mockPut).toHaveBeenCalledTimes(1);
  expect(mockPut.mock.calls[0][0].ext).toBe("pdf");
});

it("office가 zip으로 감지돼도 허용", async () => {
  admin();
  mDetect.mockResolvedValue({ mime: "application/zip", ext: "zip" });
  const res = await POST(req(new File(["PK"], "doc.docx", { type: "application/zip" })));
  expect(res.status).toBe(201);
});

it("50MB 초과(file.size) 413", async () => {
  admin();
  const big = new File([new Uint8Array(50 * 1024 * 1024 + 1)], "big.pdf", {
    type: "application/pdf",
  });
  const res = await POST(req(big));
  expect(res.status).toBe(413);
});
