"use client";
// src/app/admin/solutions/_components/SolutionForm.tsx
// 솔루션 생성/편집 공통 폼 — create/edit 모드 통합
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ThumbnailUploader } from "./ThumbnailUploader";
import { MarkdownEditor } from "./MarkdownEditor";
import { withBase } from "@/lib/basePath";

// ──────────────────────────────────────────
// 타입 정의
// ──────────────────────────────────────────

/** 링크 연결 항목 */
interface LinkItem {
  label: string;
  url: string;
}

interface InitialValues {
  slug: string;
  title: string;
  summary: string;
  description: string | null;
  thumbnailUrl: string | null;
  tags: string[];
  published: boolean;
  categoryId: string | null;
  /** 기존 등록된 링크 목록 */
  links?: LinkItem[];
}

/** 카테고리 선택 옵션 */
interface CategoryOption {
  id: string;
  name: string;
}

interface Props {
  mode: "create" | "edit";
  initial?: InitialValues;
  submitUrl: string;
  submitMethod: "POST" | "PATCH";
  /** 카테고리 목록 — 부모 서버 컴포넌트에서 prisma로 조회 후 전달 */
  categories?: CategoryOption[];
  /** 폼 액션 직전에 렌더할 슬롯 — edit 모드의 AssetManager 등 */
  children?: React.ReactNode;
}

// 서버로 전송하는 페이로드 타입 (null 필드 포함)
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

