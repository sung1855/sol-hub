"use client";
// src/app/admin/solutions/_components/SolutionFormV2.tsx
// 솔루션 등록/편집 폼 — v2 디자인 (Gemini HTML 기반 카드형 2-column 레이아웃)
// 핵심 로직(상태·검증·제출)은 SolutionForm과 동일. JSX 구조와 스타일만 새로.
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Info,
  Settings,
  Link2,
  Save,
  Plus,
  Trash2,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import { ThumbnailUploaderV2 } from "./ThumbnailUploaderV2";
import { MarkdownEditor } from "./MarkdownEditor";
import { withBase } from "@/lib/basePath";

// ──────────────────────────────────────────
// 타입 (SolutionForm과 동일)
// ──────────────────────────────────────────
interface LinkItem {
  label: string;
  url: string;
}

interface InitialValues {
  slug?: string;
  title: string;
  summary: string;
  description: string | null;
  thumbnailUrl: string | null;
  links?: LinkItem[];
  tags: string[];
  published: boolean;
  categoryId: string | null;
}

interface CategoryOption {
  id: string;
  name: string;
}

interface Props {
  mode: "create" | "edit";
  initial?: InitialValues;
  submitUrl: string;
  submitMethod: "POST" | "PATCH";
  categories?: CategoryOption[];
  /** edit 모드의 AssetManager 등 왼쪽 컬럼(기본 정보 아래)에 렌더할 슬롯 */
  children?: React.ReactNode;
  /** edit 모드에서 오른쪽 컬럼 '미디어 및 링크' 카드 아래에 렌더할 슬롯 (예: 첨부파일) */
  sidebarExtra?: React.ReactNode;
}

interface FormPayload {
  slug?: string;
  title: string;
  summary: string;
  description: string | null;
  thumbnailUrl: string | null;
  links: { label: string; url: string; sortOrder: number }[];
  tags: string[];
  published: boolean;
  categoryId: string | null;
}

const NONE_SENTINEL = "__none__";

