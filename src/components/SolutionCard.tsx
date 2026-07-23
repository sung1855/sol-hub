// 솔루션 카드 컴포넌트 — DESIGN_SYSTEM §6 스펙 준수
import Image from "next/image";
import Link from "next/link";
import { Star, MessageSquare, Calendar } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { colorFor, initialsFrom } from "@/lib/cardPlaceholder";
import { withBase } from "@/lib/basePath";

// 카드에 필요한 최소 필드만 받음
export interface SolutionCardProps {
  solution: {
    slug: string;
    title: string;
    summary: string;
    thumbnailUrl?: string | null;
    tags: string[];
    // 평균 별점 (ADR-0020) — 평가 0건이면 null
    averageRating?: number | null;
    ratingCount?: number;
    // 댓글 수 (ADR-0020)
    commentCount?: number;
    // 등록일 — 카드 푸터 표시용
    createdAt?: string | Date | null;
  };
}

// 최대 표시 태그 수 — DESIGN_SYSTEM §6.1
const MAX_VISIBLE_TAGS = 4;

// 등록일 포맷 — YYYY.MM.DD
function formatCardDate(value: string | Date): string {
  const d = typeof value === "string" ? new Date(value) : value;
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

export function SolutionCard({ solution }: SolutionCardProps) {
  const {
    slug,
    title,
    summary,
    thumbnailUrl,
    tags,
    averageRating,
    ratingCount,
    commentCount,
    createdAt,
  } = solution;
  const visibleTags = tags.slice(0, MAX_VISIBLE_TAGS);
  const hasRating = averageRating != null && (ratingCount ?? 0) > 0;

  return (
    // h-full로 grid 셀 전체 높이 차지 — 모든 카드 균일 높이
    <article className="h-full">
      <Link
        href={`/solutions/${slug}`}
        aria-label={`${title} 상세 보기`}
        className={cn(
          // 기본 카드 스타일 — DESIGN_SYSTEM §6.2 default 상태
          // h-full + flex 컬럼으로 콘텐츠 영역이 남는 공간을 차지
          "group flex h-full flex-col rounded-lg overflow-hidden",
          // 다크 변형 — DESIGN_SYSTEM §6.4
          "bg-white dark:bg-slate-800",
          "border border-slate-300 dark:border-slate-600 shadow-md",
          "transition-all duration-200 ease-in-out",
          // hover 상태 — DESIGN_SYSTEM §6.2 + §6.4 다크 변형
          "hover:bg-slate-50 dark:hover:bg-slate-700",
          "hover:border-slate-400 dark:hover:border-slate-500",
          "hover:shadow-lg",
          // focus-visible 포커스 링 — DESIGN_SYSTEM §5.3, A11y #13
          "focus-visible:outline-none focus-visible:ring-2",
          "focus-visible:ring-indigo-600 focus-visible:ring-offset-2",
          "dark:focus-visible:ring-offset-slate-900"
        )}
      >
        {/* 썸네일 영역 — 16:9 비율 / 다크 배경 변형 / 고정 높이 */}
        <div className="aspect-video shrink-0 overflow-hidden bg-white dark:bg-slate-800">
          {thumbnailUrl ? (
            <Image
              src={withBase(thumbnailUrl)}
              alt={`${title} 썸네일`}
              width={640}
              height={360}
              className={cn(
                "w-full h-full object-cover",
                // hover 시 미세 확대 — DESIGN_SYSTEM §6.3 hover
                "transition-transform duration-200 ease-in-out",
                "group-hover:scale-105"
              )}
            />
          ) : (
            // 썸네일 없음 — slug 해시 그라디언트 + 이니셜 placeholder
            <div
              className={cn(
                "w-full h-full flex items-center justify-center",
                "bg-gradient-to-br text-white font-bold text-3xl",
                colorFor(slug)
              )}
              aria-hidden="true"
            >
              {initialsFrom(title)}
            </div>
          )}
        </div>

        {/* 콘텐츠 영역 — flex-1로 남는 높이 흡수, 태그를 하단 고정 */}
        <div className="flex flex-1 flex-col p-4 space-y-2">
          {/* 카드 제목 — DESIGN_SYSTEM §3.2 xl / §6.4 다크 변형 */}
          <h3 className="text-xl font-semibold text-slate-900 dark:text-slate-50 line-clamp-2">
            {title}
          </h3>

          {/* 요약 — DESIGN_SYSTEM §3.3 카드 요약 / §6.4 다크 변형 */}
          <p className="text-sm text-slate-500 dark:text-slate-400 line-clamp-3">
            {summary}
          </p>

          {/* 태그 목록 — 요약 아래. 카드 폭에 맞는 만큼만 한 줄로 표시
              (max-h-7 + overflow-hidden으로 2줄째는 클립 → 줄바꿈된 태그는 숨김) */}
          {visibleTags.length > 0 && (
            <div className="flex max-h-7 flex-wrap gap-2 overflow-hidden pt-1">
              {visibleTags.map((tag) => (
                <Badge
                  key={tag}
                  variant="secondary"
                  className="rounded-full border border-indigo-200 bg-indigo-50 text-xs font-medium text-slate-900 dark:border-indigo-900/50 dark:bg-indigo-950/40 dark:text-slate-100"
                >
                  #{tag}
                </Badge>
              ))}
            </div>
          )}

          {/* 평균 별점 + 댓글 수 — mt-auto로 카드 하단(푸터) 정렬. 0건이어도 항상 표시 (ADR-0020) */}
          <div className="mt-auto flex items-center gap-3 pt-1 text-xs text-slate-600 dark:text-slate-400">
            <span
              className="flex items-center gap-1"
              aria-label={`평점 ${hasRating ? averageRating!.toFixed(1) : "없음"} (${ratingCount ?? 0}건)`}
            >
              <Star
                size={14}
                aria-hidden="true"
                className={
                  hasRating
                    ? "fill-amber-400 text-amber-400"
                    : "fill-transparent text-slate-300 dark:text-slate-600"
                }
              />
              <span className="font-medium">
                {hasRating ? averageRating!.toFixed(1) : "—"}
              </span>
            </span>
            <span
              className="flex items-center gap-1"
              aria-label={`댓글 ${commentCount ?? 0}개`}
            >
              <MessageSquare size={14} aria-hidden="true" />
              <span className="font-medium">{commentCount ?? 0}</span>
            </span>

            {/* 등록일 — 우측 정렬 */}
            {createdAt && (
              <span
                className="ml-auto flex items-center gap-1 text-slate-400 dark:text-slate-500"
                aria-label={`등록일 ${formatCardDate(createdAt)}`}
              >
                <Calendar size={14} aria-hidden="true" />
                {formatCardDate(createdAt)}
              </span>
            )}
          </div>
        </div>
      </Link>
    </article>
  );
}
