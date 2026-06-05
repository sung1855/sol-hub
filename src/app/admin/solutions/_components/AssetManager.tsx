"use client";
// src/app/admin/solutions/_components/AssetManager.tsx
// 솔루션 추가 스크린샷 관리 — D3
// props로 받은 asset 목록을 기반으로 추가·삭제·순서 변경·caption 편집을 수행
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { withBase } from "@/lib/basePath";

// ──────────────────────────────────────────
// 타입 정의
// ──────────────────────────────────────────
export interface AssetItem {
  id: string;
  url: string;
  caption: string | null;
  sortOrder: number;
}

interface Props {
  solutionSlug: string;
  initialAssets: AssetItem[];
  /** 내부 '추가 스크린샷' 제목 표시 여부. 호출자(카드 헤더 등)에서 이미
   * 라벨을 표시하는 경우 false로 끄면 중복 회피. 기본 true. */
  showHeading?: boolean;
}

// 클라이언트 측 파일 크기 상한 (2 MiB) — 서버도 검증하지만 UX 선검증
const MAX_BYTES = 2 * 1024 * 1024;

export function AssetManager({ solutionSlug, initialAssets, showHeading = true }: Props) {
  const router = useRouter();
  const [assets, setAssets] = useState<AssetItem[]>(initialAssets);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ──────────────────────────────────────────
  // 이미지 추가 — /api/uploads → POST /api/solutions/[slug]/assets
  // ──────────────────────────────────────────
  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    // 클라이언트 사전 검증
    if (file.size > MAX_BYTES) {
      setUploadError("파일 크기는 2MB 이하여야 합니다.");
      e.target.value = "";
      return;
    }

    setUploadError(null);
    setUploading(true);

    try {
      // 1단계: 파일을 /api/uploads로 업로드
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

      // 2단계: asset 레코드 생성
      const maxOrder = assets.reduce((max, a) => Math.max(max, a.sortOrder), -1);
      const assetRes = await fetch(
        withBase(`/api/solutions/${solutionSlug}/assets`),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: newUrl, sortOrder: maxOrder + 1 }),
        }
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

  // ──────────────────────────────────────────
  // caption 인라인 편집 — blur 시 PATCH
  // ──────────────────────────────────────────
  async function handleCaptionBlur(asset: AssetItem, newCaption: string) {
    const trimmed = newCaption.trim() || null;
    if (trimmed === asset.caption) return; // 변경 없음

    try {
      const res = await fetch(
        withBase(`/api/solutions/${solutionSlug}/assets/${asset.id}`),
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ caption: trimmed }),
        }
      );

      if (res.ok) {
        const { data: updated } = await res.json();
        setAssets((prev) =>
          prev.map((a) => (a.id === asset.id ? (updated as AssetItem) : a))
        );
        router.refresh();
      }
    } catch {
      // 실패 시 UI 변경 롤백 없이 무시 (사용자가 재시도 가능)
    }
  }

  // ──────────────────────────────────────────
  // 순서 변경 — 인접 asset과 sortOrder swap 후 PATCH 2건
  // ──────────────────────────────────────────
  async function handleMoveUp(index: number) {
    if (index === 0) return;
    await swapOrder(index, index - 1);
  }

  async function handleMoveDown(index: number) {
    if (index === assets.length - 1) return;
    await swapOrder(index, index + 1);
  }

  async function swapOrder(i: number, j: number) {
    const a = assets[i];
    const b = assets[j];
    if (!a || !b) return;

    // 낙관적 UI 업데이트
    const newAssets = [...assets];
    newAssets[i] = { ...a, sortOrder: b.sortOrder };
    newAssets[j] = { ...b, sortOrder: a.sortOrder };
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
      // 실패 시 원래 순서로 복원
      setAssets(assets);
    }
  }

  // ──────────────────────────────────────────
  // asset 삭제
  // ──────────────────────────────────────────
  async function handleDelete(assetId: string) {
    try {
      const res = await fetch(
        withBase(`/api/solutions/${solutionSlug}/assets/${assetId}`),
        { method: "DELETE" }
      );

      if (res.ok || res.status === 204) {
        setAssets((prev) => prev.filter((a) => a.id !== assetId));
        router.refresh();
      }
    } catch {
      // 실패 시 사용자에게 별도 알림 없이 무시
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {showHeading && (
        <h2 className="text-lg font-semibold text-foreground">추가 스크린샷</h2>
      )}

      {/* asset 목록 */}
      {assets.length === 0 ? (
        <p className="text-sm text-muted-foreground">등록된 스크린샷이 없습니다.</p>
      ) : (
        <div className="flex flex-col gap-3">
          {assets.map((asset, index) => (
            <div
              key={asset.id}
              className="flex items-start gap-3 p-3 rounded-lg border border-border bg-card"
            >
              {/* 썸네일 미리보기 */}
              <div className="relative w-24 h-16 flex-shrink-0 rounded overflow-hidden border border-border bg-muted">
                <Image
                  src={withBase(asset.url)}
                  alt={asset.caption ?? `스크린샷 ${index + 1}`}
                  fill
                  className="object-cover"
                  sizes="96px"
                />
              </div>

              {/* caption 인라인 편집 */}
              <div className="flex-1 flex flex-col gap-1">
                <Input
                  defaultValue={asset.caption ?? ""}
                  placeholder="caption (선택)"
                  maxLength={200}
                  className="text-sm h-8"
                  onBlur={(e) => handleCaptionBlur(asset, e.target.value)}
                  aria-label={`스크린샷 ${index + 1} caption`}
                />
                <span className="text-xs text-muted-foreground">
                  순서: {asset.sortOrder}
                </span>
              </div>

              {/* 순서 조작 + 삭제 버튼 */}
              <div className="flex flex-col gap-1 flex-shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={index === 0}
                  onClick={() => handleMoveUp(index)}
                  aria-label="위로 이동"
                >
                  ↑
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={index === assets.length - 1}
                  onClick={() => handleMoveDown(index)}
                  aria-label="아래로 이동"
                >
                  ↓
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => handleDelete(asset.id)}
                  aria-label="스크린샷 삭제"
                >
                  삭제
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 이미지 추가 영역 */}
      <div>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          onChange={handleFileChange}
          disabled={uploading}
          aria-label="스크린샷 이미지 파일 선택"
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={uploading}
          onClick={() => fileInputRef.current?.click()}
        >
          {uploading ? "업로드 중..." : "이미지 추가"}
        </Button>
        <p className="text-xs text-muted-foreground mt-1">
          PNG, JPEG, WebP / 최대 2MB
        </p>
      </div>

      {/* 업로드 에러 */}
      {uploadError && (
        <p className="text-sm text-red-700" role="alert">
          {uploadError}
        </p>
      )}
    </div>
  );
}
