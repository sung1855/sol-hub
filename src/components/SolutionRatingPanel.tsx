"use client";
// src/components/SolutionRatingPanel.tsx
// 솔루션 평가 패널 (ADR-0020) — 평균 요약(읽기전용) + 관리자 인터랙티브 별점.
import { useState } from "react";
import { StarRating } from "@/components/StarRating";
import { withBase } from "@/lib/basePath";

interface Props {
  slug: string;
  initialAverage: number;
  initialCount: number;
  /** 현재 관리자의 기존 평점 (없으면 null) */
  initialMyScore: number | null;
  /** 로그인한 관리자 여부 — 인터랙티브 위젯 노출 조건 */
  isAdmin: boolean;
}

export function SolutionRatingPanel({
  slug,
  initialAverage,
  initialCount,
  initialMyScore,
  isAdmin,
}: Props) {
  const [average, setAverage] = useState(initialAverage);
  const [count, setCount] = useState(initialCount);
  const [myScore, setMyScore] = useState<number | null>(initialMyScore);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submitScore(next: number) {
    setError(null);
    setPending(true);
    try {
      const res = await fetch(withBase(`/api/solutions/${slug}/ratings`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ score: next }),
      });
      if (res.ok) {
        const { data } = await res.json();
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
    try {
      const res = await fetch(withBase(`/api/solutions/${slug}/ratings`), {
        method: "DELETE",
      });
      if (res.ok) {
        const { data } = await res.json();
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
    <div className="space-y-4">
      {/* 평균 요약 */}
      <div className="flex items-center gap-3">
        <span className="text-3xl font-bold text-slate-900 dark:text-slate-50">
          {count > 0 ? average.toFixed(1) : "—"}
        </span>
        <div className="flex flex-col">
          <StarRating value={average} readOnly size={20} label="평균 별점" />
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {count > 0 ? `${count}개 평점` : "아직 평점이 없습니다."}
          </span>
        </div>
      </div>

      {/* 관리자 인터랙티브 별점 */}
      {isAdmin && (
        <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-4 dark:border-slate-700">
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
            <p className="w-full text-xs text-red-700" role="alert">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
