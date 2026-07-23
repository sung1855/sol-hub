"use client";
// src/app/admin/solutions/_components/AttachmentManagerV2.tsx
// 솔루션 첨부파일 관리 v2 (ADR-0021) — AssetManagerV2 패턴 미러링.
// /api/attachments 업로드 → /api/solutions/[slug]/attachments DB 등록 → 목록/정렬/삭제.
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Paperclip,
  Plus,
  ArrowUp,
  ArrowDown,
  Trash2,
  FileText,
  FileArchive,
  FileImage,
  File as FileIcon,
} from "lucide-react";
import { withBase } from "@/lib/basePath";
import { ATTACHMENT_ACCEPT, MAX_ATTACHMENT_SIZE } from "@/lib/attachments";
import { formatBytes } from "@/lib/formatBytes";

export interface AttachmentItem {
  id: string;
  url: string;
  filename: string;
  mime: string;
  size: number;
  sortOrder: number;
}

interface Props {
  solutionSlug: string;
  initialAttachments: AttachmentItem[];
}

// MIME → lucide 아이콘
function iconFor(mime: string) {
  if (mime === "application/pdf") return FileText;
  if (mime === "application/zip") return FileArchive;
  if (mime.startsWith("image/")) return FileImage;
  if (mime.includes("officedocument")) return FileText;
  return FileIcon;
}

export function AttachmentManagerV2({ solutionSlug, initialAttachments }: Props) {
  const router = useRouter();
  const [items, setItems] = useState<AttachmentItem[]>(initialAttachments);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > MAX_ATTACHMENT_SIZE) {
      setUploadError("파일 크기는 50MB 이하여야 합니다.");
      e.target.value = "";
      return;
    }

    setUploadError(null);
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);

      const uploadRes = await fetch(withBase("/api/attachments"), {
        method: "POST",
        body: fd,
      });
      if (!uploadRes.ok) {
        const json = await uploadRes.json().catch(() => ({}));
        setUploadError(json.error?.message ?? "업로드에 실패했습니다.");
        return;
      }
      const { data: uploaded } = await uploadRes.json();

      const maxOrder = items.reduce((max, a) => Math.max(max, a.sortOrder), -1);
      const createRes = await fetch(
        withBase(`/api/solutions/${solutionSlug}/attachments`),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            url: uploaded.url,
            key: uploaded.key,
            filename: file.name,
            mime: uploaded.mime,
            size: uploaded.size,
            sortOrder: maxOrder + 1,
          }),
        }
      );
      if (!createRes.ok) {
        const json = await createRes.json().catch(() => ({}));
        setUploadError(json.error?.message ?? "첨부 등록에 실패했습니다.");
        return;
      }
      const { data: created } = await createRes.json();
      setItems((prev) => [...prev, created as AttachmentItem]);
      router.refresh();
    } catch {
      setUploadError("네트워크 오류가 발생했습니다.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function swapOrder(i: number, j: number) {
    const a = items[i];
    const b = items[j];
    if (!a || !b) return;
    const next = [...items];
    next[i] = { ...b, sortOrder: a.sortOrder };
    next[j] = { ...a, sortOrder: b.sortOrder };
    setItems(next);
    try {
      await Promise.all([
        fetch(withBase(`/api/solutions/${solutionSlug}/attachments/${a.id}`), {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sortOrder: b.sortOrder }),
        }),
        fetch(withBase(`/api/solutions/${solutionSlug}/attachments/${b.id}`), {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sortOrder: a.sortOrder }),
        }),
      ]);
      router.refresh();
    } catch {
      setItems(items);
    }
  }
  const moveUp = (i: number) => i > 0 && swapOrder(i, i - 1);
  const moveDown = (i: number) => i < items.length - 1 && swapOrder(i, i + 1);

  async function handleDelete(id: string) {
    try {
      const res = await fetch(
        withBase(`/api/solutions/${solutionSlug}/attachments/${id}`),
        { method: "DELETE" }
      );
      if (res.ok || res.status === 204) {
        setItems((prev) => prev.filter((a) => a.id !== id));
        router.refresh();
      }
    } catch {
      // 무시
    }
  }

  const cardCls =
    "bg-card rounded-xl border border-slate-300 dark:border-slate-600 shadow-md overflow-hidden";
  const cardHeaderCls =
    "px-6 py-4 border-b border-slate-300 dark:border-slate-600 bg-[#e1f0ff] dark:bg-slate-800";

  return (
    <section className={cardCls}>
      <div className={`${cardHeaderCls} flex justify-between items-center`}>
        <h2 className="text-xl font-bold flex items-center gap-2">
          <Paperclip size={18} className="text-indigo-500" aria-hidden="true" />
          첨부파일
        </h2>
        <input
          ref={fileInputRef}
          type="file"
          accept={ATTACHMENT_ACCEPT}
          className="sr-only"
          onChange={handleFileChange}
          disabled={uploading}
          aria-label="첨부파일 선택"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          className="px-3 py-1.5 text-sm font-medium text-slate-700 dark:text-slate-300 bg-card border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-900/40 shadow-sm flex items-center gap-1 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
        >
          <Plus size={16} aria-hidden="true" />
          {uploading ? "업로드 중..." : "파일 추가"}
        </button>
      </div>

      <div className="p-6 space-y-3">
        {items.length === 0 ? (
          <p className="text-base text-muted-foreground text-center py-6">
            등록된 첨부파일이 없습니다. 우측 상단 &lsquo;파일 추가&rsquo; 버튼으로 등록하세요.
            <br />
            <span className="text-sm">
              PDF, Word/Excel/PowerPoint, ZIP, 이미지 (최대 50MB)
            </span>
          </p>
        ) : (
          items.map((item, index) => {
            const Icon = iconFor(item.mime);
            return (
              <div
                key={item.id}
                className="flex items-center gap-4 p-3 bg-slate-50 dark:bg-slate-900/40 border border-slate-300 dark:border-slate-600 rounded-lg group hover:border-slate-400 dark:hover:border-slate-500 transition-colors"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded bg-indigo-100 text-indigo-600 dark:bg-indigo-950/40 dark:text-indigo-400">
                  <Icon size={20} aria-hidden="true" />
                </span>
                <div className="flex-1 min-w-0">
                  <p className="truncate text-base font-medium text-slate-800 dark:text-slate-200">
                    {item.filename}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {formatBytes(item.size)} · 순서 {item.sortOrder}
                  </p>
                </div>
                <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={() => moveUp(index)}
                    disabled={index === 0}
                    aria-label="위로 이동"
                    className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 rounded disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <ArrowUp size={16} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveDown(index)}
                    disabled={index === items.length - 1}
                    aria-label="아래로 이동"
                    className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 rounded disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <ArrowDown size={16} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(item.id)}
                    aria-label="첨부파일 삭제"
                    className="p-1.5 text-red-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded ml-2"
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })
        )}

        {uploadError && (
          <p className="text-sm text-red-700" role="alert">
            {uploadError}
          </p>
        )}
      </div>
    </section>
  );
}
