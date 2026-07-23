"use client";
// src/app/admin/board/_components/BoardForm.tsx
// 게시판 글 작성/수정 폼 — 클라이언트 컴포넌트
// 유형(공지/일반 — pill 토글)·제목·내용(plain text). EDITOR는 일반 게시글만(유형 선택 미표시).
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pin, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { withBase } from "@/lib/basePath";
import type { BoardType } from "@/lib/validators/board";

interface Props {
  mode: "create" | "edit";
  /** edit 모드 필수 — 수정 대상 글 id */
  id?: string;
  initial?: {
    type: BoardType;
    title: string;
    content: string;
  };
  /** 공지사항 작성 가능 여부 — SUPERADMIN/ADMIN만 true. true일 때만 유형 선택 노출 */
  canCreateNotice: boolean;
}

const MAX_TITLE = 200;
const MAX_CONTENT = 50_000;

export function BoardForm({ mode, id, initial, canCreateNotice }: Props) {
  const router = useRouter();

  const [type, setType] = useState<BoardType>(initial?.type ?? "GENERAL");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [content, setContent] = useState(initial?.content ?? "");

  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFieldErrors({});
    setFormError(null);
    setSubmitting(true);

    // EDITOR는 유형 선택이 없으므로 항상 GENERAL로 전송
    const payload = {
      type: canCreateNotice ? type : "GENERAL",
      title,
      content,
    };

    const url = mode === "create" ? "/api/boards" : `/api/boards/${id}`;
    const method = mode === "create" ? "POST" : "PATCH";

    try {
      const res = await fetch(withBase(url), {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.ok || res.status === 201) {
        if (mode === "create") {
          const json = await res.json().catch(() => ({}));
          const newId = json?.data?.id;
          router.push(newId ? `/admin/board/${newId}/edit?created=1` : "/admin/board");
        } else {
          router.push(`/admin/board/${id}`);
        }
        router.refresh();
        return;
      }

      if (res.status === 400) {
        const json = await res.json().catch(() => ({}));
        setFieldErrors(json.error?.fields ?? {});
        return;
      }
      if (res.status === 403) {
        setFormError("권한이 없습니다.");
        return;
      }
      setFormError("저장에 실패했습니다. 잠시 후 다시 시도하세요.");
    } catch {
      setFormError("네트워크 오류가 발생했습니다. 잠시 후 다시 시도하세요.");
    } finally {
      setSubmitting(false);
    }
  }

  // 유형 pill 토글 버튼 스타일 헬퍼
  function typePill(value: BoardType, label: string, withPin: boolean) {
    const active = type === value;
    const base =
      "inline-flex items-center gap-1.5 rounded-lg border px-4 py-2 text-sm font-medium transition-colors";
    const on =
      value === "NOTICE"
        ? "border-indigo-600 bg-indigo-600 text-white"
        : "border-slate-800 bg-slate-800 text-white dark:border-slate-200 dark:bg-slate-200 dark:text-slate-900";
    const off =
      "border-slate-300 dark:border-slate-600 bg-card text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800";
    return (
      <button
        type="button"
        aria-pressed={active}
        onClick={() => setType(value)}
        className={`${base} ${active ? on : off}`}
      >
        {withPin && <Pin size={14} aria-hidden="true" />}
        {label}
      </button>
    );
  }

  const cardCls =
    "bg-card rounded-xl border border-slate-300 dark:border-slate-600 shadow-md overflow-hidden";
  const cardHeaderCls =
    "px-6 py-4 border-b border-slate-300 dark:border-slate-600 bg-[#e1f0ff] dark:bg-slate-800";

  return (
    <form onSubmit={handleSubmit} className="max-w-2xl">
      <section className={cardCls}>
        <div className={cardHeaderCls}>
          <h2 className="text-xl font-bold flex items-center gap-2">
            <FileText size={18} className="text-indigo-500" aria-hidden="true" />
            {mode === "create" ? "새 글 작성" : "글 수정"}
          </h2>
        </div>

        <div className="p-6 flex flex-col gap-6">
          {formError && (
            <div
              role="alert"
              className="rounded-md border border-red-300 dark:border-red-700 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-sm text-red-700 dark:text-red-400"
            >
              {formError}
            </div>
          )}

          {/* 유형 — 공지 작성 권한이 있을 때만 노출. EDITOR는 일반 게시글 고정 */}
          {canCreateNotice ? (
            <div className="flex flex-col gap-1.5">
              <Label>유형</Label>
              <div className="flex flex-wrap gap-2">
                {typePill("GENERAL", "일반 게시글", false)}
                {typePill("NOTICE", "공지사항", true)}
              </div>
              {fieldErrors.type?.[0] && (
                <p className="text-sm text-red-700">{fieldErrors.type[0]}</p>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              <Label>유형</Label>
              <p className="text-sm text-muted-foreground">
                일반 게시글 (공지사항은 관리자만 작성할 수 있습니다.)
              </p>
            </div>
          )}

          {/* 제목 */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="board-title">제목</Label>
            <Input
              id="board-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              maxLength={MAX_TITLE}
              placeholder="제목을 입력하세요"
              aria-describedby={fieldErrors.title ? "board-title-error" : undefined}
            />
            {fieldErrors.title?.[0] && (
              <p id="board-title-error" className="text-sm text-red-700">
                {fieldErrors.title[0]}
              </p>
            )}
          </div>

          {/* 내용 */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="board-content">내용</Label>
            <Textarea
              id="board-content"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              required
              rows={12}
              maxLength={MAX_CONTENT}
              placeholder="내용을 입력하세요"
              className="resize-y"
              aria-describedby={fieldErrors.content ? "board-content-error" : undefined}
            />
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">
                {fieldErrors.content?.[0] ? (
                  <span id="board-content-error" className="text-red-700">
                    {fieldErrors.content[0]}
                  </span>
                ) : (
                  "일반 텍스트로 작성됩니다."
                )}
              </span>
              <span className="text-xs text-slate-400">
                {content.length} / {MAX_CONTENT}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 버튼 */}
      <div className="flex gap-3 pt-5">
        <Button type="submit" disabled={submitting}>
          {submitting ? "저장 중..." : mode === "create" ? "등록" : "저장"}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() =>
            router.push(mode === "edit" && id ? `/admin/board/${id}` : "/admin/board")
          }
          disabled={submitting}
        >
          취소
        </Button>
      </div>
    </form>
  );
}
