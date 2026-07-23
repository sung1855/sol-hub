"use client";
// src/components/CommentSection.tsx
// 솔루션 댓글 섹션 (ADR-0020) — plain text, 관리자 작성/삭제 + 1단계 답글(대댓글). 방문자는 읽기 전용.
import { useState } from "react";
import { Trash2, Reply } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { withBase } from "@/lib/basePath";
import { COMMENTS_PAGE_SIZE } from "@/lib/comments";
import { colorFor } from "@/lib/cardPlaceholder";

export interface CommentItem {
  id: string;
  content: string;
  createdAt: string; // ISO
  author: {
    id: string;
    email: string;
    name?: string | null;
    position?: string | null;
    department?: string | null;
  } | null;
  // 답글 — 최상위 댓글에만 존재(1단계). 답글의 replies는 항상 빈 배열
  replies: CommentItem[];
}

interface Props {
  slug: string;
  /**
   * 댓글 API 베이스 경로 (미지정 시 솔루션 기본값 `/api/solutions/${slug}`).
   * 게시판 등 다른 리소스에서 재사용 시 `/api/boards/${id}` 형태로 주입.
   * 최종 호출 URL은 `${apiBase}/comments`, `${apiBase}/comments/${id}`.
   */
  apiBase?: string;
  initialComments: CommentItem[];
  /** 최상위 댓글 수 — 페이징("더 보기") 노출 판단 */
  total: number;
  isAdmin: boolean;
  currentUserId: string | null;
  /** ADMIN/SUPERADMIN은 모든 댓글 삭제 가능 */
  isModerator: boolean;
  /** 댓글/답글 좌측 아바타 표시 (기본 false) — v2 레이아웃에서 사용 */
  showAvatars?: boolean;
  /** 전체 댓글 수(답글 포함) 변화 콜백 — 작성 +1, 삭제 −(1+답글수). 외부 카운트 라이브 갱신용 */
  onCountChange?: (delta: number) => void;
}

const MAX_LEN = 1000;

// ISO → "YYYY.MM.DD" (결정적 변환 — SSR/CSR hydration 불일치 방지)
function formatDate(iso: string): string {
  return iso.slice(0, 10).replace(/-/g, ".");
}

