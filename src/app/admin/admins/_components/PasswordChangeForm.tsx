"use client";
// src/app/admin/admins/_components/PasswordChangeForm.tsx
// 관리자 비밀번호 변경 폼 — 클라이언트 컴포넌트
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { withBase } from "@/lib/basePath";

interface Props {
  adminId: string;
  /** 본인 비번 변경 여부 — 성공·취소 시 redirect 분기에 사용 */
  isSelf?: boolean;
}

export function PasswordChangeForm({ adminId, isSelf = false }: Props) {
  const router = useRouter();
  // 본인: 대시보드 / 타인(SUPERADMIN 경유): 관리자 목록
  const returnPath = isSelf ? "/admin" : "/admin/admins";

  // 비밀번호 상태
  const [password, setPassword] = useState("");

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
      const res = await fetch(withBase(`/api/admins/${adminId}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });

      if (res.ok) {
        router.push(returnPath);
        router.refresh();
        return;
      }

      if (res.status === 400) {
        const json = await res.json();
        setFieldErrors(json.error?.fields ?? {});
        return;
      }

      if (res.status === 404) {
        setFormError("관리자를 찾을 수 없습니다.");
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

      {/* 새 비밀번호 */}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="new-password">새 비밀번호</Label>
        <Input
          id="new-password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          autoComplete="new-password"
          placeholder="8자 이상"
          aria-describedby={
            fieldErrors.password ? "new-password-error" : "new-password-hint"
          }
        />
        <p id="new-password-hint" className="text-xs text-muted-foreground">
          최소 8자 이상 입력하세요.
        </p>
        {fieldErrors.password?.[0] && (
          <p id="new-password-error" className="text-sm text-red-700">
            {fieldErrors.password[0]}
          </p>
        )}
      </div>

      {/* 버튼 영역 */}
      <div className="flex gap-3 pt-2">
        <Button type="submit" disabled={submitting}>
          {submitting ? "저장 중..." : "변경"}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => router.push(returnPath)}
          disabled={submitting}
        >
          취소
        </Button>
      </div>
    </form>
  );
}
