"use client";
// src/app/admin/admins/_components/DeleteAdminButton.tsx
// 관리자 삭제 버튼 — shadcn Dialog 확인 후 DELETE 요청
// DeleteSolutionButton과 동일 패턴
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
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
  email: string;
  isSelf: boolean;
}

export function DeleteAdminButton({ id, email, isSelf }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete() {
    setError(null);
    setDeleting(true);

    try {
      const res = await fetch(`/api/admins/${id}`, {
        method: "DELETE",
      });

      if (res.status === 204) {
        setOpen(false);
        router.refresh();
      } else if (res.status === 404) {
        setError("이미 삭제되었거나 존재하지 않는 관리자입니다.");
      } else if (res.status === 400) {
        setError("자기 자신은 삭제할 수 없습니다.");
      } else {
        setError("삭제에 실패했습니다. 잠시 후 다시 시도하세요.");
      }
    } catch {
      setError("네트워크 오류가 발생했습니다.");
    } finally {
      setDeleting(false);
    }
  }

  // 자기 자신인 경우 비활성 + 도움말 표시
  if (isSelf) {
    return (
      <Button
        variant="destructive"
        size="sm"
        disabled
        title="자기 자신은 삭제할 수 없습니다."
        aria-disabled="true"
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
          <DialogTitle>관리자 삭제</DialogTitle>
          <DialogDescription>
            정말 &quot;{email}&quot; 계정을 삭제하시겠습니까?{" "}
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
