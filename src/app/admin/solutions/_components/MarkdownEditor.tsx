"use client";
// src/app/admin/solutions/_components/MarkdownEditor.tsx
// Markdown 편집기 — 편집 / 분할 / 미리보기 3-state 탭 + 본문 이미지 삽입 도우미
import { useEffect, useRef, useState } from "react";
import { Textarea } from "@/components/ui/textarea";
// 어드민 라이브 미리보기는 동기 렌더가 필요 — MarkdownRenderer(async, shiki)는 SSR 전용이라
// 클라이언트 컴포넌트에서 호출 시 throw. lite 버전은 sanitize 정책 동일, shiki만 미적용.
import { MarkdownLivePreview } from "@/components/MarkdownLivePreview";
import { withBase } from "@/lib/basePath";

// 클라이언트 측 파일 크기 상한 (2 MiB) — 서버도 검증하지만 UX 선검증
const MAX_BYTES = 2 * 1024 * 1024;
// 허용 MIME 타입
const ALLOWED_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

// localStorage 키
const STORAGE_KEY = "sol-hub-mdeditor-mode";

// 편집기 모드 타입 — edit(편집 전용) / split(좌우 분할) / preview(미리보기 전용)
type Mode = "edit" | "split" | "preview";

interface Props {
  value: string;
  onChange: (next: string) => void;
  // 폼 검증 에러 표시용
  errorMessages?: string[];
  id?: string;
  /** 편집/미리보기 영역 최소 높이 (Tailwind 임의값 또는 px 값). 기본 "300px". */
  minHeight?: string;
}

