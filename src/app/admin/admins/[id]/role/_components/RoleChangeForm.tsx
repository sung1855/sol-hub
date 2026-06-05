"use client";
// src/app/admin/admins/[id]/role/_components/RoleChangeForm.tsx
// 역할 변경 폼 — 클라이언트 컴포넌트
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { withBase } from "@/lib/basePath";
import type { AdminRole } from "@/../next-auth";

const ROLE_OPTIONS: { value: AdminRole; label: string }[] = [
  { value: "ADMIN", label: "관리자 (ADMIN)" },
  { value: "EDITOR", label: "편집자 (EDITOR)" },
  { value: "SUPERADMIN", label: "슈퍼 관리자 (SUPERADMIN)" },
];

interface Props {
  id: string;
  currentRole: AdminRole;
  /** 마지막 SUPERADMIN 여부 — true면 강등 불가 안내 */
  isLastSuperadmin: boolean;
}

export function RoleChangeForm({ id, currentRole, isLastSuperadmin }: Props) {
  const router = useRouter();
  const [role, setRole] = useState<AdminRole>(currentRole);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);

    try {
      const res = await fetch(withBase(`/api/admins/${id}/role`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });

      if (res.ok) {
        router.push("/admin/admins");
        router.refresh();
        return;
      }

      const json = await res.json().catch(() => ({}));
      const code = json?.error?.code;

      if (res.status === 403) {
        setFormError("권한이 없습니다.");
      } else if (code === "last_superadmin_locked") {
        setFormError("마지막 SUPERADMIN은 강등할 수 없습니다.");
      } else if (res.status === 400) {
        setFormError("입력 값을 확인하세요.");
      } else {
        setFormError("저장에 실패했습니다. 잠시 후 다시 시도하세요.");
      }
    } catch {
      setFormError("네트워크 오류가 발생했습니다. 잠시 후 다시 시도하세요.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6 max-w-md">
      {/* 마지막 SUPERADMIN 경고 */}
      {isLastSuperadmin && (
        <div
          role="alert"
          className="rounded-md border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-sm text-amber-700 dark:text-amber-400"
        >
          이 계정은 유일한 SUPERADMIN입니다. 강등하면 시스템 잠금이 발생하므로 역할 변경이 불가합니다.
        </div>
      )}

      {/* 폼 전체 에러 */}
      {formError && (
        <div
          role="alert"
          className="rounded-md border border-red-300 dark:border-red-700 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-sm text-red-700 dark:text-red-400"
        >
          {formError}
        </div>
      )}

      {/* 역할 선택 */}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="role-select">새 역할</Label>
        <Select
          value={role}
          onValueChange={(v: string) => setRole(v as AdminRole)}
          disabled={isLastSuperadmin}
        >
          <SelectTrigger id="role-select" aria-label="역할 선택">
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
      </div>

      {/* 버튼 영역 */}
      <div className="flex gap-3 pt-2">
        <Button type="submit" disabled={submitting || isLastSuperadmin}>
          {submitting ? "저장 중..." : "저장"}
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
