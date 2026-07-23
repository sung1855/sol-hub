"use client";
// src/app/admin/solutions/_components/DeleteSolutionButton.tsx
// 삭제 버튼 — shadcn Dialog로 확인 모달 표시 후 DELETE 요청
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
  slug: string;
  title: string;
  /** EDITOR가 타인 소유 솔루션 행에 접근하지 못하도록 비활성화 */
  disabled?: boolean;
}

export function DeleteSolutionButton({ slug, title, disabled = false }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete() {
    setError(null);
    setDeleting(true);

    try {
      const res = await fetch(withBase(`/api/solutions/${slug}`), {
        method: "DELETE",
      });

      if (res.ok || res.status === 204) {
        setOpen(false);
        router.refresh();
      } else if (res.status === 404) {
        setError("이미 삭제되었거나 존재하지 않는 프로젝트입니다.");
      } else {
        setError("삭제에 실패했습니다. 잠시 후 다시 시도하세요.");
      }
    } catch {
      setError("네트워크 오류가 발생했습니다.");
    } finally {
      setDeleting(false);
    }
  }

  // disabled 상태: DialogTrigger 자체를 비활성화 버튼으로 대체
  if (disabled) {
    return (
      <Button
        variant="destructive"
        size="sm"
        disabled
        title="등록자만 삭제할 수 있습니다."
      >
        삭제
      </Button>
    );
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
          <DialogTitle>프로젝트 삭제</DialogTitle>
          <DialogDescription>
            정말 &quot;{title}&quot;을(를) 삭제하시겠습니까?{" "}
            <strong>이 작업은 되돌릴 수 없습니다.</strong>
          </DialogDescription>
        </DialogHeader>

        {/* 삭제 에러 표시 */}
        {error && (
          <p className="text-sm text-red-700" role="alert">
            {error}
          </p>
        )}

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => setOpen(false)}
            disabled={deleting}
          >
            취소
          </Button>
          <Button
            variant="destructive"
            onClick={handleDelete}
            disabled={deleting}
          >
            {deleting ? "삭제 중..." : "삭제 확인"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
