// src/app/admin/board/new/page.tsx
// 게시판 글 작성 — 서버 컴포넌트(가드) + BoardForm(create).
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { canCreateNotice } from "@/lib/authGuard";
import { BoardForm } from "../_components/BoardForm";

export const dynamic = "force-dynamic";

export default async function NewBoardPage() {
  const session = await auth();
  if (!session?.user) {
    redirect("/admin/login");
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-8 py-12">
      <div className="mb-6">
        <Link
          href="/admin/board"
          className="text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          ← 게시판
        </Link>
      </div>
      <h1 className="text-2xl font-bold text-foreground mb-6">글쓰기</h1>
      <BoardForm mode="create" canCreateNotice={canCreateNotice(session)} />
    </div>
  );
}
