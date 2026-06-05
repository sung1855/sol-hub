// 솔루션 상세 페이지 (서버 컴포넌트)
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ChevronLeft, ExternalLink } from "lucide-react";
import { prisma } from "@/lib/db";
import { Badge } from "@/components/ui/badge";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import { SolutionGallery } from "@/components/SolutionGallery";
import { withBase } from "@/lib/basePath";

interface PageProps {
  // Next.js 16: params는 Promise 타입
  params: Promise<{ slug: string }>;
}

// 동적 메타데이터 생성
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const solution = await prisma.solution.findFirst({
    where: { slug, published: true },
    select: { title: true, summary: true },
  });

  if (!solution) {
    return { title: "sol-hub" };
  }

  return {
    title: `${solution.title} — sol-hub`,
    description: solution.summary,
  };
}

export default async function SolutionDetailPage({ params }: PageProps) {
  const { slug } = await params;

  // published 조건으로 미발행 항목 자동 제외, asset + links 함께 조회 (D3)
  const solution = await prisma.solution.findFirst({
    where: { slug, published: true },
    include: {
      assets: { orderBy: { sortOrder: "asc" } },
      links: { orderBy: { sortOrder: "asc" } },
    },
  });

  if (!solution) {
    // 직접 조회 실패 시 슬러그 alias 테이블에서 이전 슬러그 검색
    const alias = await prisma.solutionSlugAlias.findUnique({
      where: { oldSlug: slug },
      include: { solution: true },
    });
    // alias가 존재하고 해당 솔루션이 공개 상태면 새 슬러그로 308 리다이렉트
    if (alias && alias.solution.published) {
      redirect(`/solutions/${alias.solution.slug}`);
    }
    notFound();
  }

  const {
    title,
    summary,
    description,
    thumbnailUrl,
    tags,
    assets,
    links,
  } = solution;

  // BLOCK-2: DB 직접 삽입·레거시 데이터 등 검증 우회 대비 렌더 사이드 이중 방어
  // 각 링크 URL이 http/https가 아니면 '#'으로 대체 (javascript: 등 위험 스키마 차단)
  const safeLinks = links.map((link) => ({
    ...link,
    safeUrl:
      link.url.startsWith("https://") || link.url.startsWith("http://")
        ? link.url
        : "#",
  }));

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-8 py-12">
      {/* 목록으로 돌아가기 링크 */}
      <Link
        href="/"
        className="inline-flex items-center gap-1 text-sm text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-50 transition-colors mb-8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 rounded"
      >
        <ChevronLeft size={16} aria-hidden="true" />
        목록으로
      </Link>

      {/* 제목 */}
      <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-50 mb-4">{title}</h1>

      {/* 태그 배지 */}
      {tags.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-6">
          {tags.map((tag) => (
            <Badge key={tag} variant="secondary" className="rounded-full text-xs">
              {tag}
            </Badge>
          ))}
        </div>
      )}

      {/* 외부 이동 CTA 버튼 — DESIGN_SYSTEM §7.1, A11y */}
      {/* 첫 번째 링크: primary(filled), 나머지: outlined */}
      {/* 한 줄 그리드(최대 3열, 등간격) — 링크 개수만큼 컬럼.
          긴 레이블은 truncate(말줄임표) + title 속성으로 hover 시 전체 표시.
          gridTemplateColumns: repeat(N, minmax(0, 1fr)) — 동일 너비 보장 + 자식 축소 허용. */}
      {safeLinks.length > 0 && (
        <div className="mb-8">
          <div
            className="grid gap-3"
            style={{
              gridTemplateColumns: `repeat(${safeLinks.length}, minmax(0, 1fr))`,
            }}
          >
            {safeLinks.map((link, idx) => {
              const isPrimary = idx === 0;
              const cls = isPrimary
                ? "bg-indigo-600 text-white hover:bg-indigo-700"
                : "border border-indigo-600 text-indigo-600 dark:text-indigo-400 dark:border-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/30";
              return (
                <a
                  key={link.id}
                  href={link.safeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${title} ${link.label} (새 탭에서 열림)`}
                  title={link.label}
                  className={`inline-flex min-w-0 items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 min-h-[44px] ${cls}`}
                >
                  <span className="truncate">{link.label}</span>
                  <ExternalLink size={14} aria-hidden="true" className="shrink-0" />
                </a>
              );
            })}
          </div>
          {/* A11y 안내 텍스트 — 그리드 아래 별도 줄 */}
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            새 탭에서 열림
          </p>
        </div>
      )}

      {/* ── 본문 영역 — 각 섹션을 라벨 + 상단 구분선으로 분리 ── */}

      {/* 요약 + 썸네일 */}
      <section className="mt-10 pt-8 border-t border-slate-300 dark:border-slate-600">
        <h2 className="text-sm font-semibold text-slate-500 dark:text-slate-400 mb-3">
          요약
        </h2>
        <p className="text-base text-slate-700 dark:text-slate-300 leading-relaxed">
          {summary}
        </p>
        {thumbnailUrl && (
          <>
            <hr className="my-6 border-slate-300 dark:border-slate-600" />
            <div className="aspect-video overflow-hidden rounded-lg bg-slate-100 dark:bg-slate-800">
              <Image
                src={withBase(thumbnailUrl)}
                alt={`${title} 썸네일`}
                width={768}
                height={432}
                className="w-full h-full object-cover"
                priority
              />
            </div>
          </>
        )}
      </section>

      {/* 추가 스크린샷 갤러리 (D3) — assets 있을 때만 섹션 노출 */}
      {assets.length > 0 && (
        <section className="mt-10 pt-8 border-t border-slate-300 dark:border-slate-600">
          <h2 className="text-sm font-semibold text-slate-500 dark:text-slate-400 mb-4">
            스크린샷
          </h2>
          <SolutionGallery assets={assets} />
        </section>
      )}

      {/* 설명 본문 — ADR-0010: react-markdown + rehype-sanitize 기반 Markdown 렌더 */}
      {description && (
        <section className="mt-10 pt-8 border-t border-slate-300 dark:border-slate-600">
          <h2 className="text-sm font-semibold text-slate-500 dark:text-slate-400 mb-4">
            상세 설명
          </h2>
          <MarkdownRenderer source={description} />
        </section>
      )}
    </div>
  );
}
