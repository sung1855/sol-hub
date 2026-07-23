"use client";
// src/components/ReviewSection.tsx
// v2 "평가 및 리뷰" 카드 — 평점 요약/분포/내 평점 + 댓글을 한 클라이언트 컴포넌트로 묶어
// 평점·댓글 작성/삭제 시 표시 항목(평균·개수·분포·댓글 수)이 즉시 라이브 갱신되도록 한다.
import { useState } from "react";
import { MessageSquare } from "lucide-react";
import { StarRating } from "@/components/StarRating";
import { CommentSection, type CommentItem } from "@/components/CommentSection";
import { withBase } from "@/lib/basePath";

// 카드 스타일 토큰 — 관리자 v2 폼과 동일
const cardCls =
  "bg-card rounded-xl border border-slate-300 dark:border-slate-600 shadow-md overflow-hidden";
const cardHeaderCls =
  "px-6 py-4 border-b border-slate-300 dark:border-slate-600 bg-[#e1f0ff] dark:bg-slate-800";

interface Props {
  slug: string;
  initialAverage: number;
  initialCount: number;
  /** 점수 분포 — index 0=1점 … index 4=5점 */
  initialDistribution: number[];
  initialMyScore: number | null;
  initialComments: CommentItem[];
  /** 전체 댓글 수(답글 포함) */
  initialCommentTotal: number;
  /** 최상위 댓글 수 — CommentSection 페이징 기준 */
  topLevelTotal: number;
  isAdmin: boolean;
  currentUserId: string | null;
  isModerator: boolean;
}

export function ReviewSection({
  slug,
  initialAverage,
  initialCount,
  initialDistribution,
  initialMyScore,
  initialComments,
  initialCommentTotal,
  topLevelTotal,
  isAdmin,
  currentUserId,
  isModerator,
}: Props) {
  // 평점 상태 (라이브)
  const [average, setAverage] = useState(initialAverage);
  const [count, setCount] = useState(initialCount);
  const [dist, setDist] = useState<number[]>(initialDistribution);
  const [myScore, setMyScore] = useState<number | null>(initialMyScore);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 댓글 수 (라이브) — CommentSection이 delta로 보고
  const [commentTotal, setCommentTotal] = useState(initialCommentTotal);

  // 평균은 API 응답(권위), 분포는 내 평점 변화로 로컬 조정(단일 관리자 기준 정확)
  async function submitScore(next: number) {
    setError(null);
    setPending(true);
    const prevMy = myScore;
    try {
      const res = await fetch(withBase(`/api/solutions/${slug}/ratings`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ score: next }),
      });
      if (res.ok) {
        const { data } = await res.json();
        setDist((d) => {
          const nd = [...d];
          if (prevMy != null) nd[prevMy - 1] = Math.max(0, nd[prevMy - 1] - 1);
          nd[next - 1] += 1;
          return nd;
        });
        setAverage(data.average);
        setCount(data.count);
        setMyScore(data.myScore);
      } else {
        const json = await res.json().catch(() => ({}));
        setError(json.error?.message ?? "평점 등록에 실패했습니다.");
      }
    } catch {
      setError("네트워크 오류가 발생했습니다.");
    } finally {
      setPending(false);
    }
  }

  async function removeScore() {
    setError(null);
    setPending(true);
    const prevMy = myScore;
    try {
      const res = await fetch(withBase(`/api/solutions/${slug}/ratings`), {
        method: "DELETE",
      });
      if (res.ok) {
        const { data } = await res.json();
        setDist((d) => {
          const nd = [...d];
          if (prevMy != null) nd[prevMy - 1] = Math.max(0, nd[prevMy - 1] - 1);
          return nd;
        });
        setAverage(data.average);
        setCount(data.count);
        setMyScore(null);
      } else {
        setError("평점 취소에 실패했습니다.");
      }
    } catch {
      setError("네트워크 오류가 발생했습니다.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section id="reviews" className={`${cardCls} scroll-mt-20`}>
      <div className={`${cardHeaderCls} flex items-center justify-between`}>
        <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-slate-100">
          <MessageSquare size={18} className="text-indigo-500" aria-hidden="true" /> 평가 및 리뷰
        </h2>
        <span className="text-sm text-slate-500 dark:text-slate-400">
          평점 {count} · 댓글 {commentTotal}
        </span>
      </div>

      <div className="space-y-6 p-6">
        {/* 평점 요약 + 분포 + 내 평점(관리자) — 한 박스에 통합 */}
        <div className="flex flex-col gap-6 rounded-xl border border-slate-300 bg-slate-50 p-6 dark:border-slate-600 dark:bg-slate-900/30 sm:flex-row sm:items-center sm:gap-8">
          {/* 평균 */}
          <div className="text-center sm:shrink-0">
            <div className="text-4xl font-bold text-slate-900 dark:text-slate-50">
              {count > 0 ? average.toFixed(1) : "—"}
            </div>
            <div className="my-1 flex justify-center">
              <StarRating value={average} readOnly size={18} label="평균 별점" />
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {count > 0 ? `${count}명 평가` : "평가 없음"}
            </div>
          </div>

          {/* 분포 */}
          <div className="w-full flex-1 space-y-2">
            {[5, 4, 3, 2, 1].map((s) => {
              const cnt = dist[s - 1] ?? 0;
              const pct = count > 0 ? Math.round((cnt / count) * 100) : 0;
              return (
                <div
                  key={s}
                  className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400"
                >
                  <span className="w-7 shrink-0">{s}점</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                    <div className="h-full bg-amber-400" style={{ width: `${pct}%` }} />
                  </div>
                  <span className="w-6 text-right">{cnt}</span>
                </div>
              );
            })}
          </div>

          {/* 내 평점 — 관리자만, 상단 구분선(모바일)/좌측 구분선(데스크탑) */}
          {isAdmin && (
            <div className="flex flex-col items-center gap-2 border-t border-slate-300 pt-5 dark:border-slate-600 sm:shrink-0 sm:border-l sm:border-t-0 sm:pl-8 sm:pt-0">
              <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                내 평점
              </span>
              <StarRating
                value={myScore ?? 0}
                onChange={submitScore}
                disabled={pending}
                size={28}
                label="내 별점 선택"
              />
              {myScore != null && (
                <button
                  type="button"
                  onClick={removeScore}
                  disabled={pending}
                  className="text-xs text-slate-500 underline hover:text-slate-700 disabled:opacity-50 dark:text-slate-400 dark:hover:text-slate-200"
                >
                  평점 취소
                </button>
              )}
              {error && (
                <p className="text-xs text-red-700" role="alert">
                  {error}
                </p>
              )}
            </div>
          )}
        </div>

        <hr className="border-slate-300 dark:border-slate-600" />

        {/* 댓글 (라이브 카운트) */}
        <div id="comments" className="scroll-mt-20">
          <h3 className="mb-4 text-sm font-semibold text-slate-500 dark:text-slate-400">
            댓글 ({commentTotal})
          </h3>
          <CommentSection
            slug={slug}
            initialComments={initialComments}
            total={topLevelTotal}
            isAdmin={isAdmin}
            currentUserId={currentUserId}
            isModerator={isModerator}
            showAvatars
            onCountChange={(delta) => setCommentTotal((t) => Math.max(0, t + delta))}
          />
        </div>
      </div>
    </section>
  );
}
