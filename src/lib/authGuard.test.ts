// src/lib/authGuard.test.ts
// canEditSolution 단위 테스트
import { describe, it, expect } from "vitest";
import { canEditSolution } from "./authGuard";
import type { Session } from "next-auth";

// 테스트용 세션 팩토리
function makeSession(role: string, id = "user-1"): Session {
  return {
    user: { id, email: "test@example.com", role: role as never },
    expires: "2099-01-01T00:00:00.000Z",
  };
}

describe("canEditSolution", () => {
  // ── 비인증 케이스 ──────────────────────────────────────────────
  it("세션이 null이면 false를 반환한다", () => {
    expect(canEditSolution(null, "owner-1")).toBe(false);
  });

  it("세션이 undefined이면 false를 반환한다", () => {
    expect(canEditSolution(undefined, "owner-1")).toBe(false);
  });

  // ── SUPERADMIN 케이스 ──────────────────────────────────────────
  it("SUPERADMIN은 ownerId가 null이어도 true를 반환한다", () => {
    expect(canEditSolution(makeSession("SUPERADMIN"), null)).toBe(true);
  });

  it("SUPERADMIN은 ownerId가 타인이어도 true를 반환한다", () => {
    expect(canEditSolution(makeSession("SUPERADMIN", "sa-1"), "other-user")).toBe(true);
  });

  // ── ADMIN 케이스 ──────────────────────────────────────────────
  it("ADMIN은 ownerId가 null이어도 true를 반환한다", () => {
    expect(canEditSolution(makeSession("ADMIN"), null)).toBe(true);
  });

  it("ADMIN은 ownerId가 타인이어도 true를 반환한다", () => {
    expect(canEditSolution(makeSession("ADMIN", "admin-1"), "other-user")).toBe(true);
  });

  // ── EDITOR 케이스 ──────────────────────────────────────────────
  it("EDITOR: ownerId가 자기 id와 일치하면 true를 반환한다", () => {
    expect(canEditSolution(makeSession("EDITOR", "editor-1"), "editor-1")).toBe(true);
  });

  it("EDITOR: ownerId가 타인 id이면 false를 반환한다", () => {
    expect(canEditSolution(makeSession("EDITOR", "editor-1"), "other-user")).toBe(false);
  });

  it("EDITOR: ownerId가 null이면 false를 반환한다 (legacy ownership 부재)", () => {
    expect(canEditSolution(makeSession("EDITOR", "editor-1"), null)).toBe(false);
  });

  it("EDITOR: ownerId가 undefined이면 false를 반환한다", () => {
    expect(canEditSolution(makeSession("EDITOR", "editor-1"), undefined)).toBe(false);
  });

  // ── 알 수 없는 role 케이스 ─────────────────────────────────────
  it("알 수 없는 role이면 false를 반환한다", () => {
    expect(canEditSolution(makeSession("UNKNOWN", "u-1"), "u-1")).toBe(false);
  });
});
