"use client";
// src/app/admin/solutions/_components/AssetManagerV2.tsx
// 솔루션 추가 스크린샷 관리 v2 — Gemini 시안 디자인.
// 핵심 로직(상태·핸들러·API)은 AssetManager와 동일. UI만 새로.
// 카드 wrapper + 헤더 우측 '이미지 추가' 버튼 + hover 시 노출되는 위/아래/삭제 버튼.
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { ImageIcon, Plus, ArrowUp, ArrowDown, Trash2 } from "lucide-react";
import { withBase } from "@/lib/basePath";

export interface AssetItem {
  id: string;
  url: string;
  caption: string | null;
  sortOrder: number;
}

interface Props {
  solutionSlug: string;
  initialAssets: AssetItem[];
}

const MAX_BYTES = 2 * 1024 * 1024;

export function AssetManagerV2({ solutionSlug, initialAssets }: Props) {
  const router = useRouter();
  const [assets, setAssets] = useState<AssetItem[]>(initialAssets);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > MAX_BYTES) {
      setUploadError("파일 크기는 2MB 이하여야 합니다.");
      e.target.value = "";
      return;
    }

    setUploadError(null);
    setUploading(true);

    try {
      const fd = new FormData();
      fd.append("file", file);

      const uploadRes = await fetch(withBase("/api/uploads"), { method: "POST", body: fd });
      if (!uploadRes.ok) {
        const json = await uploadRes.json().catch(() => ({}));
        setUploadError(json.error?.message ?? "업로드에 실패했습니다.");
        return;
      }

      const { data: uploaded } = await uploadRes.json();
      const newUrl: string = uploaded.url;

      const maxOrder = assets.reduce((max, a) => Math.max(max, a.sortOrder), -1);
      const assetRes = await fetch(
        withBase(`/api/solutions/${solutionSlug}/assets`),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: newUrl, sortOrder: maxOrder + 1 }),
        },
      );

      if (!assetRes.ok) {
        const json = await assetRes.json().catch(() => ({}));
        setUploadError(json.error?.message ?? "asset 등록에 실패했습니다.");
        return;
      }

      const { data: created } = await assetRes.json();
      setAssets((prev) => [...prev, created as AssetItem]);
      router.refresh();
    } catch {
      setUploadError("네트워크 오류가 발생했습니다.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function handleCaptionBlur(asset: AssetItem, newCaption: string) {
    const trimmed = newCaption.trim() || null;
    if (trimmed === asset.caption) return;
    try {
      const res = await fetch(
        withBase(`/api/solutions/${solutionSlug}/assets/${asset.id}`),
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ caption: trimmed }),
        },
      );
      if (res.ok) {
        const { data: updated } = await res.json();
        setAssets((prev) =>
          prev.map((a) => (a.id === asset.id ? (updated as AssetItem) : a)),
        );
        router.refresh();
      }
    } catch {
      // 무시
    }
  }

  async function swapOrder(i: number, j: number) {
    const a = assets[i];
    const b = assets[j];
    if (!a || !b) return;
    // 화면 위치(array index)와 sortOrder 둘 다 교환 → 스크린샷·캡션·순서가 함께 이동
    const newAssets = [...assets];
    newAssets[i] = { ...b, sortOrder: a.sortOrder };
    newAssets[j] = { ...a, sortOrder: b.sortOrder };
    setAssets(newAssets);
    try {
      await Promise.all([
        fetch(withBase(`/api/solutions/${solutionSlug}/assets/${a.id}`), {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sortOrder: b.sortOrder }),
        }),
        fetch(withBase(`/api/solutions/${solutionSlug}/assets/${b.id}`), {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sortOrder: a.sortOrder }),
        }),
      ]);
      router.refresh();
    } catch {
      setAssets(assets);
    }
  }
  const handleMoveUp = (i: number) => i > 0 && swapOrder(i, i - 1);
  const handleMoveDown = (i: number) => i < assets.length - 1 && swapOrder(i, i + 1);

  async function handleDelete(assetId: string) {
    try {
      const res = await fetch(
        withBase(`/api/solutions/${solutionSlug}/assets/${assetId}`),
        { method: "DELETE" },
      );
      if (res.ok || res.status === 204) {
        setAssets((prev) => prev.filter((a) => a.id !== assetId));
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
      {/* 카드 헤더 — 좌측 라벨 + 우측 '이미지 추가' 버튼 */}
      <div className={`${cardHeaderCls} flex justify-between items-center`}>
        <h2 className="text-xl font-bold flex items-center gap-2">
          <ImageIcon size={18} className="text-indigo-500" aria-hidden="true" />
          추가 스크린샷
        </h2>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          onChange={handleFileChange}
          disabled={uploading}
          aria-label="스크린샷 이미지 파일 선택"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          className="px-3 py-1.5 text-sm font-medium text-slate-700 dark:text-slate-300 bg-card border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-900/40 shadow-sm flex items-center gap-1 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
        >
          <Plus size={16} aria-hidden="true" />
          {uploading ? "업로드 중..." : "이미지 추가"}
        </button>
      </div>

      {/* body */}
      <div className="p-6 space-y-3">
        {assets.length === 0 ? (
          <p className="text-base text-muted-foreground text-center py-6">
            등록된 스크린샷이 없습니다. 우측 상단 &lsquo;이미지 추가&rsquo; 버튼으로 등록하세요.
          </p>
        ) : (
          assets.map((asset, index) => (
            <div
              key={asset.id}
              className="flex items-center gap-4 p-3 bg-slate-50 dark:bg-slate-900/40 border border-slate-300 dark:border-slate-600 rounded-lg group hover:border-slate-400 dark:hover:border-slate-500 transition-colors"
            >
              {/* 썸네일 */}
              <div className="relative w-32 h-20 flex-shrink-0 rounded border border-slate-200 dark:border-slate-700 bg-card overflow-hidden">
                <Image
                  src={withBase(asset.url)}
                  alt={asset.caption ?? `스크린샷 ${index + 1}`}
                  fill
                  className="object-contain"
                  sizes="128px"
                />
              </div>

              {/* caption + 순서 */}
              <div className="flex-1 min-w-0 space-y-2">
                <input
                  type="text"
                  defaultValue={asset.caption ?? ""}
                  placeholder="캡션 입력"
                  maxLength={200}
                  onBlur={(e) => handleCaptionBlur(asset, e.target.value)}
                  aria-label={`스크린샷 ${index + 1} 캡션`}
                  className="w-full px-3 py-1.5 bg-card border border-slate-300 dark:border-slate-700 rounded text-base outline-none focus:border-indigo-500"
                />
                <p className="text-sm text-muted-foreground">순서: {asset.sortOrder}</p>
              </div>

              {/* 호버 시 노출 — 위/아래/삭제 */}
              <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                  type="button"
                  onClick={() => handleMoveUp(index)}
                  disabled={index === 0}
                  aria-label="위로 이동"
                  className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 rounded disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  <ArrowUp size={16} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => handleMoveDown(index)}
                  disabled={index === assets.length - 1}
                  aria-label="아래로 이동"
                  className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 rounded disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  <ArrowDown size={16} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(asset.id)}
                  aria-label="스크린샷 삭제"
                  className="p-1.5 text-red-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded ml-2"
                >
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </div>
            </div>
          ))
        )}

        {/* 업로드 에러 */}
        {uploadError && (
          <p className="text-sm text-red-700" role="alert">
            {uploadError}
          </p>
        )}
      </div>
    </section>
  );
}
