"use client";
// src/app/admin/categories/_components/CategoryForm.tsx
// 카테고리 생성/편집 공통 폼 — create/edit 모드 통합
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { withBase } from "@/lib/basePath";

interface Props {
  mode: "create" | "edit";
  /** 편집 모드에서 초기값 */
  initial?: {
    slug: string;
    name: string;
    sortOrder: number;
  };
}

export function CategoryForm({ mode, initial }: Props) {
  const router = useRouter();

  // 폼 상태
  const [slug, setSlug] = useState(initial?.slug ?? "");
  const [name, setName] = useState(initial?.name ?? "");
  const [sortOrder, setSortOrder] = useState(String(initial?.sortOrder ?? "0"));

  // 에러 상태
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFieldErrors({});
    setFormError(null);
    setSubmitting(true);

    const payload: Record<string, unknown> = {
      name: name.trim(),
      sortOrder: parseInt(sortOrder, 10) || 0,
    };

    // create 모드: slug 포함 / edit 모드: slug 변경 시에만 포함
    if (mode === "create") {
      payload.slug = slug.trim();
    } else if (mode === "edit" && slug !== (initial?.slug ?? "")) {
      payload.slug = slug.trim();
    }

    const url =
      mode === "create"
        ? "/api/categories"
        : `/api/categories/${initial?.slug}`;
    const method = mode === "create" ? "POST" : "PATCH";

    try {
      const res = await fetch(withBase(url), {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        router.push("/admin/categories");
        router.refresh();
        return;
      }

      if (res.status === 400) {
        const json = await res.json();
        setFieldErrors(json.error?.fields ?? {});
        return;
      }

      if (res.status === 409) {
        setFormError("이미 사용 중인 슬러그입니다.");
        return;
      }

      if (res.status === 401 || res.status === 403) {
        setFormError("권한이 없습니다. 관리자 계정으로 로그인하세요.");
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

      {/* 슬러그 */}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="cat-slug">슬러그</Label>
        <Input
          id="cat-slug"
          name="slug"
          value={slug}
          onChange={(e) => setSlug(e.target.value)}
          placeholder="developer-tools"
          required
          aria-describedby={fieldErrors.slug ? "cat-slug-error" : undefined}
        />
        {fieldErrors.slug?.[0] && (
          <p id="cat-slug-error" className="text-sm text-red-700">
            {fieldErrors.slug[0]}
          </p>
        )}
      </div>

      {/* 이름 */}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="cat-name">이름</Label>
        <Input
          id="cat-name"
          name="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="개발 도구"
          required
          aria-describedby={fieldErrors.name ? "cat-name-error" : undefined}
        />
        {fieldErrors.name?.[0] && (
          <p id="cat-name-error" className="text-sm text-red-700">
            {fieldErrors.name[0]}
          </p>
        )}
      </div>

      {/* 정렬 순서 */}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="cat-sortOrder">정렬 순서</Label>
        <Input
          id="cat-sortOrder"
          name="sortOrder"
          type="number"
          value={sortOrder}
          onChange={(e) => setSortOrder(e.target.value)}
          placeholder="0"
          aria-describedby="cat-sortOrder-hint"
        />
        <p id="cat-sortOrder-hint" className="text-xs text-muted-foreground">
          숫자가 작을수록 앞에 표시됩니다.
        </p>
        {fieldErrors.sortOrder?.[0] && (
          <p className="text-sm text-red-700">{fieldErrors.sortOrder[0]}</p>
        )}
      </div>

      {/* 버튼 영역 */}
      <div className="flex gap-3 pt-2">
        <Button type="submit" disabled={submitting}>
          {submitting ? "저장 중..." : mode === "create" ? "등록" : "저장"}
        </Button>
        <Button type="button" variant="outline" asChild>
          <Link href="/admin/categories">취소</Link>
        </Button>
      </div>
    </form>
  );
}
