"use client";
// src/app/admin/categories/_components/DeleteCategoryButton.tsx
// 카테고리 삭제 확인 Dialog + DELETE API 호출
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { withBase } from "@/lib/basePath";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

interface Props {
  /** 카테고리 slug — DELETE /api/categories/[slug] 호출에 사용 */
  slug: string;
  /** 카테고리 이름 — 다이얼로그 텍스트 표시용 */
  name: string;
  /** 이 카테고리에 속한 솔루션 수 — 경고 메시지에 표시 */
  solutionCount: number;
}

export function DeleteCategoryButton({ slug, name, solutionCount }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete() {
    setDeleting(true);
    setError(null);

    try {
      const res = await fetch(withBase(`/api/categories/${slug}`), {
        method: "DELETE",
      });

      if (res.ok) {
        setOpen(false);
        router.refresh();
        return;
      }

      if (res.status === 401 || res.status === 403) {
        setError("권한이 없습니다.");
        return;
      }

      setError("삭제에 실패했습니다. 잠시 후 다시 시도하세요.");
    } catch {
      setError("네트워크 오류가 발생했습니다.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="destructive" size="sm">
          삭제
        </Button>
      </DialogTrigger>

      <DialogContent>
        <DialogHeader>
          <DialogTitle>카테고리 삭제</DialogTitle>
          <DialogDescription>
            <strong>&ldquo;{name}&rdquo;</strong> 카테고리를 삭제하시겠습니까?
            {solutionCount > 0 && (
              <span className="block mt-2 text-amber-700 dark:text-amber-400">
                이 카테고리에 프로젝트 {solutionCount}건이 있습니다.
                삭제하면 해당 프로젝트들은 미분류로 처리됩니다.
              </span>
            )}
          </DialogDescription>
        </DialogHeader>

        {/* 에러 메시지 */}
        {error && (
          <div
            role="alert"
            className="rounded-md border border-red-300 dark:border-red-700 bg-red-50 dark:bg-red-950/30 px-3 py-2 text-sm text-red-700 dark:text-red-400"
          >
            {error}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={deleting}>
            취소
          </Button>
          <Button variant="destructive" onClick={handleDelete} disabled={deleting}>
            {deleting ? "삭제 중..." : "삭제"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
