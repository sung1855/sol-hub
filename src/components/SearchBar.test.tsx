// src/components/SearchBar.test.tsx
// SearchBar 컴포넌트 단위 테스트
// "use client" 클라이언트 컴포넌트 — useRouter/useSearchParams mock 필요
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { SearchBar } from "./SearchBar";

// ─────────────────────────────────────────
// Next.js 라우터 mock
// ─────────────────────────────────────────
const mockPush = vi.fn();
const mockReplace = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
  }),
  useSearchParams: () => new URLSearchParams(),
}));

// lucide-react 아이콘을 단순 span 으로 대체 (jsdom 렌더 단순화)
vi.mock("lucide-react", () => ({
  Search: () => <span aria-hidden="true" data-testid="search-icon" />,
}));

// shadcn Input 을 일반 input 으로 대체
vi.mock("@/components/ui/input", () => ({
  Input: (props: React.InputHTMLAttributes<HTMLInputElement>) => (
    <input {...props} />
  ),
}));

describe("SearchBar", () => {
  // ─────────────────────────────
  // form 기본 속성
  // ─────────────────────────────

  it("form 의 method 속성은 'get' 이다", () => {
    const { container } = render(
      <SearchBar initialQ="" action="/" />
    );
    const form = container.querySelector("form");
    expect(form?.getAttribute("method")).toBe("get");
  });

  it("form 의 action 속성은 props 그대로 반영된다", () => {
    const { container } = render(
      <SearchBar initialQ="" action="/admin/solutions" />
    );
    const form = container.querySelector("form");
    expect(form?.getAttribute("action")).toBe("/admin/solutions");
  });

  // ─────────────────────────────
  // 검색 input value (controlled)
  // ─────────────────────────────

  it("input 의 value 는 initialQ 값이다", () => {
    render(<SearchBar initialQ="react" action="/" />);

    const input = screen.getByRole("searchbox", { name: "솔루션 검색" });
    expect((input as HTMLInputElement).value).toBe("react");
  });

  it("initialQ 가 빈 문자열이면 input value 도 빈 문자열이다", () => {
    render(<SearchBar initialQ="" action="/" />);

    const input = screen.getByRole("searchbox", { name: "솔루션 검색" });
    expect((input as HTMLInputElement).value).toBe("");
  });

  // ─────────────────────────────
  // hidden 필드 검증
  // ─────────────────────────────

  it("page hidden input 의 value 는 '1' 이다", () => {
    const { container } = render(
      <SearchBar initialQ="" action="/" />
    );
    const pageInput = container.querySelector("input[name='page'][type='hidden']");
    expect(pageInput).toBeInTheDocument();
    expect((pageInput as HTMLInputElement)?.value).toBe("1");
  });

  it("initialTags 제공 시 tags hidden input 이 존재하고 값이 일치한다", () => {
    const { container } = render(
      <SearchBar initialQ="" action="/" initialTags="react,3d" />
    );
    const tagsInput = container.querySelector("input[name='tags'][type='hidden']");
    expect(tagsInput).toBeInTheDocument();
    expect((tagsInput as HTMLInputElement)?.value).toBe("react,3d");
  });

  it("initialTags 미제공(빈 문자열) 시 tags hidden input 이 렌더되지 않는다", () => {
    const { container } = render(
      <SearchBar initialQ="" action="/" initialTags="" />
    );
    // initialTags 가 빈 문자열이면 조건부 렌더에서 제외됨
    const tagsInput = container.querySelector("input[name='tags'][type='hidden']");
    expect(tagsInput).toBeNull();
  });

  // ─────────────────────────────
  // sort hidden field 보존
  // ─────────────────────────────

  it("sort='name' 제공 시 sort hidden input 이 존재하고 값이 'name' 이다", () => {
    const { container } = render(
      <SearchBar initialQ="" action="/" sort="name" />
    );
    const sortInput = container.querySelector("input[name='sort'][type='hidden']");
    expect(sortInput).toBeInTheDocument();
    expect((sortInput as HTMLInputElement)?.value).toBe("name");
  });

  it("sort 미제공 시 sort hidden input 이 렌더되지 않는다", () => {
    const { container } = render(
      <SearchBar initialQ="" action="/" />
    );
    const sortInput = container.querySelector("input[name='sort'][type='hidden']");
    // sort prop 이 없으면 hidden field 를 렌더하지 않음
    expect(sortInput).toBeNull();
  });

  // ─────────────────────────────
  // category hidden field 보존
  // ─────────────────────────────

  it("category='developer-tools' 제공 시 category hidden input 이 존재하고 값이 일치한다", () => {
    const { container } = render(
      <SearchBar initialQ="" action="/" category="developer-tools" />
    );
    const catInput = container.querySelector("input[name='category'][type='hidden']");
    expect(catInput).toBeInTheDocument();
    expect((catInput as HTMLInputElement)?.value).toBe("developer-tools");
  });

  it("category 미제공 시 category hidden input 이 렌더되지 않는다", () => {
    const { container } = render(
      <SearchBar initialQ="" action="/" />
    );
    const catInput = container.querySelector("input[name='category'][type='hidden']");
    expect(catInput).toBeNull();
  });

  // ─────────────────────────────────────────
  // debounce 동작 테스트
  // ─────────────────────────────────────────

  describe("debounce 자동 navigate", () => {
    beforeEach(() => {
      vi.useFakeTimers();
      mockPush.mockClear();
      mockReplace.mockClear();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it("입력 후 300ms 경과 전에는 router.replace 가 호출되지 않는다", () => {
      render(<SearchBar initialQ="" action="/" />);
      const input = screen.getByRole("searchbox", { name: "솔루션 검색" });

      fireEvent.change(input, { target: { value: "3D" } });
      // 200ms만 경과 — 아직 호출 없음
      act(() => {
        vi.advanceTimersByTime(200);
      });

      expect(mockReplace).not.toHaveBeenCalled();
    });

    it("입력 후 300ms 경과 시 router.replace 가 호출된다", () => {
      render(<SearchBar initialQ="" action="/" />);
      const input = screen.getByRole("searchbox", { name: "솔루션 검색" });

      fireEvent.change(input, { target: { value: "3D" } });
      act(() => {
        vi.advanceTimersByTime(300);
      });

      expect(mockReplace).toHaveBeenCalledTimes(1);
      expect(mockReplace).toHaveBeenCalledWith("/?q=3D&page=1");
    });

    it("300ms 전에 추가 입력 시 타이머가 리셋된다 (마지막 입력 기준 300ms)", () => {
      render(<SearchBar initialQ="" action="/" />);
      const input = screen.getByRole("searchbox", { name: "솔루션 검색" });

      fireEvent.change(input, { target: { value: "3" } });
      act(() => {
        vi.advanceTimersByTime(200);
      });
      // 200ms 시점에 추가 입력 → 타이머 리셋
      fireEvent.change(input, { target: { value: "3D" } });
      act(() => {
        vi.advanceTimersByTime(200);
      });
      // 총 400ms이지만 마지막 입력 후 200ms → 아직 미호출
      expect(mockReplace).not.toHaveBeenCalled();

      act(() => {
        vi.advanceTimersByTime(100);
      });
      // 마지막 입력 후 300ms 완료
      expect(mockReplace).toHaveBeenCalledTimes(1);
      expect(mockReplace).toHaveBeenCalledWith("/?q=3D&page=1");
    });

    it("sort/tags/category 보존 — debounce navigate 시 기존 파라미터 유지", () => {
      render(
        <SearchBar
          initialQ=""
          action="/"
          initialTags="react,3d"
          sort="name"
          category="tools"
        />
      );
      const input = screen.getByRole("searchbox", { name: "솔루션 검색" });

      fireEvent.change(input, { target: { value: "next" } });
      act(() => {
        vi.advanceTimersByTime(300);
      });

      expect(mockReplace).toHaveBeenCalledTimes(1);
      // URL 파라미터에 tags, sort, category, page 포함 여부 검증
      const calledUrl = mockReplace.mock.calls[0][0] as string;
      const qs = new URLSearchParams(calledUrl.split("?")[1]);
      expect(qs.get("q")).toBe("next");
      expect(qs.get("tags")).toBe("react,3d");
      expect(qs.get("sort")).toBe("name");
      expect(qs.get("category")).toBe("tools");
      expect(qs.get("page")).toBe("1");
    });

    it("검색어가 initialQ 와 동일하면 debounce navigate 하지 않는다", () => {
      render(<SearchBar initialQ="react" action="/" />);
      const input = screen.getByRole("searchbox", { name: "솔루션 검색" });

      // initialQ와 같은 값으로 변경 (사실상 변화 없음)
      fireEvent.change(input, { target: { value: "react" } });
      act(() => {
        vi.advanceTimersByTime(300);
      });

      expect(mockReplace).not.toHaveBeenCalled();
    });

    it("검색어를 빈 문자열로 지우면 q 파라미터 없이 navigate 한다", () => {
      render(<SearchBar initialQ="react" action="/" />);
      const input = screen.getByRole("searchbox", { name: "솔루션 검색" });

      // 검색어 지우기 (initialQ="react"와 다른 값)
      fireEvent.change(input, { target: { value: "" } });
      act(() => {
        vi.advanceTimersByTime(300);
      });

      expect(mockReplace).toHaveBeenCalledTimes(1);
      const calledUrl = mockReplace.mock.calls[0][0] as string;
      const qs = new URLSearchParams(calledUrl.split("?")[1] ?? "");
      // 빈 검색어는 q 파라미터 미포함
      expect(qs.has("q")).toBe(false);
      expect(qs.get("page")).toBe("1");
    });
  });

  // ─────────────────────────────────────────
  // 폼 submit (엔터/버튼) 즉시 navigate
  // ─────────────────────────────────────────

  describe("폼 submit 즉시 navigate", () => {
    beforeEach(() => {
      vi.useFakeTimers();
      mockPush.mockClear();
      mockReplace.mockClear();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it("폼 submit 시 router.push 가 즉시 호출된다", () => {
      render(<SearchBar initialQ="" action="/" />);
      const input = screen.getByRole("searchbox", { name: "솔루션 검색" });
      const form = input.closest("form")!;

      fireEvent.change(input, { target: { value: "react" } });
      // 300ms 전에 submit
      fireEvent.submit(form);

      // replace 는 호출되지 않고 push 만 호출
      expect(mockPush).toHaveBeenCalledTimes(1);
      expect(mockPush).toHaveBeenCalledWith("/?q=react&page=1");
      expect(mockReplace).not.toHaveBeenCalled();
    });

    it("폼 submit 후 타이머가 취소되어 추가 replace 가 발생하지 않는다", () => {
      render(<SearchBar initialQ="" action="/" />);
      const input = screen.getByRole("searchbox", { name: "솔루션 검색" });
      const form = input.closest("form")!;

      fireEvent.change(input, { target: { value: "react" } });
      fireEvent.submit(form);

      // submit 후 300ms 경과해도 replace 없음
      act(() => {
        vi.advanceTimersByTime(300);
      });

      expect(mockReplace).not.toHaveBeenCalled();
      expect(mockPush).toHaveBeenCalledTimes(1);
    });

    it("submit 시 sort/tags/category 보존 및 page=1 리셋", () => {
      render(
        <SearchBar
          initialQ=""
          action="/admin/solutions"
          initialTags="ts"
          sort="name"
          category="tools"
        />
      );
      const input = screen.getByRole("searchbox", { name: "솔루션 검색" });
      const form = input.closest("form")!;

      fireEvent.change(input, { target: { value: "vitest" } });
      fireEvent.submit(form);

      expect(mockPush).toHaveBeenCalledTimes(1);
      const calledUrl = mockPush.mock.calls[0][0] as string;
      const qs = new URLSearchParams(calledUrl.split("?")[1]);
      expect(qs.get("q")).toBe("vitest");
      expect(qs.get("tags")).toBe("ts");
      expect(qs.get("sort")).toBe("name");
      expect(qs.get("category")).toBe("tools");
      expect(qs.get("page")).toBe("1");
    });
  });

  // ─────────────────────────────────────────
  // debounceMs=0 비활성화
  // ─────────────────────────────────────────

  describe("debounceMs=0 — debounce 비활성", () => {
    beforeEach(() => {
      vi.useFakeTimers();
      mockPush.mockClear();
      mockReplace.mockClear();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it("debounceMs=0 시 입력 후 타이머 경과해도 replace 가 호출되지 않는다", () => {
      render(<SearchBar initialQ="" action="/" debounceMs={0} />);
      const input = screen.getByRole("searchbox", { name: "솔루션 검색" });

      fireEvent.change(input, { target: { value: "test" } });
      act(() => {
        vi.advanceTimersByTime(1000);
      });

      expect(mockReplace).not.toHaveBeenCalled();
    });

    it("debounceMs=0 이어도 submit 시 router.push 는 정상 동작한다", () => {
      render(<SearchBar initialQ="" action="/" debounceMs={0} />);
      const input = screen.getByRole("searchbox", { name: "솔루션 검색" });
      const form = input.closest("form")!;

      fireEvent.change(input, { target: { value: "test" } });
      fireEvent.submit(form);

      expect(mockPush).toHaveBeenCalledTimes(1);
      expect(mockPush).toHaveBeenCalledWith("/?q=test&page=1");
    });
  });

  // ─────────────────────────────────────────
  // initialQ 외부 변경 동기화 (뒤로가기)
  // ─────────────────────────────────────────

  describe("initialQ 외부 변경 동기화", () => {
    it("initialQ prop 이 바뀌면 input value 도 동기화된다", () => {
      const { rerender } = render(<SearchBar initialQ="react" action="/" />);
      const input = screen.getByRole("searchbox", { name: "솔루션 검색" });
      expect((input as HTMLInputElement).value).toBe("react");

      rerender(<SearchBar initialQ="next" action="/" />);
      expect((input as HTMLInputElement).value).toBe("next");
    });
  });
});