export function MarkdownEditor({ value, onChange, id, minHeight = "300px" }: Props) {
  // 3-state 모드 상태 — localStorage에서 마지막 모드 복원, 기본값 edit
  const [mode, setMode] = useState<Mode>(() => {
    if (typeof window === "undefined") return "edit";
    const saved = localStorage.getItem(STORAGE_KEY) as Mode | null;
    return saved && ["edit", "split", "preview"].includes(saved) ? saved : "edit";
  });

  // 이미지 업로드 상태
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // textarea DOM 참조 — 커서 위치 삽입에 사용
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  // 파일 input DOM 참조
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 모드 변경 시 localStorage에 저장
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      // localStorage 접근 실패 시 무시
    }
  }, [mode]);

  // 이미지 삽입 핸들러 — 파일 선택 → 업로드 → 커서 위치에 Markdown 토큰 삽입
  async function handleImageInsert(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    // 클라이언트 사전 검증 — 파일 크기 초과 시 즉시 차단
    if (file.size > MAX_BYTES) {
      setUploadError("파일 크기는 2MB 이하여야 합니다.");
      e.target.value = "";
      return;
    }

    // 클라이언트 사전 검증 — 허용 MIME 타입만 통과
    if (!ALLOWED_TYPES.has(file.type)) {
      setUploadError("PNG, JPEG, WebP 파일만 업로드할 수 있습니다.");
      e.target.value = "";
      return;
    }

    setUploadError(null);
    setUploading(true);

    try {
      const fd = new FormData();
      fd.append("file", file);

      const res = await fetch(withBase("/api/uploads"), { method: "POST", body: fd });

      if (res.ok) {
        const { data } = await res.json();
        const url: string = data.url;
        const token = `![](${url})`;

        // 커서 위치에 Markdown 이미지 토큰 삽입
        const ta = textareaRef.current;
        const start = ta?.selectionStart ?? value.length;
        const end = ta?.selectionEnd ?? value.length;
        const next = value.slice(0, start) + token + value.slice(end);
        onChange(next);

        // 커서를 삽입된 토큰 끝으로 이동
        requestAnimationFrame(() => {
          ta?.focus();
          ta?.setSelectionRange(start + token.length, start + token.length);
        });
      } else {
        const json = await res.json().catch(() => ({}));
        setUploadError(json.error?.message ?? "이미지 업로드에 실패했습니다.");
      }
    } catch {
      setUploadError("업로드 중 오류가 발생했습니다.");
    } finally {
      setUploading(false);
      // 같은 파일 재선택 가능하도록 input 초기화
      e.target.value = "";
    }
  }

  // 탭 버튼 공통 클래스 계산 — 활성/비활성 스타일 분기
  function tabClass(target: Mode) {
    return `px-3 py-1.5 text-sm font-medium rounded-t-md transition-colors ${
      mode === target
        ? "bg-white dark:bg-slate-900 border border-b-white dark:border-b-slate-900 border-slate-200 dark:border-slate-700 -mb-px text-slate-900 dark:text-slate-50"
        : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300"
    }`;
  }

  // 편집 영역 표시 여부 — edit 또는 split 모드
  const showEdit = mode === "edit" || mode === "split";
  // 미리보기 영역 표시 여부 — preview 또는 split 모드
  const showPreview = mode === "preview" || mode === "split";

  return (
    <div className="flex flex-col gap-2">
      {/* 탭 — 편집 / 분할 / 미리보기 3-state 전환 */}
      <div className="flex gap-1 border-b border-slate-200 dark:border-slate-700">
        <button
          type="button"
          onClick={() => setMode("edit")}
          className={tabClass("edit")}
          aria-pressed={mode === "edit"}
        >
          편집
        </button>
        <button
          type="button"
          onClick={() => setMode("split")}
          className={tabClass("split")}
          aria-pressed={mode === "split"}
        >
          분할
        </button>
        <button
          type="button"
          onClick={() => setMode("preview")}
          className={tabClass("preview")}
          aria-pressed={mode === "preview"}
        >
          미리보기
        </button>
      </div>

      {/* 툴바 — 이미지 삽입 도우미 (편집 영역이 보일 때만 표시) */}
      {showEdit && (
        <div className="flex items-center gap-3">
          {/* 숨겨진 파일 input — 버튼 클릭으로 트리거 */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            onChange={handleImageInsert}
            disabled={uploading}
            aria-label="본문 이미지 파일 선택"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {/* 이미지 아이콘 (SVG inline) */}
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
              <circle cx="8.5" cy="8.5" r="1.5" />
              <polyline points="21 15 16 10 5 21" />
            </svg>
            {uploading ? "업로드 중..." : "이미지 삽입"}
          </button>

          {/* 업로드 에러 표시 */}
          {uploadError && (
            <p className="text-xs text-red-700" role="alert">
              {uploadError}
            </p>
          )}
        </div>
      )}

      {/* 편집/분할/미리보기 레이아웃 컨테이너 */}
      {/* split 모드: md 이상에서 좌우 50/50 그리드, md 미만에서 자연 stacked */}
      <div
        className={
          mode === "split"
            ? "grid gap-4 md:grid-cols-2"
            : "flex flex-col"
        }
      >
        {/* 편집 영역 — edit 또는 split 모드에서 표시 */}
        {showEdit && (
          <Textarea
            ref={textareaRef}
            id={id}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            maxLength={50000}
            placeholder="Markdown 형식으로 작성할 수 있습니다."
            // height·minHeight 둘 다 명시 → content가 길어도 초기 표시 높이를 고정.
            // 빈 값(등록 화면)과 본문 있는 상태(편집 화면)의 초기 높이가 동일.
            style={{ height: minHeight, minHeight }}
            className="font-mono resize-y max-h-[80vh] overflow-auto"
          />
        )}

        {/* 미리보기 영역 — preview 또는 split 모드에서 표시 */}
        {showPreview && (
          // 미리보기 패널 — 다크 변형
          <div
            data-testid="markdown-preview-panel"
            // height·minHeight 둘 다 고정 → 편집 textarea와 동일 초기 높이.
            // 본문이 길면 overflow-auto로 스크롤.
            style={{ height: minHeight, minHeight }}
            className="p-4 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 max-h-[80vh] overflow-auto"
          >
            {value.trim() ? (
              <MarkdownLivePreview source={value} />
            ) : (
              // 내용 없을 때 안내 문구
              <p className="text-sm text-slate-400 dark:text-slate-500">
                미리보기할 내용이 없습니다. 편집 탭에서 Markdown을 입력하세요.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
