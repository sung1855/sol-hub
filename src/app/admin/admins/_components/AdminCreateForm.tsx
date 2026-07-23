"use client";
// src/app/admin/admins/_components/AdminCreateForm.tsx
// 관리자 계정 생성 폼 — 클라이언트 컴포넌트 (role 선택 포함)
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { withBase } from "@/lib/basePath";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { AdminRole } from "@/../next-auth";

// role 선택지 — SUPERADMIN 포함 (SUPERADMIN만 이 폼에 접근 가능)
const ROLE_OPTIONS: { value: AdminRole; label: string }[] = [
  { value: "ADMIN", label: "관리자 (ADMIN)" },
  { value: "EDITOR", label: "편집자 (EDITOR)" },
  { value: "SUPERADMIN", label: "슈퍼 관리자 (SUPERADMIN)" },
];

export function AdminCreateForm() {
  const router = useRouter();

  // 폼 상태
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<AdminRole>("ADMIN");

  // 에러 상태
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFieldErrors({});
    setFormError(null);
    setSubmitting(true);

    try {
      const res = await fetch(withBase("/api/admins"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, name, password, role }),
      });

      if (res.ok || res.status === 201) {
        router.push("/admin/admins");
        router.refresh();
        return;
      }

      if (res.status === 400) {
        const json = await res.json();
        setFieldErrors(json.error?.fields ?? {});
        return;
      }

      if (res.status === 403) {
        setFormError("권한이 없습니다.");
        return;
      }

      if (res.status === 409) {
        setFormError("이미 등록된 이메일입니다.");
        return;
      }

      setFormError("저장에 실패했습니다. 잠시 후 다시 시도하세요.");
    } catch {
      setFormError("네트워크 오류가 발생했습니다. 잠시 후 다시 시도하세요.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6 max-w-md">
      {/* 폼 전체 에러 */}
      {formError && (
        <div
          role="alert"
          className="rounded-md border border-red-300 dark:border-red-700 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-sm text-red-700 dark:text-red-400"
        >
          {formError}
        </div>
      )}

      {/* 이메일 */}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="admin-email">이메일</Label>
        <Input
          id="admin-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="email"
          placeholder="admin@example.com"
          aria-describedby={fieldErrors.email ? "admin-email-error" : undefined}
        />
        {fieldErrors.email?.[0] && (
          <p id="admin-email-error" className="text-sm text-red-700">
            {fieldErrors.email[0]}
          </p>
        )}
      </div>

      {/* 이름 (표시용, 선택) */}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="admin-name">이름</Label>
        <Input
          id="admin-name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoComplete="name"
          placeholder="홍길동 (선택)"
          aria-describedby={
            fieldErrors.name ? "admin-name-error" : "admin-name-hint"
          }
        />
        <p id="admin-name-hint" className="text-xs text-muted-foreground">
          댓글 작성자 등에 표시됩니다. 비워두면 이메일이 표시됩니다.
        </p>
        {fieldErrors.name?.[0] && (
          <p id="admin-name-error" className="text-sm text-red-700">
            {fieldErrors.name[0]}
          </p>
        )}
      </div>

      {/* 비밀번호 */}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="admin-password">비밀번호</Label>
        <Input
          id="admin-password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          autoComplete="new-password"
          placeholder="8자 이상"
          aria-describedby={
            fieldErrors.password ? "admin-password-error" : "admin-password-hint"
          }
        />
        <p id="admin-password-hint" className="text-xs text-muted-foreground">
          최소 8자 이상 입력하세요.
        </p>
        {fieldErrors.password?.[0] && (
          <p id="admin-password-error" className="text-sm text-red-700">
            {fieldErrors.password[0]}
          </p>
        )}
      </div>

      {/* 역할 선택 */}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="admin-role">역할</Label>
        <Select
          value={role}
          onValueChange={(v: string) => setRole(v as AdminRole)}
        >
          <SelectTrigger id="admin-role" aria-label="역할 선택">
            <SelectValue placeholder="역할을 선택하세요" />
          </SelectTrigger>
          <SelectContent>
            {ROLE_OPTIONS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {fieldErrors.role?.[0] && (
          <p className="text-sm text-red-700">{fieldErrors.role[0]}</p>
        )}
      </div>

      {/* 버튼 영역 */}
      <div className="flex gap-3 pt-2">
        <Button type="submit" disabled={submitting}>
          {submitting ? "저장 중..." : "추가"}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => router.push("/admin/admins")}
          disabled={submitting}
        >
          취소
        </Button>
      </div>
    </form>
  );
}
