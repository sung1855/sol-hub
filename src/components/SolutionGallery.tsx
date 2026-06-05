// src/components/SolutionGallery.tsx
// 솔루션 상세 페이지용 추가 스크린샷 갤러리 — D3
// assets가 비어있으면 렌더하지 않음 (호출부에서 조건 없이 전달 가능)
import Image from "next/image";
import { withBase } from "@/lib/basePath";

export interface GalleryAsset {
  id: string;
  url: string;
  caption: string | null;
  sortOrder: number;
}

interface Props {
  assets: GalleryAsset[];
}

export function SolutionGallery({ assets }: Props) {
  // assets가 없으면 렌더하지 않음
  if (assets.length === 0) return null;

  return (
    <section aria-label="스크린샷 갤러리" className="mb-8">
      <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50 mb-4">
        스크린샷
      </h2>

      {/* 2열 그리드 — sm 이상에서 3열 */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {assets.map((asset, index) => (
          <figure key={asset.id} className="flex flex-col gap-1">
            {/* 이미지 — 16:9 비율 고정 */}
            <div className="relative aspect-video overflow-hidden rounded-md border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800">
              <Image
                src={withBase(asset.url)}
                alt={asset.caption ?? `스크린샷 ${index + 1}`}
                fill
                className="object-cover"
                sizes="(max-width: 640px) 50vw, 33vw"
              />
            </div>
            {/* caption — 있을 때만 표시 */}
            {asset.caption && (
              <figcaption className="text-xs text-slate-500 dark:text-slate-400 text-center">
                {asset.caption}
              </figcaption>
            )}
          </figure>
        ))}
      </div>
    </section>
  );
}
