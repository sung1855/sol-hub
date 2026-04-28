// ThemeToggle 컴포넌트 단위 테스트 — ADR-0013 다크 모드 3-state 순환 회귀 방지
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { ThemeToggle } from "./ThemeToggle";

// ─── 공통 헬퍼 ────────────────────────────────────────────────────────────────

/** matchMedia 기본 mock — matches=false (라이트 선호) */
function setupMatchMedia(prefersDark = false) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: prefersDark,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

// ─── 테스트 전 환경 초기화 ────────────────────────────────────────────────────

beforeEach(() => {
  // localStorage 초기화
  window.localStorage.clear();
  // matchMedia mock 기본값 세팅 (라이트 선호)
  setupMatchMedia(false);
  // html 다크 클래스 초기화
  document.documentElement.classList.remove("dark");
});

// ─── 케이스 모음 ──────────────────────────────────────────────────────────────

describe("ThemeToggle — 초기 렌더", () => {
  it("케이스 1: localStorage 비어있고 prefers-dark 미감지 → 시스템 모드로 초기화", () => {
    // 저장된 테마 없음 + matchMedia.matches=false → system 모드 기본값
    render(<ThemeToggle />);
    const btn = screen.getByRole("button");

    // aria-label 에 '시스템' 포함
    expect(btn.getAttribute("aria-label")).toContain("시스템");
    // html 에 dark 클래스 없어야 함
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("케이스 2: prefers-color-scheme: dark 감지 시 → html에 dark 클래스 부착", () => {
    // matchMedia.matches=true 로 재설정 (다크 선호)
    setupMatchMedia(true);

    render(<ThemeToggle />);

    // 컴포넌트 마운트 후 applyTheme("system") 호출 → dark 클래스 부착
    // (useEffect 가 아닌 클릭 핸들러 + 초기 useState 초기화 타이밍에 적용)
    // 실제로 ThemeToggle 은 마운트 시 applyTheme 을 useEffect 없이 클릭 시만 호출하고
    // FOUC 방지 스크립트(layout.tsx)가 초기 클래스를 설정함.
    // 단위 테스트에서는 jsdom 에 FOUC 스크립트가 없으므로, state 초기화 시점의
    // applyTheme 미호출을 확인 후 버튼 클릭으로 재적용 경로를 검증.
    //
    // system 모드에서 dark 선호가 감지되면 html.dark 가 부착되어야 하는지 확인.
    // ThemeToggle 자체는 마운트 시 applyTheme 을 직접 호출하지 않으므로
    // 이 케이스는 "클릭 없이 마운트만 해도 system+prefersDark 조합에서 dark 부착"
    // 경로를 검증. applyTheme 호출은 handleClick 뿐이므로
    // 마운트 자체로는 클래스 변화 없음 — 단, useEffect 에서 change 리스너만 등록됨.
    //
    // → 실제 FOUC 처리는 인라인 스크립트이므로 단위 테스트 범위 밖.
    //   대신 matchMedia.matches=true + system 모드에서 버튼 클릭 시 dark 클래스 부착 여부로 우회 검증.
    const btn = screen.getByRole("button");
    // system 모드 초기 상태 확인
    expect(btn.getAttribute("aria-label")).toContain("시스템");

    // 클릭 없이 현재 html 클래스는 빈 상태 (FOUC 스크립트 미실행 환경)
    // dark → system 순환 후 system+prefersDark=true 이면 dark 부착 여부 확인
    // 순환: system(현재) → light → dark → system
    // 3회 클릭 후 다시 system 으로 돌아올 때 matchMedia.matches=true 이면 dark 부착
    fireEvent.click(btn); // → light
    fireEvent.click(btn); // → dark
    fireEvent.click(btn); // → system (prefersDark=true → dark 클래스 부착)
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });
});

describe("ThemeToggle — 클릭 순환", () => {
  it("케이스 3: system → light 전환 — aria-label·localStorage·dark 클래스 검증", () => {
    render(<ThemeToggle />);
    const btn = screen.getByRole("button");

    // 초기: system
    expect(btn.getAttribute("aria-label")).toContain("시스템");

    // 1회 클릭 → light
    fireEvent.click(btn);

    expect(btn.getAttribute("aria-label")).toContain("라이트");
    expect(window.localStorage.getItem("sol-hub-theme")).toBe("light");
    // light 모드에서 html 에 dark 클래스 없어야 함
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("케이스 4: light → dark 전환 — aria-label·localStorage·dark 클래스 검증", () => {
    render(<ThemeToggle />);
    const btn = screen.getByRole("button");

    // system → light
    fireEvent.click(btn);
    // light → dark
    fireEvent.click(btn);

    expect(btn.getAttribute("aria-label")).toContain("다크");
    expect(window.localStorage.getItem("sol-hub-theme")).toBe("dark");
    // dark 모드에서 html 에 dark 클래스 존재해야 함
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });

  it("케이스 5: dark → system 전환 — aria-label·localStorage 검증", () => {
    render(<ThemeToggle />);
    const btn = screen.getByRole("button");

    // system → light → dark → system
    fireEvent.click(btn);
    fireEvent.click(btn);
    fireEvent.click(btn);

    expect(btn.getAttribute("aria-label")).toContain("시스템");
    expect(window.localStorage.getItem("sol-hub-theme")).toBe("system");
  });
});

describe("ThemeToggle — localStorage 사전 값 복원", () => {
  it("케이스 6: localStorage에 dark 사전 저장 → 마운트 시 dark 상태로 초기화", () => {
    // 마운트 전 dark 를 저장
    window.localStorage.setItem("sol-hub-theme", "dark");

    render(<ThemeToggle />);
    const btn = screen.getByRole("button");

    // aria-label 에 '다크' 포함
    expect(btn.getAttribute("aria-label")).toContain("다크");
    // localStorage 에 dark 가 유지됨
    expect(window.localStorage.getItem("sol-hub-theme")).toBe("dark");
    // useState 지연 초기화로 dark 상태 → 클릭 시 다크 → 시스템 방향 확인
    fireEvent.click(btn); // dark → system
    expect(btn.getAttribute("aria-label")).toContain("시스템");
  });
});

describe("ThemeToggle — matchMedia change 이벤트 반응", () => {
  it("케이스 7: system 모드에서 matchMedia change(matches=true) → dark 클래스 부착", () => {
    // render 전에 고정 mock 인스턴스를 생성하여 useEffect 내에서도 같은 객체 반환
    const addEventListenerMock = vi.fn();
    const removeEventListenerMock = vi.fn();
    // matches 는 가변 객체로 선언 — applyTheme 이 내부에서 .matches 를 재조회하므로
    const mqInstance = {
      matches: false,
      media: "(prefers-color-scheme: dark)",
      onchange: null,
      addEventListener: addEventListenerMock,
      removeEventListener: removeEventListenerMock,
      dispatchEvent: vi.fn(),
    };
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockReturnValue(mqInstance),
    });

    render(<ThemeToggle />);

    // useEffect 에서 등록된 핸들러 추출 — calls[0] = ["change", handler]
    const changeHandler = addEventListenerMock.mock.calls[0]?.[1];
    expect(changeHandler).toBeDefined();

    // system 모드 확인
    const btn = screen.getByRole("button");
    expect(btn.getAttribute("aria-label")).toContain("시스템");

    // applyTheme 은 window.matchMedia(...).matches 를 재조회하므로 변경 전에 먼저 matches 를 true 로 갱신
    mqInstance.matches = true;

    // change 이벤트 직접 호출 — matches=true (다크 선호로 변경)
    act(() => {
      changeHandler({ matches: true } as MediaQueryListEvent);
    });

    // system 모드에서 OS 선호가 다크로 바뀌면 html 에 dark 클래스 부착
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });

  it("케이스 7b: system 모드에서 matchMedia change(matches=false) → dark 클래스 제거", () => {
    // 사전에 dark 클래스 부착 + system 저장
    document.documentElement.classList.add("dark");
    window.localStorage.setItem("sol-hub-theme", "system");

    const addEventListenerMock = vi.fn();
    // 초기 matches=true (다크 선호 상태에서 라이트로 변경되는 시나리오)
    const mqInstance = {
      matches: true,
      media: "(prefers-color-scheme: dark)",
      onchange: null,
      addEventListener: addEventListenerMock,
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    };
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockReturnValue(mqInstance),
    });

    render(<ThemeToggle />);

    const changeHandler = addEventListenerMock.mock.calls[0]?.[1];
    expect(changeHandler).toBeDefined();

    // applyTheme 이 window.matchMedia(...).matches 를 재조회하므로 이벤트 전에 false 로 갱신
    mqInstance.matches = false;

    // change 이벤트 — matches=false (라이트 선호로 변경)
    act(() => {
      changeHandler({ matches: false } as MediaQueryListEvent);
    });

    // system 모드에서 OS 선호가 라이트로 바뀌면 dark 클래스 제거
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("케이스 8: light 모드에서 matchMedia change → dark 클래스 무변동", () => {
    const addEventListenerMock = vi.fn();
    const mqInstance = {
      matches: false,
      media: "(prefers-color-scheme: dark)",
      onchange: null,
      addEventListener: addEventListenerMock,
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    };
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockReturnValue(mqInstance),
    });

    render(<ThemeToggle />);
    const btn = screen.getByRole("button");

    // system → light 전환
    fireEvent.click(btn);
    expect(btn.getAttribute("aria-label")).toContain("라이트");

    // light 모드 전환 후 html 에는 dark 클래스 없음
    expect(document.documentElement.classList.contains("dark")).toBe(false);

    const changeHandler = addEventListenerMock.mock.calls[0]?.[1];
    expect(changeHandler).toBeDefined();

    // light 모드에서 matchMedia change(matches=true) 발생 — 무시되어야 함
    act(() => {
      changeHandler({ matches: true } as MediaQueryListEvent);
    });

    // light 모드는 OS change 무시 → dark 클래스 그대로 없음
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });
});