export function CommentSection({
  slug,
  apiBase,
  initialComments,
  total: initialTotal,
  isAdmin,
  currentUserId,
  isModerator,
  showAvatars = false,
  onCountChange,
}: Props) {
  // 댓글 API 베이스 — 미지정 시 솔루션 경로로 폴백(기존 동작 유지)
  const commentsBase = apiBase ?? `/api/solutions/${slug}`;
  const [comments, setComments] = useState<CommentItem[]>(initialComments);
  const [total, setTotal] = useState(initialTotal); // 최상위 댓글 수
  const [page, setPage] = useState(1); // 로드된 페이지 수 (초기 1페이지 SSR)
  const [content, setContent] = useState("");
  const [pending, setPending] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 답글 입력 — 한 번에 하나의 답글 폼만 열림
  const [replyTarget, setReplyTarget] = useState<string | null>(null);
  const [replyContent, setReplyContent] = useState("");
  const [replyPending, setReplyPending] = useState(false);

  // 삭제 확인 대상 댓글 id (null이면 다이얼로그 닫힘)
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const hasMore = comments.length < total;

  // 다음 페이지(최상위 댓글) 로드 — 기존 항목과 id 중복 제거 후 append
  async function handleLoadMore() {
    setError(null);
    setLoadingMore(true);
    try {
      const next = page + 1;
      const res = await fetch(
        withBase(
          `${commentsBase}/comments?page=${next}&pageSize=${COMMENTS_PAGE_SIZE}`
        )
      );
      if (res.ok) {
        const json = await res.json();
        setComments((prev) => {
          const seen = new Set(prev.map((c) => c.id));
          const fresh = (json.items as CommentItem[]).filter(
            (c) => !seen.has(c.id)
          );
          return [...prev, ...fresh];
        });
        setTotal(json.total);
        setPage(next);
      } else {
        setError("댓글을 더 불러오지 못했습니다.");
      }
    } catch {
      setError("네트워크 오류가 발생했습니다.");
    } finally {
      setLoadingMore(false);
    }
  }

  // 최상위 댓글 작성
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = content.trim();
    if (!trimmed) return;
    setError(null);
    setPending(true);
    try {
      const res = await fetch(withBase(`${commentsBase}/comments`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: trimmed }),
      });
      if (res.ok) {
        const { data } = await res.json();
        setComments((prev) => [data, ...prev]);
        setTotal((t) => t + 1);
        onCountChange?.(1);
        setContent("");
      } else {
        const json = await res.json().catch(() => ({}));
        setError(json.error?.message ?? "댓글 등록에 실패했습니다.");
      }
    } catch {
      setError("네트워크 오류가 발생했습니다.");
    } finally {
      setPending(false);
    }
  }

  // 답글 작성 — parentId 최상위 댓글에 append
  async function handleReplySubmit(parentId: string) {
    const trimmed = replyContent.trim();
    if (!trimmed) return;
    setError(null);
    setReplyPending(true);
    try {
      const res = await fetch(withBase(`${commentsBase}/comments`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: trimmed, parentId }),
      });
      if (res.ok) {
        const { data } = await res.json();
        setComments((prev) =>
          prev.map((c) =>
            c.id === parentId ? { ...c, replies: [...c.replies, data] } : c
          )
        );
        onCountChange?.(1);
        setReplyContent("");
        setReplyTarget(null);
      } else {
        const json = await res.json().catch(() => ({}));
        setError(json.error?.message ?? "답글 등록에 실패했습니다.");
      }
    } catch {
      setError("네트워크 오류가 발생했습니다.");
    } finally {
      setReplyPending(false);
    }
  }

  // 다이얼로그에서 "삭제" 승인 시 실제 삭제 수행 (최상위/답글 모두 처리)
  async function confirmDelete() {
    if (!deleteTarget) return;
    const id = deleteTarget;
    const topNode = comments.find((c) => c.id === id);
    const wasTopLevel = topNode !== undefined;
    // 전체 댓글 수 변화: 최상위면 자신+답글 전부, 답글이면 1
    const countDelta = wasTopLevel ? -(1 + topNode.replies.length) : -1;
    setError(null);
    setDeleting(true);
    try {
      const res = await fetch(
        withBase(`${commentsBase}/comments/${id}`),
        { method: "DELETE" }
      );
      if (res.ok) {
        setComments((prev) =>
          prev
            .filter((c) => c.id !== id) // 최상위면 노드 제거(서버에서 답글도 cascade)
            .map((c) => ({
              ...c,
              replies: c.replies.filter((r) => r.id !== id), // 답글이면 제거
            }))
        );
        if (wasTopLevel) setTotal((t) => Math.max(0, t - 1));
        onCountChange?.(countDelta);
      } else {
        setError("댓글 삭제에 실패했습니다.");
      }
    } catch {
      setError("네트워크 오류가 발생했습니다.");
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  }

  function canDelete(c: CommentItem): boolean {
    if (!isAdmin) return false;
    if (isModerator) return true;
    return c.author != null && c.author.id === currentUserId;
  }

  // 작성자 표시명 — 이름(있으면) > 이메일 > 삭제된 관리자
  function authorName(c: CommentItem): string {
    return c.author?.name?.trim() || c.author?.email || "(삭제된 관리자)";
  }

  // 작성자 아바타 (showAvatars=true일 때) — 이니셜 + slug 해시 그라디언트
  function avatar(c: CommentItem) {
    // 이니셜은 이름(있으면) 기준, 없으면 이메일 — 끝 2글자 사용
    const label = c.author?.name?.trim() || c.author?.email || "";
    const cleaned = label.replace(/[^A-Za-z0-9가-힣]/g, "");
    const initials = cleaned ? cleaned.slice(-2).toUpperCase() : "?";
    const color = colorFor(c.author?.id ?? c.id);
    return (
      <span
        aria-hidden="true"
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${color} text-sm font-bold text-white`}
      >
        {initials}
      </span>
    );
  }

  // 작성자·날짜 헤더 + 삭제 버튼 + 본문 (아바타 제외) — 최상위/답글 공용
  function metaBlock(c: CommentItem) {
    return (
      <>
        <div className="flex items-start justify-between gap-2">
          {/* 이름 + 작성일(옆, 작고 옅게) / 아래 줄: 직급·부서 */}
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                {authorName(c)}
              </span>
              <span className="text-xs text-slate-400 dark:text-slate-500">
                {formatDate(c.createdAt)}
              </span>
            </div>
            {(c.author?.position || c.author?.department) && (
              <div className="mt-0.5 text-xs text-slate-400 dark:text-slate-500">
                {[c.author?.position, c.author?.department]
                  .filter(Boolean)
                  .join(" · ")}
              </div>
            )}
          </div>
          {canDelete(c) && (
            <button
              type="button"
              onClick={() => setDeleteTarget(c.id)}
              aria-label="댓글 삭제"
              className="shrink-0 rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
            >
              <Trash2 size={16} aria-hidden="true" />
            </button>
          )}
        </div>
        <p className="mt-2 whitespace-pre-wrap break-words text-sm text-slate-700 dark:text-slate-300">
          {c.content}
        </p>
      </>
    );
  }

  return (
    <div className="space-y-6">
      {/* 작성 폼 — 관리자만 */}
      {isAdmin && (
        <form onSubmit={handleSubmit} className="space-y-2">
          <Textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            maxLength={MAX_LEN}
            rows={3}
            placeholder="댓글을 입력하세요."
            aria-label="댓글 입력"
            className="resize-none"
          />
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400">
              {content.length} / {MAX_LEN}
            </span>
            <button
              type="submit"
              disabled={pending || content.trim().length === 0}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {pending ? "등록 중..." : "등록"}
            </button>
          </div>
        </form>
      )}

      {/* 공통 에러 표시 */}
      {error && (
        <p className="text-xs text-red-700" role="alert">
          {error}
        </p>
      )}

      {/* 목록 */}
      {comments.length === 0 ? (
        <p className="text-sm text-slate-400 dark:text-slate-500">
          아직 댓글이 없습니다.
        </p>
      ) : (
        <ul className="space-y-4">
          {comments.map((c) => (
            <li
              key={c.id}
              className="rounded-lg border border-slate-300 p-4 dark:border-slate-600"
            >
              {/* 아바타 + 콘텐츠 컬럼 — 작성자·날짜·본문·답글이 모두 같은 컬럼에 정렬 */}
              <div className="flex gap-3">
                {showAvatars && avatar(c)}
                <div className="min-w-0 flex-1 space-y-2">
                  {metaBlock(c)}

                  {/* 답글 토글 — 관리자만 (레퍼런스 스타일 아이콘 버튼) */}
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setReplyContent("");
                        setReplyTarget((prev) => (prev === c.id ? null : c.id));
                      }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400"
                    >
                      <Reply size={14} aria-hidden="true" />
                      {replyTarget === c.id ? "답글 취소" : "답글"}
                    </button>
                  )}

                  {/* 답글 입력 폼 */}
                  {isAdmin && replyTarget === c.id && (
                    <div className="space-y-2">
                      <Textarea
                        value={replyContent}
                        onChange={(e) => setReplyContent(e.target.value)}
                        maxLength={MAX_LEN}
                        rows={2}
                        placeholder="답글을 입력하세요."
                        aria-label="답글 입력"
                        className="resize-none"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setReplyTarget(null);
                            setReplyContent("");
                          }}
                          disabled={replyPending}
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          취소
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReplySubmit(c.id)}
                          disabled={replyPending || replyContent.trim().length === 0}
                          className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {replyPending ? "등록 중..." : "답글 등록"}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* 답글 목록 — 좌측 보더로 들여쓰기 */}
                  {c.replies.length > 0 && (
                    <ul className="space-y-3 border-l-2 border-slate-300 pl-4 dark:border-slate-600">
                      {c.replies.map((r) => (
                        <li key={r.id}>
                          <div className="flex gap-3">
                            {showAvatars && avatar(r)}
                            <div className="min-w-0 flex-1">{metaBlock(r)}</div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* 페이징 — 남은 최상위 댓글이 있으면 "더 보기" */}
      {hasMore && (
        <div className="flex flex-col items-center gap-1 pt-2">
          <button
            type="button"
            onClick={handleLoadMore}
            disabled={loadingMore}
            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            {loadingMore
              ? "불러오는 중..."
              : `댓글 더 보기 (${total - comments.length}개 남음)`}
          </button>
          <span className="text-xs text-slate-400">
            {comments.length} / {total}
          </span>
        </div>
      )}

      {/* 삭제 확인 다이얼로그 (window.confirm 대체) */}
      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeleteTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>댓글 삭제</DialogTitle>
            <DialogDescription>
              이 댓글을 삭제하시겠습니까? 답글이 있으면 함께 삭제되며, 되돌릴 수 없습니다.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              disabled={deleting}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              취소
            </button>
            <button
              type="button"
              onClick={confirmDelete}
              disabled={deleting}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {deleting ? "삭제 중..." : "삭제"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
