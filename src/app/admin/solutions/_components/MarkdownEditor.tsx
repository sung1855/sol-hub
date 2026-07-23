"use client";
// src/app/admin/solutions/_components/MarkdownEditor.tsx
// Markdown 편집기 — 편집 / 분할 / 미리보기 3-state 탭
//  + 서식 툴바 + 키보드 단축키 + 드래그/붙여넣기 이미지·영상 업로드 + YouTube 임베드
//  + 분할 모드 스크롤 동기화 + 전체화면 토글
import { useCallback, useEffect, useRef, useState } from "react";
import { Sparkles } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
// 어드민 라이브 미리보기는 동기 렌더가 필요 — MarkdownRenderer(async, shiki)는 SSR 전용이라
// 클라이언트 컴포넌트에서 호출 시 throw. lite 버전은 sanitize 정책 동일, shiki만 미적용.
import { MarkdownLivePreview } from "@/components/MarkdownLivePreview";
import { withBase } from "@/lib/basePath";
import { buildSampleDescription, type SampleContext } from "@/lib/sampleDescription";
import {
  wrapSelection,
  prefixLines,
  insertBlock,
  insertLink,
  insertTable,
  insertImage,
  type EditResult,
} from "./markdownActions";
import {
  isAcceptedMediaFile,
  maxBytesForFile,
  VIDEO_MIME,
  getYouTubeId,
  youTubeWatchUrl,
} from "@/lib/markdownMedia";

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
  /** 제공 시 툴바에 "샘플 생성" 버튼 노출 — 제목·요약·태그로 마크다운 골격 생성 */
  sampleContext?: SampleContext;
}

