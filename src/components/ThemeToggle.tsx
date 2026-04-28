"use client";
// 테마 토글 버튼 컴포넌트 — system / light / dark 3-state 순환 (ADR-0013, DESIGN_SYSTEM §1.3)
import { useEffect, useState } from "react";
import { Sun, Moon, Monitor } from "lucide-react";

// localStorage 저장 키
const STORAGE_KEY = "sol-hub-theme";

// 허용 테마 값
type Theme = "system" | "light" | "dark";

// 클릭 시 순환 순서: system → light → dark → system
const CYCLE: Theme[] = ["system", "light", "dark"];

/**
 * 실제 다크 클래스를 HTML 요소에 적용하는 헬퍼.
 * system이면 OS matchMedia 결과로 판단.
 */
function applyTheme(theme: Theme): void {
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const isDark = theme === "dark" || (theme === "system" && prefersDark);
  document.documentElement.classList.toggle("dark", isDark);
}

export function ThemeToggle() {
  // useState 지연 초기화 — 마운트 시 한 번만 localStorage 읽기 (useEffect 내 setState 회피)
  const [theme, setTheme] = useState<Theme>(() => {
    // 서버 렌더링 환경에서는 localStorage 미접근
    if (typeof window === "undefined") return "system";
    try {
      const stored = localStorage.getItem(STORAGE_KEY) as Theme | null;
      return stored && CYCLE.includes(stored) ? stored : "system";
    } catch {
      return "system";
    }
  });

  // system 모드일 때 OS 다크/라이트 변경 이벤트 구독
  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");

    function handleChange() {
      // 현재 저장된 테마를 읽어 system 모드에서만 반영
      try {
        const current = (localStorage.getItem(STORAGE_KEY) as Theme) ?? "system";
        if (current === "system") {
          applyTheme("system");
        }
      } catch {
        // localStorage 접근 실패 시 무시
      }
    }

    mediaQuery.addEventListener("change", handleChange);
    return () => mediaQuery.removeEventListener("change", handleChange);
  }, []);

  // 클릭 시 다음 테마로 순환
  function handleClick() {
    const currentIdx = CYCLE.indexOf(theme);
    const nextTheme = CYCLE[(currentIdx + 1) % CYCLE.length];

    setTheme(nextTheme);
    applyTheme(nextTheme);

    try {
      localStorage.setItem(STORAGE_KEY, nextTheme);
    } catch {
      // 저장 실패 시 무시
    }
  }

  // 현재 테마에 맞는 아이콘 선택
  const Icon = theme === "light" ? Sun : theme === "dark" ? Moon : Monitor;

  // aria-label에 현재 모드 명시 — DESIGN_SYSTEM §1.3, A11y #13
  const modeLabel = theme === "light" ? "라이트" : theme === "dark" ? "다크" : "시스템";

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={`테마 변경 (현재: ${modeLabel})`}
      title={`테마 변경 (현재: ${modeLabel})`}
      className="inline-flex items-center justify-center w-9 h-9 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      <Icon size={18} aria-hidden="true" />
    </button>
  );
}