export function SolutionForm({ mode, initial, submitUrl, submitMethod, categories = [], children }: Props) {
  const router = useRouter();

  // ──────────────────────────────────────────
  // 폼 상태
  // ──────────────────────────────────────────
  const [slug, setSlug] = useState(initial?.slug ?? "");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [summary, setSummary] = useState(initial?.summary ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [thumbnailUrl, setThumbnailUrl] = useState<string | null>(
    initial?.thumbnailUrl ?? null
  );
  // links 배열 상태 — 초기값: initial.links 또는 빈 항목 1개
  const [links, setLinks] = useState<LinkItem[]>(
    initial?.links && initial.links.length > 0
      ? initial.links
      : [{ label: "", url: "" }]
  );
  // tags 배열을 콤마 구분 문자열로 관리
  const [tagsRaw, setTagsRaw] = useState(initial?.tags?.join(", ") ?? "");
  const [published, setPublished] = useState(initial?.published ?? true);
  // categoryId: "__none__" = 미분류 sentinel, 실제 ID = 선택된 카테고리
  // Radix UI SelectItem은 value=""를 허용하지 않으므로 명시적 sentinel 사용
  const NONE_SENTINEL = "__none__";
  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? NONE_SENTINEL);

  // 에러 상태
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // ──────────────────────────────────────────
  // 링크 항목 조작 핸들러
  // ──────────────────────────────────────────

  /** 링크 항목 필드 변경 */
  function handleLinkChange(idx: number, field: "label" | "url", value: string) {
    setLinks((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [field]: value } : item))
    );
  }

  /** 링크 항목 추가 (최대 3개) */
  function handleAddLink() {
    if (links.length < 3) {
      setLinks((prev) => [...prev, { label: "", url: "" }]);
    }
  }

  /** 링크 항목 삭제 (최소 1개 유지 — 첫 항목만 있을 때 버튼 비활성) */
  function handleRemoveLink(idx: number) {
    if (links.length <= 1) return;
    setLinks((prev) => prev.filter((_, i) => i !== idx));
  }

  // ──────────────────────────────────────────
  // 제출 핸들러
  // ──────────────────────────────────────────
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFieldErrors({});
    setFormError(null);
    setSubmitting(true);

    // 태그 배열 변환: 콤마 구분 → 배열
    const tags = tagsRaw
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    // 빈 항목(label·url 모두 빈 문자열) 필터링 후 sortOrder 부여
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
      // sentinel("__none__") 또는 빈 문자열이면 null로 변환 — backend가 null을 받아 미분류로 처리
      categoryId: categoryId === NONE_SENTINEL || !categoryId ? null : categoryId,
    };

    // create 모드: slug 미전송 — 서버가 title에서 자동 생성
    // edit 모드: slug가 변경된 경우에만 포함 (alias 리다이렉트 동작 유지)
    if (mode === "edit" && slug !== (initial?.slug ?? "")) {
      // 편집 모드에서 slug가 변경된 경우 서버에 전송
      payload.slug = slug;
    }

    try {
      const res = await fetch(withBase(submitUrl), {
        method: submitMethod,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        // create 모드는 응답에서 새 slug를 읽어 편집 페이지로 직행 — 거기서 추가 스크린샷 등록
        // edit 모드는 기존대로 목록으로 복귀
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

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6 max-w-2xl">
      {/* 폼 전체 에러 */}
      {formError && (
        <div
          role="alert"
          className="rounded-md border border-red-300 dark:border-red-700 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-sm text-red-700 dark:text-red-400"
        >
          {formError}
        </div>
      )}

      {/* 슬러그 — edit 모드에서만 수동 변경 가능 (create 모드는 서버가 제목에서 자동 생성) */}
      {mode === "edit" && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="slug" className="text-lg font-semibold text-foreground">슬러그</Label>
          <Input
            id="slug"
            name="slug"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            placeholder="my-project-slug"
            aria-describedby={fieldErrors.slug ? "slug-error" : "slug-hint"}
          />
          <p id="slug-hint" className="text-xs text-slate-500 dark:text-slate-400">
            슬러그를 변경하면 이전 URL은 자동으로 새 슬러그로 리다이렉트됩니다.
          </p>
          {fieldErrors.slug?.[0] && (
            <p id="slug-error" className="text-sm text-red-700">
              {fieldErrors.slug[0]}
            </p>
          )}
        </div>
      )}

      {/* 제목 */}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="title" className="text-lg font-semibold text-foreground">제목</Label>
        <Input
          id="title"
          name="title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={200}
          required
          placeholder="솔루션 제목"
          aria-describedby={fieldErrors.title ? "title-error" : undefined}
        />
        {fieldErrors.title?.[0] && (
          <p id="title-error" className="text-sm text-red-700">
            {fieldErrors.title[0]}
          </p>
        )}
      </div>

      {/* 요약 — 글자 수 카운터 */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="summary" className="text-lg font-semibold text-foreground">요약</Label>
          <span
            className={`text-xs ${summary.length > 160 ? "text-red-700" : "text-muted-foreground"}`}
            aria-live="polite"
          >
            {summary.length}/160
          </span>
        </div>
        <Input
          id="summary"
          name="summary"
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          maxLength={160}
          required
          placeholder="솔루션 한 줄 요약"
          aria-describedby={fieldErrors.summary ? "summary-error" : undefined}
        />
        {fieldErrors.summary?.[0] && (
          <p id="summary-error" className="text-sm text-red-700">
            {fieldErrors.summary[0]}
          </p>
        )}
      </div>

      {/* 상세 설명 — Markdown 편집기 (편집/미리보기 탭 + 이미지 삽입 도우미) */}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="description" className="text-lg font-semibold text-foreground">
          상세 설명 <span className="text-xs font-normal text-muted-foreground">(선택)</span>
        </Label>
        <MarkdownEditor
          id="description"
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

      {/* 썸네일 업로드 위젯 */}
      <div className="flex flex-col gap-1.5">
        <Label className="text-lg font-semibold text-foreground">썸네일 이미지</Label>
        <ThumbnailUploader value={thumbnailUrl} onChange={setThumbnailUrl} />
        {fieldErrors.thumbnailUrl?.[0] && (
          <p className="text-sm text-red-700">{fieldErrors.thumbnailUrl[0]}</p>
        )}
      </div>

      {/* 링크 연결 — 0~3개 (없어도 등록 가능) */}
      <div className="flex flex-col gap-3">
        <Label className="text-lg font-semibold text-foreground">
          링크 연결 <span className="text-xs font-normal text-muted-foreground">(선택, 최대 3개)</span>
        </Label>

        {links.map((link, idx) => (
          <div key={idx} className="flex flex-col gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 p-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">링크 {idx + 1}</span>
              {/* 항목 삭제 버튼 — 1개일 때 비활성 */}
              <button
                type="button"
                onClick={() => handleRemoveLink(idx)}
                disabled={links.length <= 1}
                aria-label={`링크 ${idx + 1} 삭제`}
                className="text-xs text-red-600 hover:text-red-700 disabled:text-slate-300 disabled:cursor-not-allowed transition-colors"
              >
                삭제
              </button>
            </div>
            <div className="flex flex-col gap-1.5">
              <Input
                id={`link-label-${idx}`}
                value={link.label}
                onChange={(e) => handleLinkChange(idx, "label", e.target.value)}
                placeholder="예: 데모 사이트"
                maxLength={50}
                aria-label={`링크 ${idx + 1} 레이블`}
                aria-describedby={fieldErrors[`links.${idx}.label`] ? `link-label-${idx}-error` : undefined}
              />
              {fieldErrors[`links.${idx}.label`]?.[0] && (
                <p id={`link-label-${idx}-error`} className="text-sm text-red-700">
                  {fieldErrors[`links.${idx}.label`][0]}
                </p>
              )}
            </div>
            <div className="flex flex-col gap-1.5">
              <Input
                id={`link-url-${idx}`}
                type="url"
                value={link.url}
                onChange={(e) => handleLinkChange(idx, "url", e.target.value)}
                placeholder="https://..."
                aria-label={`링크 ${idx + 1} URL`}
                aria-describedby={fieldErrors[`links.${idx}.url`] ? `link-url-${idx}-error` : undefined}
              />
              {fieldErrors[`links.${idx}.url`]?.[0] && (
                <p id={`link-url-${idx}-error`} className="text-sm text-red-700">
                  {fieldErrors[`links.${idx}.url`][0]}
                </p>
              )}
            </div>
          </div>
        ))}

        {/* links 배열 전체 에러 */}
        {fieldErrors.links?.[0] && (
          <p className="text-sm text-red-700">{fieldErrors.links[0]}</p>
        )}

        {/* 추가 버튼 — 3개 미만일 때만 활성 */}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleAddLink}
          disabled={links.length >= 3}
          className="self-start"
        >
          + 추가
        </Button>
      </div>

      {/* 카테고리 셀렉트 */}
      {categories.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="categoryId" className="text-lg font-semibold text-foreground">카테고리</Label>
          <Select
            value={categoryId}
            onValueChange={(v) => setCategoryId(v)}
            name="categoryId"
          >
            <SelectTrigger id="categoryId" aria-label="카테고리 선택">
              <SelectValue placeholder="(미분류)" />
            </SelectTrigger>
            <SelectContent>
              {/* 미분류 옵션 — sentinel "__none__", 제출 시 null로 변환 */}
              <SelectItem value={NONE_SENTINEL}>(미분류)</SelectItem>
              {categories.map((cat) => (
                <SelectItem key={cat.id} value={cat.id}>
                  {cat.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {fieldErrors.categoryId?.[0] && (
            <p className="text-sm text-red-700">{fieldErrors.categoryId[0]}</p>
          )}
        </div>
      )}

      {/* 태그 */}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="tags" className="text-lg font-semibold text-foreground">
          태그 <span className="text-xs font-normal text-muted-foreground">(콤마 구분)</span>
        </Label>
        <Input
          id="tags"
          name="tags"
          value={tagsRaw}
          onChange={(e) => setTagsRaw(e.target.value)}
          placeholder="React, TypeScript, Next.js"
          aria-describedby={
            fieldErrors.tags ? "tags-error" : "tags-hint"
          }
        />
        <p id="tags-hint" className="text-xs text-muted-foreground">
          최대 20개, 각 40자 이하. 콤마(,)로 구분하세요.
        </p>
        {fieldErrors.tags?.[0] && (
          <p id="tags-error" className="text-sm text-red-700">
            {fieldErrors.tags[0]}
          </p>
        )}
      </div>

      {/* 공개 여부 토글 */}
      <div className="flex items-center gap-3">
        <Switch
          id="published"
          checked={published}
          onCheckedChange={setPublished}
          aria-label="공개 여부"
        />
        <Label htmlFor="published" className="cursor-pointer">
          {published ? "공개" : "비공개"}
        </Label>
      </div>

      {/* 폼 액션 직전 슬롯 — edit 모드의 AssetManager 등 */}
      {children}

      {/* 버튼 영역 */}
      <div className="flex gap-3 pt-2">
        <Button type="submit" disabled={submitting}>
          {submitting ? "저장 중..." : mode === "create" ? "등록" : "저장"}
        </Button>
        <Button type="button" variant="outline" asChild>
          <Link href="/admin/solutions">취소</Link>
        </Button>
      </div>
    </form>
  );
}
