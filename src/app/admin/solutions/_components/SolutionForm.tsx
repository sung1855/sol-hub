"use client";
// src/app/admin/solutions/_components/SolutionForm.tsx
// 솔루션 생성/편집 공통 폼 — create/edit 모드 통합
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { ThumbnailUploader } from "./ThumbnailUploader";

// ──────────────────────────────────────────
// 타입 정의
// ──────────────────────────────────────────
interface InitialValues {
  slug: string;
  title: string;
  summary: string;
  description: string | null;
  thumbnailUrl: string | null;
  externalUrl: string;
  tags: string[];
  published: boolean;
}

interface Props {
  mode: "create" | "edit";
  initial?: InitialValues;
  submitUrl: string;
  submitMethod: "POST" | "PATCH";
}

// 서버로 전송하는 페이로드 타입 (null 필드 포함)
interface FormPayload {
  slug?: string;
  title: string;
  summary: string;
  description: string | null;
  thumbnailUrl: string | null;
  externalUrl: string;
  tags: string[];
  published: boolean;
}

export function SolutionForm({ mode, initial, submitUrl, submitMethod }: Props) {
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
  const [externalUrl, setExternalUrl] = useState(initial?.externalUrl ?? "");
  // tags 배열을 콤마 구분 문자열로 관리
  const [tagsRaw, setTagsRaw] = useState(initial?.tags?.join(", ") ?? "");
  const [published, setPublished] = useState(initial?.published ?? true);

  // 에러 상태
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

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

    const payload: FormPayload = {
      title,
      summary,
      description: description || null,
      thumbnailUrl,
      externalUrl,
      tags,
      published,
    };

    // 생성 모드일 때만 slug 포함
    if (mode === "create") {
      payload.slug = slug;
    }

    try {
      const res = await fetch(submitUrl, {
        method: submitMethod,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        router.push("/admin/solutions");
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
          className="rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {formError}
        </div>
      )}

      {/* 슬러그 — 편집 모드에서는 readonly */}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="slug">슬러그</Label>
        <Input
          id="slug"
          name="slug"
          value={slug}
          onChange={(e) => setSlug(e.target.value)}
          disabled={mode === "edit"}
          readOnly={mode === "edit"}
          placeholder="my-project-slug"
          aria-describedby={fieldErrors.slug ? "slug-error" : undefined}
        />
        {mode === "edit" && (
          <p className="text-xs text-muted-foreground">
            슬러그는 생성 후 변경할 수 없습니다.
          </p>
        )}
        {fieldErrors.slug?.[0] && (
          <p id="slug-error" className="text-sm text-red-700">
            {fieldErrors.slug[0]}
          </p>
        )}
      </div>

      {/* 제목 */}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="title">제목</Label>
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
          <Label htmlFor="summary">요약</Label>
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

      {/* 상세 설명 */}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="description">상세 설명 (선택)</Label>
        <Textarea
          id="description"
          name="description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={10}
          maxLength={50000}
          placeholder="Markdown 형식으로 작성할 수 있습니다."
          aria-describedby={fieldErrors.description ? "description-error" : undefined}
        />
        {fieldErrors.description?.[0] && (
          <p id="description-error" className="text-sm text-red-700">
            {fieldErrors.description[0]}
          </p>
        )}
      </div>

      {/* 썸네일 업로드 위젯 */}
      <div className="flex flex-col gap-1.5">
        <Label>썸네일 이미지</Label>
        <ThumbnailUploader value={thumbnailUrl} onChange={setThumbnailUrl} />
        {fieldErrors.thumbnailUrl?.[0] && (
          <p className="text-sm text-red-700">{fieldErrors.thumbnailUrl[0]}</p>
        )}
      </div>

      {/* 외부 URL */}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="externalUrl">외부 프로젝트 URL</Label>
        <Input
          id="externalUrl"
          name="externalUrl"
          type="url"
          value={externalUrl}
          onChange={(e) => setExternalUrl(e.target.value)}
          required
          placeholder="https://example.com"
          aria-describedby={fieldErrors.externalUrl ? "externalUrl-error" : undefined}
        />
        {fieldErrors.externalUrl?.[0] && (
          <p id="externalUrl-error" className="text-sm text-red-700">
            {fieldErrors.externalUrl[0]}
          </p>
        )}
      </div>

      {/* 태그 */}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="tags">태그 (콤마 구분)</Label>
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
