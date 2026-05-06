// src/app/admin/solutions/_components/MarkdownEditor.test.tsx
// F2 Slice 회귀 테스트 — MarkdownEditor 단위 테스트
// @testing-library/user-event 미설치 → fireEvent 사용
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { MarkdownEditor } from "./MarkdownEditor";

// React import — vi.mock 호이스팅보다 먼저 평가되도록 최상단에 위치
import React from "react";

// ─── 의존성 목 ─────────────────────────────────────────────────────────────────

// shadcn Textarea → ref 전달 가능한 일반 textarea 로 대체
// vi.mock 팩토리 안에서는 호이스팅 제한으로 외부 변수를 참조할 수 없으므로
// React 를 직접 require 로 가져와 forwardRef 호출
vi.mock("@/components/ui/textarea", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { forwardRef } = require("react") as typeof import("react");
  return {
    Textarea: forwardRef(
      (
        props: React.TextareaHTMLAttributes<HTMLTextAreaElement>,
        ref: React.Ref<HTMLTextAreaElement>
      ) => <textarea {...props} ref={ref} />
    ),
  };
});

// MarkdownLivePreview → source 를 data-testid 로 노출하는 스텁
// 실제 sanitize/렌더 검증은 MarkdownRenderer.test.tsx 에서 수행
vi.mock("@/components/MarkdownLivePreview", () => ({
  MarkdownLivePreview: ({ source }: { source: string }) => (
    <div data-testid="markdown-preview">{source}</div>
  ),
}));

// ─── 헬퍼 ────────────────────────────────────────────────────────────────────

/** MarkdownEditor 를 기본 props 로 렌더하고 주요 핸들러를 반환 */
function renderEditor(
  value = "",
  onChange = vi.fn(),
  errorMessages?: string[]
) {
  const result = render(
    <MarkdownEditor value={value} onChange={onChange} errorMessages={errorMessages} />
  );
  return { ...result, onChange };
}

/** 파일 input 을 찾아 fireEvent.change 로 파일 선택 시뮬레이션 */
function triggerFileInput(file: File) {
  // aria-label 로 파일 input 탐색
  const fileInput = document.querySelector(
    "input[type='file']"
  ) as HTMLInputElement;
  // Object.defineProperty 로 files 를 읽기 전용 우회
  Object.defineProperty(fileInput, "files", {
    value: [file],
    configurable: true,
  });
  fireEvent.change(fileInput);
  return fileInput;
}

// ─── 케이스 1~3: 탭 토글 ─────────────────────────────────────────────────────

