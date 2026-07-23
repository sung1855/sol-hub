"use client";
// src/app/admin/board/_components/DeleteBoardButton.tsx
// 게시판 글 삭제 버튼 — Dialog 확인 후 DELETE 요청.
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
  id: string;
  title: string;
  /** 삭제 성공 후 이동할 경로 (기본: /admin/board) */
  redirectTo?: string;
}

export function DeleteBoardButton({ id, title, redirectTo = "/admin/board" }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete() {
    setError(null);
    setDeleting(true);
    try {
      const res = await fetch(withBase(`/api/boards/${id}`), { method: "DELETE" });
      if (res.ok || res.status === 204) {
        setOpen(false);
        router.push(redirectTo);
        router.refresh();
      } else if (res.status === 404) {
        setError("이미 삭제되었거나 존재하지 않는 글입니다.");
      } else if (res.status === 403) {
        setError("삭제 권한이 없습니다.");
      } else {
        setError("삭제에 실패했습니다. 잠시 후 다시 시도하세요.");
      }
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
          <DialogTitle>글 삭제</DialogTitle>
          <DialogDescription>
            정말 &quot;{title}&quot;을(를) 삭제하시겠습니까?{" "}
            <strong>댓글·첨부파일이 함께 삭제되며 되돌릴 수 없습니다.</strong>
          </DialogDescription>
        </DialogHeader>

        {error && (
          <p className="text-sm text-red-700" role="alert">
            {error}
          </p>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={deleting}>
            취소
          </Button>
          <Button variant="destructive" onClick={handleDelete} disabled={deleting}>
            {deleting ? "삭제 중..." : "삭제 확인"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
