"use client";
// src/components/StarRating.tsx
// 노란 별 평점 위젯 (ADR-0020) — 인터랙티브/읽기전용 겸용.
// 인터랙티브: hover 미리보기 + 클릭/키보드로 1~5 선택. 읽기전용: 평균 표시(반올림 채움).
import { useState, useId } from "react";
import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  /** 현재 선택값(인터랙티브) 또는 평균값(읽기전용). 0이면 미선택. */
  value: number;
  /** 인터랙티브 모드에서 별 선택 시 호출 */
  onChange?: (next: number) => void;
  /** true면 클릭/hover 불가, 평균 표시용 */
  readOnly?: boolean;
  /** 별 크기(px) */
  size?: number;
  /** 비활성(전송 중 등) */
  disabled?: boolean;
  className?: string;
  /** 그룹 접근성 라벨 */
  label?: string;
}

const STARS = [1, 2, 3, 4, 5];

export function StarRating({
  value,
  onChange,
  readOnly = false,
  size = 24,
  disabled = false,
  className,
  label = "별점",
}: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const groupId = useId();

  // 채움 기준값 — hover 중이면 hover, 아니면 value. 읽기전용은 항상 value(반올림).
  const shown = readOnly ? Math.round(value) : (hover ?? value);

  function starClass(i: number) {
    const filled = i <= shown;
    return cn(
      "transition-colors",
      filled
        ? "fill-amber-400 text-amber-400"
        : "fill-transparent text-slate-300 dark:text-slate-600"
    );
  }

  if (readOnly) {
    return (
      <span
        className={cn("inline-flex items-center gap-0.5", className)}
        role="img"
        aria-label={`${label} 5점 만점에 ${value.toFixed(1)}점`}
      >
        {STARS.map((i) => (
          <Star key={i} size={size} className={starClass(i)} aria-hidden="true" />
        ))}
      </span>
    );
  }

  // 키보드: 좌우/상하 화살표로 점수 증감
  function handleKeyDown(e: React.KeyboardEvent) {
    if (disabled || !onChange) return;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") {
      e.preventDefault();
      onChange(Math.min(5, (value || 0) + 1));
    } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
      e.preventDefault();
      onChange(Math.max(1, (value || 1) - 1));
    }
  }

  return (
    <span
      role="radiogroup"
      aria-label={label}
      className={cn("inline-flex items-center gap-0.5", className)}
      onMouseLeave={() => setHover(null)}
      onKeyDown={handleKeyDown}
    >
      {STARS.map((i) => (
        <button
          key={i}
          type="button"
          role="radio"
          aria-checked={value === i}
          aria-label={`${i}점`}
          id={`${groupId}-${i}`}
          disabled={disabled}
          tabIndex={value === i || (value === 0 && i === 1) ? 0 : -1}
          onMouseEnter={() => setHover(i)}
          onFocus={() => setHover(i)}
          onBlur={() => setHover(null)}
          onClick={() => onChange?.(i)}
          className={cn(
            "rounded p-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600",
            disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"
          )}
        >
          <Star size={size} className={starClass(i)} aria-hidden="true" />
        </button>
      ))}
    </span>
  );
}
