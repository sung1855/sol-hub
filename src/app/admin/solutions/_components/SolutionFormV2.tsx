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
  Image as ImageIcon,
  Save,
  Plus,
  X,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import { ThumbnailUploader } from "./ThumbnailUploader";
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
  /** edit 모드의 AssetManager 등 폼 액션 직전에 렌더할 슬롯 */
  children?: React.ReactNode;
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
          router.push(`/admin/solutions/v2/${newSlug}/edit?created=1`);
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
    "bg-card rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden";
  const cardHeaderCls =
    "px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30";
  const labelCls = "text-sm font-semibold text-slate-700 dark:text-slate-300";

  return (
    <>
      {/* sticky 상단 액션 바 — RootLayout 헤더 아래에 위치 */}
      <div className="sticky top-14 z-30 -mx-4 sm:-mx-8 mb-8 px-4 sm:px-8 py-3 bg-background/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-700">
        <div className="max-w-[1600px] mx-auto flex items-center justify-between gap-4">
          <nav className="flex items-center gap-2 text-sm font-medium text-muted-foreground min-w-0">
            <Link href="/admin/solutions" className="hover:text-foreground transition-colors shrink-0">
              솔루션 목록
            </Link>
            <ChevronRight size={14} aria-hidden="true" className="shrink-0" />
            <span className="text-foreground truncate">
              {mode === "create" ? "새 솔루션 등록" : `${initial?.title ?? "편집"}`}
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
              className="px-5 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 shadow-sm shadow-indigo-500/30 transition-all flex items-center gap-2 disabled:opacity-60"
            >
              <Save size={16} aria-hidden="true" />
              {submitting ? "저장 중..." : mode === "create" ? "등록" : "변경사항 저장"}
            </button>
          </div>
        </div>
      </div>

      {/* 페이지 타이틀 */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-foreground">
          {mode === "create" ? "솔루션 등록" : "솔루션 편집"}
        </h1>
        <p className="text-muted-foreground mt-2">
          {mode === "create"
            ? "새 솔루션의 정보를 입력하고 등록합니다."
            : `${initial?.title ?? ""} 솔루션의 상세 정보를 관리하고 수정합니다.`}
        </p>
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

      {/* 폼 — Row 1은 items-stretch로 첫 카드 두 개의 높이를 동일하게 보장.
          Row 2는 컬럼 단위 space-y-6로 자연 흐름. */}
      <form id="solution-form-v2" onSubmit={handleSubmit} className="space-y-6">
        {/* Row 1 — 기본 정보 + 설정 (높이 동일) */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
          {/* 기본 정보 카드 — flex-col + body flex-1 → 카드 전체가 row 높이 채움 */}
          <section className={`${cardCls} xl:col-span-8 flex flex-col`}>
            <div className={cardHeaderCls}>
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <Info size={18} className="text-muted-foreground" aria-hidden="true" />
                기본 정보
              </h2>
            </div>
            <div className="flex-1 p-6 space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* 제목 */}
                <div className="space-y-1.5">
                  <label htmlFor="title" className={labelCls}>
                    솔루션 제목 <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    maxLength={200}
                    required
                    placeholder="솔루션 제목"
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
                      aria-describedby={fieldErrors.slug ? "slug-error" : "slug-hint"}
                    />
                    <p id="slug-hint" className="text-xs text-muted-foreground">
                      이전 URL은 새 슬러그로 자동 리다이렉트됩니다.
                    </p>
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
                  placeholder="솔루션 한 줄 요약"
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
                />
                {fieldErrors.description?.[0] && (
                  <p id="description-error" className="text-sm text-red-700">
                    {fieldErrors.description[0]}
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* 설정 카드 — Row 1 오른쪽 (flex-col + body flex-1로 기본 정보와 높이 동기화) */}
          <section className={`${cardCls} xl:col-span-4 flex flex-col`}>
            <div className={cardHeaderCls}>
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <Settings size={18} className="text-muted-foreground" aria-hidden="true" />
                설정
              </h2>
            </div>
            <div className="flex-1 p-6 space-y-5">
              {/* 공개 상태 — toggle */}
              <div className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-700 rounded-lg">
                <div>
                  <p className="text-sm font-semibold text-foreground">공개 상태</p>
                  <p className="text-xs text-muted-foreground">솔루션을 사용자에게 노출합니다.</p>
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
        </div>
        {/* === Row 1 끝 === */}

        {/* Row 2 — 추가 스크린샷(edit 모드만) + 미디어 및 링크.
            create 모드에서는 추가 스크린샷 카드가 없어 미디어/링크가
            오른쪽(col-start-9) 자리만 차지하고 왼쪽 8칸은 비움. */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {mode === "edit" && children && (
            <section className={`${cardCls} xl:col-span-8`}>
              <div className={`${cardHeaderCls} flex justify-between items-center`}>
                <h2 className="text-lg font-semibold flex items-center gap-2">
                  <ImageIcon size={18} className="text-muted-foreground" aria-hidden="true" />
                  추가 스크린샷
                </h2>
              </div>
              <div className="p-6">{children}</div>
            </section>
          )}

          {/* 미디어 및 링크 카드 */}
          <section
            className={`${cardCls} xl:col-span-4 ${mode === "create" ? "xl:col-start-9" : ""}`}
          >
            <div className={cardHeaderCls}>
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <Link2 size={18} className="text-muted-foreground" aria-hidden="true" />
                미디어 및 링크
              </h2>
            </div>
            <div className="p-6 space-y-6">
              {/* 썸네일 이미지 */}
              <div className="space-y-2">
                <label className={labelCls}>썸네일 이미지</label>
                <ThumbnailUploader value={thumbnailUrl} onChange={setThumbnailUrl} />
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
                    className="p-3 border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-900/40 space-y-2 relative group"
                  >
                    {links.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveLink(idx)}
                        aria-label={`링크 ${idx + 1} 삭제`}
                        className="absolute top-2 right-2 text-muted-foreground hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <X size={18} aria-hidden="true" />
                      </button>
                    )}
                    <input
                      type="text"
                      value={link.label}
                      onChange={(e) => handleLinkChange(idx, "label", e.target.value)}
                      placeholder="레이블 (예: 공식 사이트)"
                      maxLength={50}
                      className="w-full px-2 py-1.5 bg-card border border-slate-200 dark:border-slate-700 rounded text-sm outline-none focus:border-indigo-500"
                      aria-label={`링크 ${idx + 1} 레이블`}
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
                ))}

                {fieldErrors.links?.[0] && (
                  <p className="text-sm text-red-700">{fieldErrors.links[0]}</p>
                )}

                <button
                  type="button"
                  onClick={handleAddLink}
                  disabled={links.length >= 3}
                  className="w-full py-2 border border-dashed border-slate-300 dark:border-slate-700 rounded-lg text-sm text-muted-foreground font-medium hover:bg-slate-50 dark:hover:bg-slate-900/40 hover:text-foreground transition-colors flex items-center justify-center gap-1 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Plus size={16} aria-hidden="true" />
                  링크 추가
                </button>
              </div>
            </div>
          </section>
        </div>
      </form>
    </>
  );
}