export function SolutionFormV2({
  mode,
  initial,
  submitUrl,
  submitMethod,
  categories = [],
  children,
  sidebarExtra,
}: Props) {
  const router = useRouter();

  // 폼 상태
  const [slug, setSlug] = useState(initial?.slug ?? "");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [summary, setSummary] = useState(initial?.summary ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [thumbnailUrl, setThumbnailUrl] = useState<string | null>(
    initial?.thumbnailUrl ?? null,
  );
  const [links, setLinks] = useState<LinkItem[]>(
    initial?.links && initial.links.length > 0 ? initial.links : [{ label: "", url: "" }],
  );
  const [tagsRaw, setTagsRaw] = useState(initial?.tags?.join(", ") ?? "");
  const [published, setPublished] = useState(initial?.published ?? true);
  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? NONE_SENTINEL);

  // 에러 상태
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function handleLinkChange(idx: number, field: "label" | "url", value: string) {
    setLinks((prev) => prev.map((item, i) => (i === idx ? { ...item, [field]: value } : item)));
  }
  function handleAddLink() {
    if (links.length < 3) setLinks((prev) => [...prev, { label: "", url: "" }]);
  }
  function handleRemoveLink(idx: number) {
    if (links.length <= 1) return;
    setLinks((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFieldErrors({});
    setFormError(null);
    setSubmitting(true);

    const tags = tagsRaw.split(",").map((t) => t.trim()).filter(Boolean);
    const filteredLinks = links
      .filter((l) => l.label.trim() !== "" || l.url.trim() !== "")
      .map((l, idx) => ({ label: l.label.trim(), url: l.url.trim(), sortOrder: idx }));

    const payload: FormPayload = {
      title,
      summary,
      description: description || null,
      thumbnailUrl,
      links: filteredLinks,
      tags,
      published,
      categoryId: categoryId === NONE_SENTINEL || !categoryId ? null : categoryId,
    };
    if (mode === "edit" && slug !== (initial?.slug ?? "")) payload.slug = slug;

    try {
      const res = await fetch(withBase(submitUrl), {
        method: submitMethod,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        if (mode === "create") {
          const json = await res.json().catch(() => ({}));
          const newSlug = json?.data?.slug ?? slug;
          router.push(`/admin/solutions/${newSlug}/edit?created=1`);
        } else {
          router.push("/admin/solutions");
        }
        router.refresh();
        return;
      }
      if (res.status === 400) {
        const json = await res.json();
        setFieldErrors(json.error?.fields ?? {});
        return;
      }
      if (res.status === 409) {
        setFormError("이미 사용 중인 슬러그입니다.");
        return;
      }
      setFormError("저장에 실패했습니다. 잠시 후 다시 시도하세요.");
    } catch {
      setFormError("네트워크 오류가 발생했습니다. 잠시 후 다시 시도하세요.");
    } finally {
      setSubmitting(false);
    }
  }

  const inputCls =
    "w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-900/40 border border-slate-300 dark:border-slate-700 rounded-lg text-sm focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all outline-none";
  const cardCls =
    "bg-card rounded-xl border border-slate-300 dark:border-slate-600 shadow-md overflow-hidden";
  const cardHeaderCls =
    "px-6 py-4 border-b border-slate-300 dark:border-slate-600 bg-[#e1f0ff] dark:bg-slate-800";
  const labelCls = "text-sm font-semibold text-slate-700 dark:text-slate-300";

  return (
    <>
      {/* sticky 상단 액션 바 — RootLayout 헤더 아래에 위치 */}
      <div className="sticky top-14 z-30 -mx-4 sm:-mx-8 mb-8 px-4 sm:px-8 py-3 bg-background/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-700">
        <div className="max-w-[1600px] mx-auto flex items-center justify-between gap-4">
          <nav className="flex items-center gap-2 text-sm font-medium text-muted-foreground min-w-0">
            <Link href="/admin/solutions" className="hover:text-foreground transition-colors shrink-0">
              프로젝트 목록
            </Link>
            <ChevronRight size={14} aria-hidden="true" className="shrink-0" />
            <span className="text-foreground truncate">
              {mode === "create" ? "새 프로젝트 등록" : `${initial?.title ?? "편집"}`}
            </span>
          </nav>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/admin/solutions"
              className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 bg-card border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-900/40 transition-colors"
            >
              취소
            </Link>
            <button
              type="submit"
              form="solution-form-v2"
              disabled={submitting}
              className="px-5 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 shadow-sm shadow-indigo-500/30 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <Save size={16} aria-hidden="true" />
              {submitting ? "저장 중..." : mode === "create" ? "등록" : "변경사항 저장"}
            </button>
          </div>
        </div>
      </div>

      {/* 폼 전체 에러 — 폼 위에 표시 */}
      {formError && (
        <div
          role="alert"
          className="mb-6 rounded-md border border-red-300 dark:border-red-700 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-sm text-red-700 dark:text-red-400"
        >
          {formError}
        </div>
      )}

      {/* 폼 — 컬럼 단위 grid. 기본 정보 카드의 Markdown 에디터 minHeight를
          크게 잡아 오른쪽 컬럼(설정 + 미디어/링크)의 초기 높이와 시각적으로 정렬. */}
      <form
        id="solution-form-v2"
        onSubmit={handleSubmit}
        className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start"
      >
        {/* ===== 왼쪽 컬럼 (xl:col-span-8) ===== */}
        <div className="xl:col-span-8 space-y-6">
          {/* 기본 정보 카드 */}
          <section className={cardCls}>
            <div className={cardHeaderCls}>
              <h2 className="text-xl font-bold flex items-center gap-2">
                <Info size={18} className="text-indigo-500" aria-hidden="true" />
                기본 정보
              </h2>
            </div>
            <div className="p-6 space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* 제목 */}
                <div className="space-y-1.5">
                  <label htmlFor="title" className={labelCls}>
                    프로젝트 제목 <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    maxLength={200}
                    required
                    placeholder="프로젝트 제목"
                    className={inputCls}
                    aria-describedby={fieldErrors.title ? "title-error" : undefined}
                  />
                  {fieldErrors.title?.[0] && (
                    <p id="title-error" className="text-sm text-red-700">
                      {fieldErrors.title[0]}
                    </p>
                  )}
                </div>

                {/* 슬러그 — edit 모드만 수동 입력, create는 자동 생성 안내 */}
                {mode === "edit" ? (
                  <div className="space-y-1.5">
                    <label htmlFor="slug" className={labelCls}>
                      슬러그 (Slug)
                    </label>
                    <input
                      id="slug"
                      type="text"
                      value={slug}
                      onChange={(e) => setSlug(e.target.value)}
                      placeholder="my-project-slug"
                      className={inputCls}
                      aria-describedby={fieldErrors.slug ? "slug-error" : undefined}
                    />
                    {fieldErrors.slug?.[0] && (
                      <p id="slug-error" className="text-sm text-red-700">
                        {fieldErrors.slug[0]}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <label className={labelCls}>슬러그 (Slug)</label>
                    <div className="px-3 py-2.5 bg-slate-100 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-muted-foreground">
                      제목에서 자동 생성됩니다
                    </div>
                  </div>
                )}
              </div>

              {/* 요약 */}
              <div className="space-y-1.5">
                <div className="flex justify-between items-end">
                  <label htmlFor="summary" className={labelCls}>
                    한 줄 요약 <span className="text-red-500">*</span>
                  </label>
                  <span
                    className={`text-xs ${summary.length > 160 ? "text-red-700" : "text-muted-foreground"}`}
                    aria-live="polite"
                  >
                    {summary.length} / 160
                  </span>
                </div>
                <input
                  id="summary"
                  type="text"
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  maxLength={160}
                  required
                  placeholder="프로젝트 한 줄 요약"
                  className={inputCls}
                  aria-describedby={fieldErrors.summary ? "summary-error" : undefined}
                />
                {fieldErrors.summary?.[0] && (
                  <p id="summary-error" className="text-sm text-red-700">
                    {fieldErrors.summary[0]}
                  </p>
                )}
              </div>

              {/* 상세 설명 (Markdown 에디터 — 기존 컴포넌트 재사용) */}
              <div className="space-y-1.5">
                <label htmlFor="description" className={labelCls}>
                  상세 설명 (Markdown){" "}
                  <span className="text-xs font-normal text-muted-foreground">(선택)</span>
                </label>
                <MarkdownEditor
                  value={description}
                  onChange={setDescription}
                  errorMessages={fieldErrors.description}
                  minHeight="500px"
                  sampleContext={{
                    title,
                    summary,
                    tags: tagsRaw
                      .split(",")
                      .map((t) => t.trim())
                      .filter(Boolean),
                    categoryName:
                      categoryId && categoryId !== NONE_SENTINEL
                        ? (categories.find((c) => c.id === categoryId)?.name ?? null)
                        : null,
                  }}
                />
                {fieldErrors.description?.[0] && (
                  <p id="description-error" className="text-sm text-red-700">
                    {fieldErrors.description[0]}
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* 추가 스크린샷 — children(AssetManagerV2)이 자체 카드 wrap을 가짐 */}
          {mode === "edit" && children}
        </div>
        {/* === 왼쪽 컬럼 끝 === */}

        {/* ===== 오른쪽 컬럼 (xl:col-span-4) ===== */}
        <div className="xl:col-span-4 space-y-6">
          {/* 설정 카드 */}
          <section className={cardCls}>
            <div className={cardHeaderCls}>
              <h2 className="text-xl font-bold flex items-center gap-2">
                <Settings size={18} className="text-indigo-500" aria-hidden="true" />
                설정
              </h2>
            </div>
            <div className="p-6 space-y-5">
              {/* 공개 상태 — toggle */}
              <div className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-700 rounded-lg">
                <div>
                  <p className="text-sm font-semibold text-foreground">공개 상태</p>
                  <p className="text-xs text-muted-foreground">프로젝트를 사용자에게 노출합니다.</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={published}
                    onChange={(e) => setPublished(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 dark:bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
                </label>
              </div>

              {/* 카테고리 */}
              {categories.length > 0 && (
                <div className="space-y-1.5">
                  <label htmlFor="categoryId-v2" className={labelCls}>
                    카테고리
                  </label>
                  <div className="relative">
                    <select
                      id="categoryId-v2"
                      value={categoryId}
                      onChange={(e) => setCategoryId(e.target.value)}
                      className={`${inputCls} appearance-none pr-9`}
                    >
                      <option value={NONE_SENTINEL}>(미분류)</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      size={16}
                      aria-hidden="true"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
                    />
                  </div>
                </div>
              )}

              {/* 태그 */}
              <div className="space-y-1.5">
                <label htmlFor="tags-v2" className={labelCls}>
                  태그
                </label>
                <input
                  id="tags-v2"
                  type="text"
                  value={tagsRaw}
                  onChange={(e) => setTagsRaw(e.target.value)}
                  placeholder="예: react, typescript"
                  className={inputCls}
                />
                <p className="text-xs text-muted-foreground">콤마(,)로 구분하세요.</p>
              </div>
            </div>
          </section>

          {/* 미디어 및 링크 카드 */}
          <section className={cardCls}>
            <div className={cardHeaderCls}>
              <h2 className="text-xl font-bold flex items-center gap-2">
                <Link2 size={18} className="text-indigo-500" aria-hidden="true" />
                미디어 및 링크
              </h2>
            </div>
            <div className="p-6 space-y-6">
              {/* 썸네일 이미지 */}
              <div className="space-y-2">
                <label className={labelCls}>썸네일 이미지</label>
                <ThumbnailUploaderV2 value={thumbnailUrl} onChange={setThumbnailUrl} />
                {fieldErrors.thumbnailUrl?.[0] && (
                  <p className="text-sm text-red-700">{fieldErrors.thumbnailUrl[0]}</p>
                )}
              </div>

              <hr className="border-slate-200 dark:border-slate-700" />

              {/* 관련 링크 */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className={labelCls}>
                    관련 링크{" "}
                    <span className="text-xs font-normal text-muted-foreground">(최대 3개)</span>
                  </label>
                </div>

                {links.map((link, idx) => (
                  <div
                    key={idx}
                    className="p-3 border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-900/40 group flex items-center gap-3"
                  >
                    {/* 좌측: 링크 명 + URL 입력 (세로) */}
                    <div className="flex-1 min-w-0 space-y-2">
                      <input
                        type="text"
                        value={link.label}
                        onChange={(e) => handleLinkChange(idx, "label", e.target.value)}
                        placeholder="링크 명 (예: 공식 사이트)"
                        maxLength={50}
                        className="w-full px-2 py-1.5 bg-card border border-slate-200 dark:border-slate-700 rounded text-sm outline-none focus:border-indigo-500"
                        aria-label={`링크 ${idx + 1} 링크 명`}
                      />
                      <input
                        type="url"
                        value={link.url}
                        onChange={(e) => handleLinkChange(idx, "url", e.target.value)}
                        placeholder="https://..."
                        className="w-full px-2 py-1.5 bg-card border border-slate-200 dark:border-slate-700 rounded text-sm text-muted-foreground outline-none focus:border-indigo-500"
                        aria-label={`링크 ${idx + 1} URL`}
                      />
                      {fieldErrors[`links.${idx}.label`]?.[0] && (
                        <p className="text-sm text-red-700">{fieldErrors[`links.${idx}.label`][0]}</p>
                      )}
                      {fieldErrors[`links.${idx}.url`]?.[0] && (
                        <p className="text-sm text-red-700">{fieldErrors[`links.${idx}.url`][0]}</p>
                      )}
                    </div>
                    {/* 우측: hover 시 휴지통 — 우측 중앙 정렬 */}
                    {links.length > 1 && (
                      <div className="flex opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                        <button
                          type="button"
                          onClick={() => handleRemoveLink(idx)}
                          aria-label={`링크 ${idx + 1} 삭제`}
                          className="p-1.5 text-red-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded"
                        >
                          <Trash2 size={16} aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}

                {fieldErrors.links?.[0] && (
                  <p className="text-sm text-red-700">{fieldErrors.links[0]}</p>
                )}

                <button
                  type="button"
                  onClick={handleAddLink}
                  disabled={links.length >= 3}
                  className="w-full py-2 border border-dashed border-slate-300 dark:border-slate-700 rounded-lg text-sm text-muted-foreground font-medium hover:bg-slate-50 dark:hover:bg-slate-900/40 hover:text-foreground transition-colors flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Plus size={16} aria-hidden="true" />
                  링크 추가
                </button>
              </div>
            </div>
          </section>

          {/* 미디어 및 링크 아래 — 첨부파일 등 (edit 모드) */}
          {mode === "edit" && sidebarExtra}
        </div>
      </form>
    </>
  );
}
