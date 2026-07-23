// src/app/admin/board/[id]/edit/page.tsx
// 게시판 글 수정 — 서버 가드(작성자/관리자) + BoardForm(edit) + 첨부 관리.
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { canCreateNotice, canEditBoardPost } from "@/lib/authGuard";
import { BoardForm } from "../../_components/BoardForm";
import { BoardAttachmentManager } from "../../_components/BoardAttachmentManager";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function EditBoardPage({ params, searchParams }: PageProps) {
  const session = await auth();
  if (!session?.user) {
    redirect("/admin/login");
  }

  const { id } = await params;
  const { created } = await searchParams;

  const post = await prisma.boardPost.findUnique({
    where: { id },
    include: { attachments: { orderBy: { sortOrder: "asc" } } },
  });
  if (!post) {
    notFound();
  }
  // 작성자 본인 또는 관리자만 편집 가능
  if (!canEditBoardPost(session, post.createdById)) {
    redirect(`/admin/board/${id}`);
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-8 py-12">
      <div className="mb-6">
        <Link
          href={`/admin/board/${id}`}
          className="text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          ← 글 보기
        </Link>
      </div>

      {created && (
        <div
          role="status"
          className="mb-6 rounded-md border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-400"
        >
          글이 등록되었습니다. 필요하면 첨부파일을 추가하세요.
        </div>
      )}

      <h1 className="text-2xl font-bold text-foreground mb-6">글 수정</h1>

      <BoardForm
        mode="edit"
        id={post.id}
        initial={{ type: post.type, title: post.title, content: post.content }}
        canCreateNotice={canCreateNotice(session)}
      />

      <div className="mt-10">
        <BoardAttachmentManager
          boardId={post.id}
          initialAttachments={post.attachments.map((a) => ({
            id: a.id,
            url: a.url,
            filename: a.filename,
            mime: a.mime,
            size: a.size,
            sortOrder: a.sortOrder,
          }))}
        />
      </div>
    </div>
  );
}
