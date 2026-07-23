"use client";
// src/app/admin/solutions/_components/ThumbnailUploaderV2.tsx
// 썸네일 업로드 위젯 v2 — Gemini 시안의 dashed-box 디자인.
// 빈 상태: dashed border + "썸네일 추가" → 클릭 시 파일 선택.
// 이미지 상태: 16:9 박스에 cover + hover 시 검은 오버레이 + "변경하기" 텍스트.
// 우측 상단 X 버튼으로 제거.
import { useRef, useState } from "react";
import Image from "next/image";
import { ImagePlus, X } from "lucide-react";
import { withBase } from "@/lib/basePath";

interface Props {
  value: string | null;
  onChange: (url: string | null) => void;
}

// 클라이언트 측 파일 크기 상한 (2 MiB) — 서버도 검증하지만 UX 선검증
const MAX_BYTES = 2 * 1024 * 1024;

export function ThumbnailUploaderV2({ value, onChange }: Props) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > MAX_BYTES) {
      setError("파일 크기는 2MB 이하여야 합니다.");
      e.target.value = "";
      return;
    }

    setError(null);
    setUploading(true);

    try {
      const fd = new FormData();
      fd.append("file", file);

      const res = await fetch(withBase("/api/uploads"), { method: "POST", body: fd });
      if (res.ok) {
        const { data } = await res.json();
        onChange(data.url);
      } else {
        const json = await res.json().catch(() => ({}));
        setError(json.error?.message ?? "업로드에 실패했습니다.");
      }
    } catch {
      setError("업로드 중 오류가 발생했습니다.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  function handleBoxClick() {
    if (uploading) return;
    inputRef.current?.click();
  }

  function handleBoxKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      handleBoxClick();
    }
  }

  function handleRemove(e: React.MouseEvent<HTMLButtonElement>) {
    e.stopPropagation();
    onChange(null);
  }

  return (
    <div className="flex flex-col gap-2">
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="sr-only"
        onChange={handleFileChange}
        disabled={uploading}
        aria-label="썸네일 이미지 파일 선택"
      />

      {/* 클릭 가능한 16:9 박스 — 빈 상태/이미지 상태 모두 같은 박스에서 처리 */}
      <div
        role="button"
        tabIndex={0}
        onClick={handleBoxClick}
        onKeyDown={handleBoxKeyDown}
        aria-label={value ? "썸네일 이미지 변경" : "썸네일 이미지 추가"}
        className={`
          relative w-full aspect-video rounded-lg overflow-hidden cursor-pointer group
          transition-colors outline-none
          focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2
          ${
            value
              ? "border border-slate-200 dark:border-slate-700 bg-card"
              : "border-2 border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900/40 hover:bg-slate-100 dark:hover:bg-slate-900/60"
          }
          ${uploading ? "opacity-60 cursor-progress" : ""}
        `}
      >
        {value ? (
          <>
            {/* 이미지 */}
            <Image
              src={withBase(value)}
              alt="썸네일 미리보기"
              fill
              className="object-cover"
              sizes="(max-width: 640px) 100vw, 400px"
            />
            {/* hover 오버레이 — "변경하기" */}
            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
              <span className="text-white text-sm font-medium px-3 py-1.5 bg-black/50 rounded-md">
                변경하기
              </span>
            </div>
            {/* 우측 상단 제거 버튼 */}
            <button
              type="button"
              onClick={handleRemove}
              aria-label="썸네일 제거"
              className="absolute top-2 right-2 p-1.5 bg-black/50 hover:bg-red-600 text-white rounded-md opacity-0 group-hover:opacity-100 transition-opacity"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </>
        ) : (
          // 빈 상태 — 안내 UI
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-slate-500 dark:text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-300 transition-colors">
            <ImagePlus size={28} aria-hidden="true" />
            <p className="text-sm font-medium">
              {uploading ? "업로드 중..." : "썸네일 추가"}
            </p>
            <p className="text-xs text-muted-foreground">PNG · JPEG · WebP · 최대 2MB</p>
            <p className="text-xs text-muted-foreground">가로형(16:9) 이미지를 권장합니다.</p>
          </div>
        )}
      </div>

      {error && (
        <p className="text-sm text-red-700" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