describe("MarkdownEditor — 탭 토글", () => {
  // localStorage 초기화 — 각 테스트가 독립적으로 실행되도록
  beforeEach(() => {
    localStorage.clear();
  });

  it("케이스 1: 초기 렌더 — 편집 탭 활성, textarea 보임, 미리보기 영역 없음", () => {
    // 초기 상태는 편집 모드여야 하고 value 가 textarea 에 반영돼야 한다
    renderEditor("hello world");

    // textarea 가 존재해야 한다
    const ta = screen.getByRole("textbox");
    expect(ta).toBeInTheDocument();
    expect((ta as HTMLTextAreaElement).value).toBe("hello world");

    // 미리보기 영역은 아직 보이지 않아야 한다
    expect(screen.queryByTestId("markdown-preview")).toBeNull();
  });

  it("케이스 2: 미리보기 탭 클릭 → textarea 사라지고 미리보기 영역 표시", () => {
    // **bold** 가 포함된 value 로 미리보기 탭을 클릭하면
    // MarkdownRenderer 가 렌더돼야 하고 textarea 는 사라져야 한다
    renderEditor("**bold**");

    fireEvent.click(screen.getByRole("button", { name: "미리보기" }));

    // 미리보기 영역이 나타나야 한다
    expect(screen.getByTestId("markdown-preview")).toBeInTheDocument();

    // textarea 는 사라져야 한다
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("케이스 3: 미리보기 → 편집 탭 다시 클릭 → textarea 복원", () => {
    // 편집 → 미리보기 → 다시 편집으로 돌아오면 textarea 가 복원돼야 한다
    renderEditor("some text");

    fireEvent.click(screen.getByRole("button", { name: "미리보기" }));
    fireEvent.click(screen.getByRole("button", { name: "편집" }));

    expect(screen.getByRole("textbox")).toBeInTheDocument();
    expect(screen.queryByTestId("markdown-preview")).toBeNull();
  });
});

// ─── 케이스 4: onChange 호출 ──────────────────────────────────────────────────

describe("MarkdownEditor — textarea 입력", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("케이스 4: textarea 에 입력하면 onChange 가 새 값으로 호출된다", () => {
    // fireEvent.change 로 textarea 값을 변경하면 onChange 가 호출돼야 한다
    const onChange = vi.fn();
    render(<MarkdownEditor value="" onChange={onChange} />);

    const ta = screen.getByRole("textbox");
    fireEvent.change(ta, { target: { value: "new content" } });

    expect(onChange).toHaveBeenCalledWith("new content");
  });
});

// ─── 케이스 5~10: 이미지 삽입 ────────────────────────────────────────────────

describe("MarkdownEditor — 이미지 삽입", () => {
  // fetch 를 전역 stub 으로 교체 — 각 케이스에서 mockResolvedValue 로 재정의
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
    localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("케이스 5: 정상 PNG 업로드 — onChange 가 Markdown 이미지 토큰 포함 새 값으로 호출된다", async () => {
    // POST /api/uploads 성공 시 onChange 가 `![](/uploads/abc.png)` 포함 값으로 호출돼야 한다
    vi.mocked(fetch).mockResolvedValue(
      new Response(
        JSON.stringify({ data: { url: "/uploads/abc.png" } }),
        { status: 201, headers: { "Content-Type": "application/json" } }
      )
    );

    const onChange = vi.fn();
    render(<MarkdownEditor value="" onChange={onChange} />);

    const file = new File(["fake-image"], "photo.png", { type: "image/png" });
    await act(async () => {
      triggerFileInput(file);
    });

    await waitFor(() => {
      expect(onChange).toHaveBeenCalledWith("![](/uploads/abc.png)");
    });
  });

  it("케이스 6: 커서 위치 보존 — value='hello world', selectionStart=5 일 때 토큰이 그 위치에 삽입된다", async () => {
    // textarea selectionStart=5 (end 도 5) 에서 업로드 후
    // onChange('hello![](/uploads/x.png) world') 와 같은 값이 호출돼야 한다
    vi.mocked(fetch).mockResolvedValue(
      new Response(
        JSON.stringify({ data: { url: "/uploads/x.png" } }),
        { status: 201, headers: { "Content-Type": "application/json" } }
      )
    );

    const onChange = vi.fn();
    render(<MarkdownEditor value="hello world" onChange={onChange} />);

    // textarea 의 selectionStart/End 를 5로 설정
    const ta = screen.getByRole("textbox") as HTMLTextAreaElement;
    ta.selectionStart = 5;
    ta.selectionEnd = 5;

    const file = new File(["fake-image"], "img.png", { type: "image/png" });
    await act(async () => {
      triggerFileInput(file);
    });

    await waitFor(() => {
      // onChange 가 커서 위치(5) 기준으로 삽입된 새 값으로 호출돼야 한다
      expect(onChange).toHaveBeenCalledWith(
        "hello![](/uploads/x.png) world"
      );
    });
  });

  it("케이스 7: 2MB 초과 파일 — fetch 호출 없이 uploadError 에 '2MB' 포함 메시지 표시", async () => {
    // 2MB + 1 바이트 파일은 클라이언트 사전 검증에서 차단돼야 한다
    const onChange = vi.fn();
    render(<MarkdownEditor value="" onChange={onChange} />);

    // 2MB + 1 바이트 파일 생성 (실제 바이너리 대신 size 속성 조작)
    const bigFile = new File(
      [new Uint8Array(2 * 1024 * 1024 + 1)],
      "big.png",
      { type: "image/png" }
    );

    await act(async () => {
      triggerFileInput(bigFile);
    });

    // fetch 는 호출되지 않아야 한다
    expect(fetch).not.toHaveBeenCalled();
    // 에러 메시지에 '2MB' 가 포함돼야 한다
    expect(screen.getByRole("alert")).toHaveTextContent("2MB");
    // onChange 는 호출되지 않아야 한다
    expect(onChange).not.toHaveBeenCalled();
  });

  it("케이스 8: 잘못된 MIME 타입 — fetch 호출 없이 uploadError 표시", async () => {
    // text/plain 파일은 MIME 검증에서 차단돼야 한다
    const onChange = vi.fn();
    render(<MarkdownEditor value="" onChange={onChange} />);

    const badFile = new File(["text"], "bad.txt", { type: "text/plain" });

    await act(async () => {
      triggerFileInput(badFile);
    });

    // fetch 는 호출되지 않아야 한다
    expect(fetch).not.toHaveBeenCalled();
    // 에러 메시지가 표시돼야 한다
    expect(screen.getByRole("alert")).toBeInTheDocument();
    // onChange 는 호출되지 않아야 한다
    expect(onChange).not.toHaveBeenCalled();
  });

  it("케이스 9: 서버 400 응답 — onChange 호출 없이 서버 에러 메시지 표시", async () => {
    // 서버가 400 + 에러 메시지를 반환하면 uploadError 에 그 메시지가 표시돼야 한다
    vi.mocked(fetch).mockResolvedValue(
      new Response(
        JSON.stringify({
          error: { code: "invalid_image", message: "허용되지 않는 이미지 형식입니다." },
        }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      )
    );

    const onChange = vi.fn();
    render(<MarkdownEditor value="" onChange={onChange} />);

    const file = new File(["fake"], "img.png", { type: "image/png" });
    await act(async () => {
      triggerFileInput(file);
    });

    await waitFor(() => {
      // onChange 는 호출되지 않아야 한다
      expect(onChange).not.toHaveBeenCalled();
      // 서버 메시지가 표시돼야 한다
      expect(screen.getByRole("alert")).toHaveTextContent(
        "허용되지 않는 이미지 형식입니다."
      );
    });
  });

  it("케이스 10: 네트워크 throw — 폴백 에러 메시지 표시, onChange 호출 없음", async () => {
    // fetch 가 throw 하면 폴백 에러 메시지가 표시돼야 한다
    vi.mocked(fetch).mockRejectedValue(new Error("Network error"));

    const onChange = vi.fn();
    render(<MarkdownEditor value="" onChange={onChange} />);

    const file = new File(["fake"], "img.png", { type: "image/png" });
    await act(async () => {
      triggerFileInput(file);
    });

    await waitFor(() => {
      // onChange 는 호출되지 않아야 한다
      expect(onChange).not.toHaveBeenCalled();
      // 에러 메시지가 표시돼야 한다 (폴백 메시지)
      const alert = screen.getByRole("alert");
      expect(alert).toBeInTheDocument();
      // 업로드 실패 관련 메시지여야 한다
      expect(alert.textContent).toBeTruthy();
    });
  });
});

// ─── 케이스 11: errorMessages prop ───────────────────────────────────────────

describe("MarkdownEditor — errorMessages prop", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("케이스 11: errorMessages prop 은 MarkdownEditor 가 직접 렌더하지 않고 부모(SolutionForm)가 표시하므로 SKIP — prop 이 받아들여지기만 하면 된다", () => {
    // MarkdownEditor 는 errorMessages 를 직접 렌더하지 않음
    // (SolutionForm 이 fieldErrors.description?.[0] 을 별도 <p> 로 표시)
    // prop 이 컴포넌트에 전달돼도 에러 없이 렌더되는지만 검증
    expect(() =>
      render(
        <MarkdownEditor
          value="content"
          onChange={vi.fn()}
          errorMessages={["설명은 5만자를 초과할 수 없습니다."]}
        />
      )
    ).not.toThrow();
  });
});

// ─── 케이스 12~15: 3-state 모드 (split) ────────────────────────────────────

describe("MarkdownEditor — 3-state split 모드", () => {
  // 각 테스트 전 localStorage 초기화
  beforeEach(() => {
    localStorage.clear();
  });

  it("케이스 12: 분할 탭 클릭 → textarea 와 미리보기 컨테이너 둘 다 표시된다", () => {
    // 분할 모드는 편집 영역과 미리보기 영역을 동시에 렌더해야 한다
    renderEditor("## 제목");

    fireEvent.click(screen.getByRole("button", { name: "분할" }));

    // textarea (편집 영역) 가 보여야 한다
    expect(screen.getByRole("textbox")).toBeInTheDocument();

    // 미리보기 영역(MarkdownRenderer 스텁)도 보여야 한다
    expect(screen.getByTestId("markdown-preview")).toBeInTheDocument();

    // 미리보기 패널 래퍼도 존재해야 한다
    expect(screen.getByTestId("markdown-preview-panel")).toBeInTheDocument();
  });

  it("케이스 13: localStorage 에 마지막 모드가 저장된다", () => {
    // split 탭 클릭 후 localStorage 에 'split' 이 저장돼야 한다
    renderEditor();

    fireEvent.click(screen.getByRole("button", { name: "분할" }));
    expect(localStorage.getItem("sol-hub-mdeditor-mode")).toBe("split");

    fireEvent.click(screen.getByRole("button", { name: "미리보기" }));
    expect(localStorage.getItem("sol-hub-mdeditor-mode")).toBe("preview");

    fireEvent.click(screen.getByRole("button", { name: "편집" }));
    expect(localStorage.getItem("sol-hub-mdeditor-mode")).toBe("edit");
  });

  it("케이스 14: 마운트 시 localStorage 에서 모드를 복원한다", () => {
    // localStorage 에 'split' 이 저장된 상태에서 마운트하면
    // 분할 모드로 시작해야 한다
    localStorage.setItem("sol-hub-mdeditor-mode", "split");

    renderEditor("복원 테스트");

    // 편집 영역과 미리보기 영역 모두 렌더돼야 한다
    expect(screen.getByRole("textbox")).toBeInTheDocument();
    expect(screen.getByTestId("markdown-preview")).toBeInTheDocument();
  });

  it("케이스 15: localStorage 에 잘못된 값('foo')이 있으면 edit 모드로 폴백한다", () => {
    // 유효하지 않은 모드 값이 저장된 경우 기본값 edit 으로 시작해야 한다
    localStorage.setItem("sol-hub-mdeditor-mode", "foo");

    renderEditor("폴백 테스트");

    // textarea 가 보여야 한다 (edit 모드)
    expect(screen.getByRole("textbox")).toBeInTheDocument();

    // 미리보기 영역은 없어야 한다
    expect(screen.queryByTestId("markdown-preview")).toBeNull();
  });
});