export function MarkdownEditor({
  value,
  onChange,
  id,
  minHeight = "300px",
  sampleContext,
}: Props) {
  // 3-state 모드 상태 — 기본값 edit.
  // localStorage 복원은 mount 후 useEffect에서 수행 → SSR("edit")과 클라이언트 첫 렌더가
  // 항상 일치해 hydration mismatch가 발생하지 않음.
  const [mode, setMode] = useState<Mode>("edit");

  // mount 시 localStorage에서 마지막 모드 복원 (hydration 이후라 mismatch 없음).
  // SSR/첫 렌더는 항상 "edit" → mount 후 1회 setState로 복원하는 의도된 패턴.
  // (hydration mismatch 회피가 cascading render 1회보다 우선)
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY) as Mode | null;
      if (saved && ["edit", "split", "preview"].includes(saved)) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- 의도된 localStorage 복원
        setMode(saved);
      }
    } catch {
      // localStorage 접근 실패 시 무시
    }
  }, []);

  // 이미지/영상 업로드 상태
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  // 드래그 오버 시각 피드백
  const [dragOver, setDragOver] = useState(false);
  // 전체화면 토글
  const [fullscreen, setFullscreen] = useState(false);
  // YouTube URL 입력 팝오버 상태
  const [youtubeOpen, setYoutubeOpen] = useState(false);
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [youtubeError, setYoutubeError] = useState<string | null>(null);

  // textarea DOM 참조 — 커서 위치 삽입에 사용
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  // 이미지 파일 input DOM 참조
  const fileInputRef = useRef<HTMLInputElement>(null);
  // 영상 파일 input DOM 참조
  const videoInputRef = useRef<HTMLInputElement>(null);
  // 미리보기 패널 DOM 참조 — 스크롤 동기화에 사용
  const previewRef = useRef<HTMLDivElement>(null);

  // 모드 변경 시 localStorage에 저장.
  // 첫 렌더(복원 전 기본값 "edit")는 건너뛰어 저장된 모드를 덮어쓰지 않도록 함.
  const isFirstModeRender = useRef(true);
  useEffect(() => {
    if (isFirstModeRender.current) {
      isFirstModeRender.current = false;
      return;
    }
    try {
      localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      // localStorage 접근 실패 시 무시
    }
  }, [mode]);

  // 전체화면일 때 Esc 로 해제
  useEffect(() => {
    if (!fullscreen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setFullscreen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fullscreen]);

  // 샘플 생성 — 대체 확인 다이얼로그 상태
  const [confirmSampleOpen, setConfirmSampleOpen] = useState(false);

  // EditResult 를 적용 — value 갱신 후 textarea selection 복원
  const applyEdit = useCallback(
    (result: EditResult) => {
      onChange(result.value);
      const ta = textareaRef.current;
      requestAnimationFrame(() => {
        ta?.focus();
        ta?.setSelectionRange(result.selectionStart, result.selectionEnd);
      });
    },
    [onChange]
  );

  // 샘플 본문을 에디터에 적용(전체 대체)
  function applySample() {
    if (!sampleContext) return;
    const sample = buildSampleDescription(sampleContext);
    applyEdit({ value: sample, selectionStart: sample.length, selectionEnd: sample.length });
  }

  // "샘플 생성" 클릭 — 비어있으면 바로 채우고, 내용 있으면 확인 후 대체
  function handleGenerateSample() {
    if (value.trim().length === 0) {
      applySample();
    } else {
      setConfirmSampleOpen(true);
    }
  }

  // 현재 textarea 의 selection 범위 반환 (없으면 문서 끝)
  const getSelection = useCallback(() => {
    const ta = textareaRef.current;
    return {
      start: ta?.selectionStart ?? value.length,
      end: ta?.selectionEnd ?? value.length,
    };
  }, [value.length]);

  // 툴바 액션 실행기 — 헬퍼를 받아 현재 selection 으로 적용
  const runAction = useCallback(
    (fn: (v: string, s: number, e: number) => EditResult) => {
      const { start, end } = getSelection();
      applyEdit(fn(value, start, end));
    },
    [applyEdit, getSelection, value]
  );

  // ─── 미디어 업로드 (이미지/영상 — 파일 input / 드롭 / 붙여넣기 공유) ────────────
  const uploadAndInsert = useCallback(
    async (file: File) => {
      // 클라이언트 사전 검증 — 허용 MIME 타입만 통과 (서버가 magic bytes로 최종 검증)
      if (!isAcceptedMediaFile(file)) {
        setUploadError(
          "이미지(PNG, JPEG, WebP) 또는 영상(MP4, WebM) 파일만 업로드할 수 있습니다."
        );
        return;
      }
      // 클라이언트 사전 검증 — 종류별 크기 상한 (이미지 2MB / 영상 20MB)
      if (file.size > maxBytesForFile(file)) {
        setUploadError(
          VIDEO_MIME.has(file.type)
            ? "영상 파일은 20MB 이하여야 합니다."
            : "이미지 파일은 2MB 이하여야 합니다."
        );
        return;
      }

      setUploadError(null);
      setUploading(true);

      try {
        const fd = new FormData();
        fd.append("file", file);

        const res = await fetch(withBase("/api/uploads"), {
          method: "POST",
          body: fd,
        });

        if (res.ok) {
          const { data } = await res.json();
          const url: string = data.url;
          // 커서 위치에 Markdown 이미지 토큰 삽입
          const { start, end } = getSelection();
          applyEdit(insertImage(value, start, end, url));
        } else {
          const json = await res.json().catch(() => ({}));
          setUploadError(json.error?.message ?? "업로드에 실패했습니다.");
        }
      } catch {
        setUploadError("업로드 중 오류가 발생했습니다.");
      } finally {
        setUploading(false);
      }
    },
    [applyEdit, getSelection, value]
  );

  // 파일 input change 핸들러 (이미지·영상 공용)
  async function handleFileInput(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) await uploadAndInsert(file);
    // 같은 파일 재선택 가능하도록 input 초기화
    e.target.value = "";
  }

  // 미디어 파일 목록을 순차 업로드 (드롭/붙여넣기)
  const uploadMediaFiles = useCallback(
    async (files: File[]) => {
      const media = files.filter(isAcceptedMediaFile);
      for (const file of media) {
        // 토큰 삽입이 value 갱신에 의존하므로 순차 처리
        await uploadAndInsert(file);
      }
    },
    [uploadAndInsert]
  );

  // 드롭 핸들러
  async function handleDrop(e: React.DragEvent<HTMLTextAreaElement>) {
    const files = Array.from(e.dataTransfer.files);
    if (files.some(isAcceptedMediaFile)) {
      e.preventDefault();
      setDragOver(false);
      await uploadMediaFiles(files);
    }
  }

  // 붙여넣기 핸들러 — 클립보드 내 이미지/영상 추출
  async function handlePaste(e: React.ClipboardEvent<HTMLTextAreaElement>) {
    const files = Array.from(e.clipboardData.files);
    const media = files.filter(isAcceptedMediaFile);
    if (media.length > 0) {
      e.preventDefault();
      await uploadMediaFiles(media);
    }
  }

  // ─── YouTube 임베드 삽입 ──────────────────────────────────────────────────────
  function handleYoutubeInsert() {
    const id = getYouTubeId(youtubeUrl.trim());
    if (!id) {
      setYoutubeError("올바른 YouTube 링크가 아닙니다.");
      return;
    }
    // watch URL로 정규화해 ![](url) 토큰 삽입 → 렌더 시 임베드로 변환
    const { start, end } = getSelection();
    applyEdit(insertImage(value, start, end, youTubeWatchUrl(id)));
    setYoutubeUrl("");
    setYoutubeError(null);
    setYoutubeOpen(false);
  }

  // ─── 키보드 단축키 ───────────────────────────────────────────────────────────
  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (!(e.metaKey || e.ctrlKey)) return;
    const key = e.key.toLowerCase();
    if (key === "b") {
      e.preventDefault();
      runAction((v, s, en) => wrapSelection(v, s, en, "**"));
    } else if (key === "i") {
      e.preventDefault();
      runAction((v, s, en) => wrapSelection(v, s, en, "*"));
    } else if (key === "k") {
      e.preventDefault();
      runAction(insertLink);
    }
  }

  // ─── 분할 모드 스크롤 동기화 (편집 → 미리보기 단방향) ─────────────────────────
  function handleScroll(e: React.UIEvent<HTMLTextAreaElement>) {
    if (mode !== "split") return;
    const ta = e.currentTarget;
    const pv = previewRef.current;
    if (!pv) return;
    const denom = ta.scrollHeight - ta.clientHeight;
    if (denom <= 0) return;
    const ratio = ta.scrollTop / denom;
    pv.scrollTop = ratio * (pv.scrollHeight - pv.clientHeight);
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

  // 전체화면 시 편집/미리보기 높이를 뷰포트 기준으로 확장
  const areaHeight = fullscreen ? "calc(100vh - 9rem)" : minHeight;

  return (
    <div
      className={
        fullscreen
          ? "fixed inset-0 z-50 flex flex-col gap-2 overflow-auto bg-white p-4 dark:bg-slate-900"
          : "flex flex-col gap-2"
      }
    >
      {/* 탭 + 전체화면 토글 */}
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700">
        {/* 탭 — 편집 / 분할 / 미리보기 3-state 전환 */}
        <div className="flex gap-1">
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

        {/* 전체화면 토글 */}
        <button
          type="button"
          onClick={() => setFullscreen((v) => !v)}
          aria-pressed={fullscreen}
          aria-label={fullscreen ? "전체화면 종료" : "전체화면"}
          title={fullscreen ? "전체화면 종료 (Esc)" : "전체화면"}
          className="mb-1 inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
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
            {fullscreen ? (
              <>
                <polyline points="4 14 10 14 10 20" />
                <polyline points="20 10 14 10 14 4" />
                <line x1="14" y1="10" x2="21" y2="3" />
                <line x1="3" y1="21" x2="10" y2="14" />
              </>
            ) : (
              <>
                <polyline points="15 3 21 3 21 9" />
                <polyline points="9 21 3 21 3 15" />
                <line x1="21" y1="3" x2="14" y2="10" />
                <line x1="3" y1="21" x2="10" y2="14" />
              </>
            )}
          </svg>
          {fullscreen ? "종료" : "전체화면"}
        </button>
      </div>

      {/* 서식 툴바 (편집 영역이 보일 때만 표시) */}
      {showEdit && (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-1">
            <ToolbarButton
              label="굵게 (Ctrl+B)"
              onClick={() => runAction((v, s, e) => wrapSelection(v, s, e, "**"))}
            >
              <span className="font-bold">B</span>
            </ToolbarButton>
            <ToolbarButton
              label="기울임 (Ctrl+I)"
              onClick={() => runAction((v, s, e) => wrapSelection(v, s, e, "*"))}
            >
              <span className="italic">I</span>
            </ToolbarButton>
            <ToolbarButton
              label="취소선"
              onClick={() => runAction((v, s, e) => wrapSelection(v, s, e, "~~"))}
            >
              <span className="line-through">S</span>
            </ToolbarButton>

            <ToolbarDivider />

            <ToolbarButton
              label="제목"
              onClick={() => runAction((v, s, e) => prefixLines(v, s, e, "## "))}
            >
              <span className="font-bold">H</span>
            </ToolbarButton>
            <ToolbarButton
              label="인용"
              onClick={() => runAction((v, s, e) => prefixLines(v, s, e, "> "))}
            >
              ❝
            </ToolbarButton>
            <ToolbarButton
              label="목록"
              onClick={() => runAction((v, s, e) => prefixLines(v, s, e, "- "))}
            >
              {/* 글머리 기호 목록 아이콘 (lucide list) */}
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
                <line x1="8" y1="6" x2="21" y2="6" />
                <line x1="8" y1="12" x2="21" y2="12" />
                <line x1="8" y1="18" x2="21" y2="18" />
                <line x1="3" y1="6" x2="3.01" y2="6" />
                <line x1="3" y1="12" x2="3.01" y2="12" />
                <line x1="3" y1="18" x2="3.01" y2="18" />
              </svg>
            </ToolbarButton>
            <ToolbarButton
              label="순서 목록"
              onClick={() =>
                runAction((v, s, e) => prefixLines(v, s, e, (i) => `${i + 1}. `))
              }
            >
              {/* 번호 매기기 목록 아이콘 (lucide list-ordered) */}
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
                <line x1="10" y1="6" x2="21" y2="6" />
                <line x1="10" y1="12" x2="21" y2="12" />
                <line x1="10" y1="18" x2="21" y2="18" />
                <path d="M4 6h1v4" />
                <path d="M4 10h2" />
                <path d="M6 18H4c0-1 2-2 2-3s-1-1.5-2-1" />
              </svg>
            </ToolbarButton>
            <ToolbarButton
              label="체크리스트"
              onClick={() => runAction((v, s, e) => prefixLines(v, s, e, "- [ ] "))}
            >
              ☑
            </ToolbarButton>

            <ToolbarDivider />

            <ToolbarButton
              label="인라인 코드"
              onClick={() => runAction((v, s, e) => wrapSelection(v, s, e, "`", "코드"))}
            >
              <span className="font-mono">{"</>"}</span>
            </ToolbarButton>
            <ToolbarButton
              label="코드 블록"
              onClick={() =>
                runAction((v, s, e) => insertBlock(v, s, e, "```\n", "\n```", "코드"))
              }
            >
              <span className="font-mono text-[10px]">{"{ }"}</span>
            </ToolbarButton>
            <ToolbarButton label="링크 (Ctrl+K)" onClick={() => runAction(insertLink)}>
              🔗
            </ToolbarButton>
            <ToolbarButton label="표" onClick={() => runAction(insertTable)}>
              ▦
            </ToolbarButton>
            <ToolbarButton
              label="구분선"
              onClick={() => runAction((v, s, e) => insertBlock(v, s, e, "\n---\n", ""))}
            >
              —
            </ToolbarButton>

            <ToolbarDivider />

            {/* 숨겨진 파일 input — 버튼 클릭으로 트리거 */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              onChange={handleFileInput}
              disabled={uploading}
              aria-label="본문 이미지 파일 선택"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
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

            {/* 숨겨진 영상 파일 input */}
            <input
              ref={videoInputRef}
              type="file"
              accept="video/mp4,video/webm"
              className="sr-only"
              onChange={handleFileInput}
              disabled={uploading}
              aria-label="본문 영상 파일 선택"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => videoInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {/* 영상 아이콘 (lucide film) */}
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
                <rect x="2" y="3" width="20" height="18" rx="2" />
                <line x1="7" y1="3" x2="7" y2="21" />
                <line x1="17" y1="3" x2="17" y2="21" />
                <line x1="2" y1="9" x2="7" y2="9" />
                <line x1="2" y1="15" x2="7" y2="15" />
                <line x1="17" y1="9" x2="22" y2="9" />
                <line x1="17" y1="15" x2="22" y2="15" />
              </svg>
              {uploading ? "업로드 중..." : "영상 삽입"}
            </button>

            {/* YouTube 삽입 토글 버튼 */}
            <button
              type="button"
              onClick={() => {
                setYoutubeError(null);
                setYoutubeOpen((v) => !v);
              }}
              aria-expanded={youtubeOpen}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {/* YouTube 아이콘 */}
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M23 12s0-3.8-.5-5.6a2.9 2.9 0 0 0-2-2C18.7 4 12 4 12 4s-6.7 0-8.5.5a2.9 2.9 0 0 0-2 2C1 8.2 1 12 1 12s0 3.8.5 5.6a2.9 2.9 0 0 0 2 2C5.3 20 12 20 12 20s6.7 0 8.5-.5a2.9 2.9 0 0 0 2-2C23 15.8 23 12 23 12zM10 15.5v-7l6 3.5-6 3.5z" />
              </svg>
              YouTube
            </button>

            {/* 샘플 생성 — 제목·요약·태그로 마크다운 골격 생성 (sampleContext 있을 때만) */}
            {sampleContext && (
              <>
                <ToolbarDivider />
                <button
                  type="button"
                  onClick={handleGenerateSample}
                  title="제목·요약·태그를 기반으로 상세 설명 샘플을 생성합니다"
                  className="inline-flex items-center gap-1.5 rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100 dark:border-indigo-900/50 dark:bg-indigo-950/40 dark:text-indigo-300 dark:hover:bg-indigo-950/60"
                >
                  <Sparkles size={14} aria-hidden="true" />
                  샘플 생성
                </button>
              </>
            )}
          </div>

          {/* YouTube URL 입력 팝오버 */}
          {youtubeOpen && (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="url"
                value={youtubeUrl}
                onChange={(e) => setYoutubeUrl(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleYoutubeInsert();
                  }
                }}
                placeholder="https://www.youtube.com/watch?v=..."
                aria-label="YouTube 링크"
                className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900"
              />
              <button
                type="button"
                onClick={handleYoutubeInsert}
                className="rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
              >
                삽입
              </button>
              <button
                type="button"
                onClick={() => {
                  setYoutubeOpen(false);
                  setYoutubeError(null);
                }}
                className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                취소
              </button>
              {youtubeError && (
                <p className="w-full text-xs text-red-700" role="alert">
                  {youtubeError}
                </p>
              )}
            </div>
          )}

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
            ? "grid flex-1 gap-4 md:grid-cols-2"
            : "flex flex-1 flex-col"
        }
      >
        {/* 편집 영역 — edit 또는 split 모드에서 표시 */}
        {showEdit && (
          <Textarea
            ref={textareaRef}
            id={id}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            onScroll={handleScroll}
            onPaste={handlePaste}
            onDrop={handleDrop}
            onDragOver={(e) => {
              if (Array.from(e.dataTransfer.types).includes("Files")) {
                e.preventDefault();
                setDragOver(true);
              }
            }}
            onDragLeave={() => setDragOver(false)}
            maxLength={50000}
            placeholder="Markdown 형식으로 작성할 수 있습니다. 이미지는 드래그하거나 붙여넣을 수 있습니다."
            // height·minHeight 둘 다 명시 → content가 길어도 초기 표시 높이를 고정.
            // 빈 값(등록 화면)과 본문 있는 상태(편집 화면)의 초기 높이가 동일.
            style={{ height: areaHeight, minHeight: areaHeight }}
            className={`max-h-[80vh] resize-y overflow-auto font-mono ${
              dragOver ? "border-indigo-500 ring-2 ring-indigo-300" : ""
            }`}
          />
        )}

        {/* 미리보기 영역 — preview 또는 split 모드에서 표시 */}
        {showPreview && (
          // 미리보기 패널 — 다크 변형
          <div
            ref={previewRef}
            data-testid="markdown-preview-panel"
            // height·minHeight 둘 다 고정 → 편집 textarea와 동일 초기 높이.
            // 본문이 길면 overflow-auto로 스크롤.
            style={{ height: areaHeight, minHeight: areaHeight }}
            className="max-h-[80vh] overflow-auto rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900"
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

      {/* 샘플 생성 대체 확인 다이얼로그 — 기존 내용이 있을 때만 표시 */}
      <Dialog open={confirmSampleOpen} onOpenChange={setConfirmSampleOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>샘플로 대체</DialogTitle>
            <DialogDescription>
              기존 상세 설명을 샘플로 대체하시겠습니까? 현재 내용은 사라지며 되돌릴 수 없습니다.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <button
              type="button"
              onClick={() => setConfirmSampleOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              취소
            </button>
            <button
              type="button"
              onClick={() => {
                applySample();
                setConfirmSampleOpen(false);
              }}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              대체
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── 툴바 보조 컴포넌트 ─────────────────────────────────────────────────────────

// 서식 툴바 아이콘 버튼 — 기존 이미지 버튼과 동일한 스타일
function ToolbarButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="inline-flex h-7 min-w-7 items-center justify-center rounded-md border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
    >
      {children}
    </button>
  );
}

// 툴바 그룹 구분선
function ToolbarDivider() {
  return <span className="mx-1 h-5 w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true" />;
}
