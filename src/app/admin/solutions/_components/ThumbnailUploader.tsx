"use client";
// src/app/admin/solutions/_components/ThumbnailUploader.tsx
// 썸네일 업로드 위젯 — POST /api/uploads 호출 후 URL을 부모에 전달
import { useRef, useState } from "react";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { withBase } from "@/lib/basePath";

interface Props {
  value: string | null;
  onChange: (url: string | null) => void;
}

// 클라이언트 측 파일 크기 상한 (2 MiB) — 서버도 검증하지만 UX 선검증
const MAX_BYTES = 2 * 1024 * 1024;

export function ThumbnailUploader({ value, onChange }: Props) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    // 클라이언트 사전 검증 — 파일 크기 초과 시 즉시 차단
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
      // 같은 파일 재선택 가능하도록 input 초기화
      e.target.value = "";
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {value ? (
        // 미리보기 영역 — 16:9 비율 고정
        <div className="relative w-full max-w-xs">
          <div className="relative w-full aspect-video rounded-md overflow-hidden border border-border">
            <Image
              src={withBase(value)}
              alt="썸네일 미리보기"
              fill
              className="object-cover"
              sizes="(max-width: 640px) 100vw, 320px"
            />
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-2"
            onClick={() => onChange(null)}
          >
            삭제
          </Button>
        </div>
      ) : (
        // 파일 선택 영역
        <div>
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            onChange={handleFileChange}
            disabled={uploading}
            aria-label="썸네일 이미지 파일 선택"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
          >
            {uploading ? "업로드 중..." : "이미지 선택"}
          </Button>
          <p className="text-xs text-muted-foreground mt-1">
            PNG, JPEG, WebP / 최대 2MB
          </p>
        </div>
      )}

      {/* 에러 표시 */}
      {error && (
        <p className="text-sm text-red-700" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
