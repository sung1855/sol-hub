// src/app/admin/board/[id]/page.tsx
// 게시판 글 상세 — 서버 컴포넌트. 본문(plain text)·첨부 다운로드·댓글.
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  Download,
  FileText,
  FileArchive,
  FileImage,
  File as FileIcon,
  Pin,
  Paperclip,
  MessageSquare,
} from "lucide-react";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hasRole, canEditBoardPost } from "@/lib/authGuard";
import { withBase } from "@/lib/basePath";
import { formatBytes } from "@/lib/formatBytes";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CommentSection, type CommentItem } from "@/components/CommentSection";
import { DeleteBoardButton } from "../_components/DeleteBoardButton";

export const dynamic = "force-dynamic";

const COMMENTS_PAGE_SIZE = 20;

interface PageProps {
  params: Promise<{ id: string }>;
}

function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function iconFor(mime: string) {
  if (mime === "application/pdf") return FileText;
  if (mime === "application/zip") return FileArchive;
  if (mime.startsWith("image/")) return FileImage;
  if (mime.includes("officedocument")) return FileText;
  return FileIcon;
}

export default async function BoardDetailPage({ params }: PageProps) {
  const session = await auth();
  if (!session?.user) {
    redirect("/admin/login");
  }

  const { id } = await params;

  const post = await prisma.boardPost.findUnique({
    where: { id },
    include: {
      createdBy: { select: { name: true, email: true, position: true, department: true } },
      attachments: { orderBy: { sortOrder: "asc" } },
    },
  });
  if (!post) {
    notFound();
  }

  // 댓글 첫 페이지 + 최상위 댓글 수
  const authorSelect = {
    select: { id: true, email: true, name: true, position: true, department: true },
  } as const;
  const [commentRows, commentTotal] = await prisma.$transaction([
    prisma.boardComment.findMany({
      where: { boardPostId: post.id, parentId: null },
      orderBy: { createdAt: "desc" },
      take: COMMENTS_PAGE_SIZE,
      select: {
        id: true,
        content: true,
        createdAt: true,
        adminUser: authorSelect,
        replies: {
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            content: true,
            createdAt: true,
            adminUser: authorSelect,
          },
        },
      },
    }),
    prisma.boardComment.count({ where: { boardPostId: post.id, parentId: null } }),
  ]);

  const initialComments: CommentItem[] = commentRows.map((c) => ({
    id: c.id,
    content: c.content,
    createdAt: c.createdAt.toISOString(),
    author: c.adminUser,
    replies: c.replies.map((r) => ({
      id: r.id,
      content: r.content,
      createdAt: r.createdAt.toISOString(),
      author: r.adminUser,
      replies: [],
    })),
  }));

  const editable = canEditBoardPost(session, post.createdById);
  const isModerator = hasRole(session, "SUPERADMIN", "ADMIN");
  const author =
    post.createdBy?.name?.trim() || post.createdBy?.email || "(삭제된 관리자)";
  const meta = [post.createdBy?.position, post.createdBy?.department]
    .filter(Boolean)
    .join(" · ");

  const cardCls =
    "bg-card rounded-xl border border-slate-300 dark:border-slate-600 shadow-md overflow-hidden";
  const cardHeaderCls =
    "px-6 py-4 border-b border-slate-300 dark:border-slate-600 bg-[#e1f0ff] dark:bg-slate-800";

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

      {/* 글 카드 */}
      <section className={cardCls}>
        <div className={`${cardHeaderCls} flex items-center justify-between gap-4`}>
          {post.type === "NOTICE" ? (
            <Badge className="bg-indigo-600 text-white hover:bg-indigo-600 gap-1">
              <Pin size={12} aria-hidden="true" />
              공지사항
            </Badge>
          ) : (
            <Badge variant="secondary">일반 게시글</Badge>
          )}
          {editable && (
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" asChild>
                <Link href={`/admin/board/${post.id}/edit`}>편집</Link>
              </Button>
              <DeleteBoardButton id={post.id} title={post.title} />
            </div>
          )}
        </div>

        <div className="p-6">
          <h1 className="text-2xl font-bold text-foreground mb-2">{post.title}</h1>
          <div className="text-sm text-muted-foreground border-b border-slate-200 dark:border-slate-700 pb-4 mb-6">
            <span className="font-medium text-foreground">{author}</span>
            {meta && <span className="ml-2">· {meta}</span>}
            <span className="ml-2">· {formatDate(post.createdAt)}</span>
          </div>

          {/* 본문 — plain text */}
          <div className="whitespace-pre-wrap break-words text-base leading-7 text-foreground min-h-[4rem]">
            {post.content}
          </div>
        </div>
      </section>

      {/* 첨부파일 카드 */}
      {post.attachments.length > 0 && (
        <section className={`${cardCls} mt-6`}>
          <div className={cardHeaderCls}>
            <h2 className="text-xl font-bold flex items-center gap-2">
              <Paperclip size={18} className="text-indigo-500" aria-hidden="true" />
              첨부파일
            </h2>
          </div>
          <ul className="p-6 space-y-2">
            {post.attachments.map((a) => {
              const Icon = iconFor(a.mime);
              return (
                <li key={a.id}>
                  <a
                    href={withBase(`/api/boards/${post.id}/attachments/${a.id}/download`)}
                    className="flex items-center gap-3 rounded-lg border border-slate-300 dark:border-slate-600 p-3 hover:border-slate-400 dark:hover:border-slate-500 transition-colors"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded bg-indigo-100 text-indigo-600 dark:bg-indigo-950/40 dark:text-indigo-400">
                      <Icon size={18} aria-hidden="true" />
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block truncate text-sm font-medium text-foreground">
                        {a.filename}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {formatBytes(a.size)}
                      </span>
                    </span>
                    <Download size={16} className="text-slate-400" aria-hidden="true" />
                  </a>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* 댓글 카드 */}
      <section className={`${cardCls} mt-6`}>
        <div className={cardHeaderCls}>
          <h2 className="text-xl font-bold flex items-center gap-2">
            <MessageSquare size={18} className="text-indigo-500" aria-hidden="true" />
            댓글
            {commentTotal > 0 && (
              <span className="text-indigo-600">{commentTotal}</span>
            )}
          </h2>
        </div>
        <div className="p-6">
          <CommentSection
            slug={post.id}
            apiBase={`/api/boards/${post.id}`}
            initialComments={initialComments}
            total={commentTotal}
            isAdmin={true}
            currentUserId={session.user.id}
            isModerator={isModerator}
            showAvatars
          />
        </div>
      </section>
    </div>
  );
}
