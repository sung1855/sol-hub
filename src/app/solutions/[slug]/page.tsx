// 솔루션 상세 페이지 (서버 컴포넌트) — 카드형 2단 레이아웃 (구 v2 레이아웃 채택).
// 데이터/동작: ADR-0020(평점·댓글), ADR-0021(첨부파일).
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  ChevronRight,
  Pencil,
  FileText,
  Images,
  Users,
  Star,
  MessageSquare,
  Globe,
  MonitorPlay,
  Code2,
  Info,
  ExternalLink,
  ArrowUpRight,
  Paperclip,
  Download,
  FileArchive,
  FileImage,
  File as FileIcon,
} from "lucide-react";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { hasRole, canEditSolution } from "@/lib/authGuard";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import { SolutionGallery } from "@/components/SolutionGallery";
import { ReviewSection } from "@/components/ReviewSection";
import { type CommentItem } from "@/components/CommentSection";
import { COMMENTS_PAGE_SIZE } from "@/lib/comments";
import { getYouTubeId } from "@/lib/markdownMedia";
import { colorFor, initialsFrom } from "@/lib/cardPlaceholder";
import { formatBytes } from "@/lib/formatBytes";
import { withBase } from "@/lib/basePath";

// 첨부 MIME → 파일 아이콘
function attachmentIcon(mime: string) {
  if (mime === "application/pdf") return FileText;
  if (mime === "application/zip") return FileArchive;
  if (mime.startsWith("image/")) return FileImage;
  if (mime.includes("officedocument")) return FileText;
  return FileIcon;
}

// 바로가기 링크 유형별 아이콘·색상 (사이트=인디고, YouTube=빨강, GitHub=다크)
// Tailwind JIT가 인식하도록 클래스는 완전한 리터럴 문자열로 둔다.
function linkStyle(url: string) {
  // 호스트명 파싱 — 정규식 오탐 방지
  let host = "";
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    host = "";
  }
  if (getYouTubeId(url)) {
    return {
      Icon: MonitorPlay,
      badge: "bg-red-100 text-red-600 dark:bg-red-950/40 dark:text-red-400",
      anchor:
        "hover:border-red-400 hover:bg-red-50/50 dark:hover:border-red-500 dark:hover:bg-red-950/20",
      label: "group-hover:text-red-600 dark:group-hover:text-red-400",
      arrow: "group-hover:text-red-500",
    };
  }
  if (host === "github.com" || host.endsWith(".github.com")) {
    return {
      Icon: Code2,
      // GitHub 브랜드 느낌의 다크 배지 — 인디고 기본과 명확히 구분
      badge: "bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900",
      anchor:
        "hover:border-slate-500 hover:bg-slate-50 dark:hover:border-slate-400 dark:hover:bg-slate-800/40",
      label: "group-hover:text-slate-900 dark:group-hover:text-white",
      arrow: "group-hover:text-slate-700 dark:group-hover:text-slate-200",
    };
  }
  return {
    Icon: Globe,
    badge: "bg-indigo-100 text-indigo-600 dark:bg-indigo-950/40 dark:text-indigo-400",
    anchor:
      "hover:border-indigo-500 hover:bg-indigo-50/50 dark:hover:border-indigo-500 dark:hover:bg-indigo-950/20",
    label: "group-hover:text-indigo-600 dark:group-hover:text-indigo-400",
    arrow: "group-hover:text-indigo-600",
  };
}

// 카드 스타일 토큰 — 관리자 v2 폼(SolutionFormV2)과 동일
const cardCls =
  "bg-card rounded-xl border border-slate-300 dark:border-slate-600 shadow-md overflow-hidden";
const cardHeaderCls =
  "px-6 py-4 border-b border-slate-300 dark:border-slate-600 bg-[#e1f0ff] dark:bg-slate-800";
const cardTitleCls =
  "text-lg font-bold flex items-center gap-2 text-slate-900 dark:text-slate-100";

// 댓글 행(답글 포함) → 클라이언트 CommentItem 직렬화 (재귀)
type CommentRow = {
  id: string;
  content: string;
  createdAt: Date;
  adminUser: {
    id: string;
    email: string;
    name: string | null;
    position: string | null;
    department: string | null;
  } | null;
  replies?: CommentRow[];
};
function serializeComment(c: CommentRow): CommentItem {
  return {
    id: c.id,
    content: c.content,
    createdAt: c.createdAt.toISOString(),
    author: c.adminUser
      ? {
          id: c.adminUser.id,
          email: c.adminUser.email,
          name: c.adminUser.name,
          position: c.adminUser.position,
          department: c.adminUser.department,
        }
      : null,
    replies: (c.replies ?? []).map(serializeComment),
  };
}

// Date → "YYYY. MM. DD"
function fmtDate(d: Date): string {
  return d.toISOString().slice(0, 10).replace(/-/g, ". ");
}

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const solution = await prisma.solution.findFirst({
    where: { slug, published: true },
    select: { title: true, summary: true },
  });
  if (!solution) return { title: "2026 솔리데오 AX 해커톤" };
  return {
    title: `${solution.title} — 2026 솔리데오 AX 해커톤`,
    description: solution.summary,
  };
}

export default async function SolutionDetailPage({ params }: PageProps) {
  const { slug } = await params;

  const solution = await prisma.solution.findFirst({
    where: { slug, published: true },
    include: {
      assets: { orderBy: { sortOrder: "asc" } },
      links: { orderBy: { sortOrder: "asc" } },
      attachments: { orderBy: { sortOrder: "asc" } },
      category: { select: { name: true, slug: true } },
      // 담당 팀 — 이름·직책·부서만 노출 (이메일 등 비공개)
      team: {
        orderBy: { createdAt: "asc" },
        include: {
          adminUser: { select: { name: true, department: true, position: true } },
        },
      },
    },
  });

  if (!solution) {
    const alias = await prisma.solutionSlugAlias.findUnique({
      where: { oldSlug: slug },
      include: { solution: true },
    });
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
    attachments,
    category,
    team,
    createdAt,
    updatedAt,
  } = solution;

  // 세션 — 관리자만 평점·댓글 작성 가능 (ADR-0020)
  const session = await auth();
  const isAdmin = hasRole(session, "SUPERADMIN", "ADMIN", "EDITOR");
  const isModerator = hasRole(session, "SUPERADMIN", "ADMIN");
  const currentUserId = session?.user?.id ?? null;

  // 편집 버튼 노출 — 등록자/관리자뿐 아니라 담당 팀원도 편집 가능
  const teamMemberIds = team.map((t) => t.adminUserId);
  const canEdit = canEditSolution(session, solution.createdById, teamMemberIds);

  const [ratingAgg, ratingDist, myRating, commentRows, commentTotal, topLevelTotal] =
    await Promise.all([
      prisma.solutionRating.aggregate({
        where: { solutionId: solution.id },
        _avg: { score: true },
        _count: true,
      }),
      // 점수별 분포 (5~1점 막대)
      prisma.solutionRating.groupBy({
        by: ["score"],
        where: { solutionId: solution.id },
        _count: true,
      }),
      currentUserId
        ? prisma.solutionRating.findUnique({
            where: {
              solutionId_adminUserId: {
                solutionId: solution.id,
                adminUserId: currentUserId,
              },
            },
            select: { score: true },
          })
        : Promise.resolve(null),
      prisma.solutionComment.findMany({
        where: { solutionId: solution.id, parentId: null },
        orderBy: { createdAt: "desc" },
        take: COMMENTS_PAGE_SIZE,
        select: {
          id: true,
          content: true,
          createdAt: true,
          adminUser: {
            select: {
              id: true,
              email: true,
              name: true,
              position: true,
              department: true,
            },
          },
          replies: {
            orderBy: { createdAt: "asc" },
            select: {
              id: true,
              content: true,
              createdAt: true,
              adminUser: {
            select: {
              id: true,
              email: true,
              name: true,
              position: true,
              department: true,
            },
          },
            },
          },
        },
      }),
      prisma.solutionComment.count({ where: { solutionId: solution.id } }),
      prisma.solutionComment.count({
        where: { solutionId: solution.id, parentId: null },
      }),
    ]);

  const averageRating = ratingAgg._avg.score ?? 0;
  const ratingCount = ratingAgg._count;
  const initialComments = commentRows.map(serializeComment);

  // 점수별 분포 — index 0=1점 … index 4=5점
  const distribution = [1, 2, 3, 4, 5].map(
    (s) => ratingDist.find((g) => g.score === s)?._count ?? 0
  );

  // 링크 URL 가드 (BLOCK-2)
  const safeLinks = links.map((link) => ({
    ...link,
    safeUrl:
      link.url.startsWith("https://") || link.url.startsWith("http://")
        ? link.url
        : "#",
  }));

  return (
    <div className="mx-auto max-w-[1200px] px-4 sm:px-6 py-8">
      {/* 브레드크럼 + (관리자) 편집 */}
      <div className="mb-6 flex items-center justify-between gap-4">
        <nav className="flex min-w-0 items-center gap-1.5 text-sm font-medium text-slate-500 dark:text-slate-400">
          <Link href="/" className="shrink-0 hover:text-slate-900 dark:hover:text-slate-200">
            프로젝트 목록
          </Link>
          {category && (
            <>
              <ChevronRight size={14} aria-hidden="true" className="shrink-0" />
              <Link
                href={`/?category=${category.slug}`}
                className="shrink-0 hover:text-slate-900 dark:hover:text-slate-200"
              >
                {category.name}
              </Link>
            </>
          )}
          <ChevronRight size={14} aria-hidden="true" className="shrink-0" />
          <span className="truncate text-slate-900 dark:text-slate-200">{title}</span>
        </nav>
        {/* 편집 — 등록자/관리자/담당 팀원에게 노출 */}
        {canEdit && (
          <Link
            href={`/admin/solutions/${slug}/edit`}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm shadow-indigo-500/30 transition-colors hover:bg-indigo-700"
          >
            <Pencil size={14} aria-hidden="true" /> 편집
          </Link>
        )}
      </div>

      {/* 히어로 카드 */}
      <div className={`${cardCls} mb-8`}>
        <div className="flex flex-col items-start gap-8 p-8 md:flex-row">
          {/* 등록/편집 썸네일과 동일한 16:9 비율 — 16:9 이미지는 잘림 없이 표시 */}
          <div className="aspect-video w-full shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-card dark:border-slate-700 md:w-80">
            {thumbnailUrl ? (
              <Image
                src={withBase(thumbnailUrl)}
                alt={`${title} 썸네일`}
                width={480}
                height={270}
                className="h-full w-full object-cover"
                priority
              />
            ) : (
              <div
                className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${colorFor(slug)} text-3xl font-bold text-white`}
                aria-hidden="true"
              >
                {initialsFrom(title)}
              </div>
            )}
          </div>

          <div className="flex-1 space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              {category && (
                <span className="rounded-md border border-indigo-100 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-600 dark:border-indigo-900/50 dark:bg-indigo-950/40 dark:text-indigo-400">
                  {category.name}
                </span>
              )}
              <a
                href="#reviews"
                className="flex items-center gap-1 rounded text-sm font-medium text-amber-500 transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
                aria-label="평가 영역으로 이동"
              >
                <Star size={16} className="fill-amber-400 text-amber-400" aria-hidden="true" />
                {ratingCount > 0 ? (
                  <>
                    {averageRating.toFixed(1)}{" "}
                    <span className="font-normal text-slate-400">({ratingCount})</span>
                  </>
                ) : (
                  <span className="font-normal text-slate-400">평가하기</span>
                )}
              </a>
              {/* 댓글 수 — 클릭 시 하단 댓글 영역으로 스크롤 */}
              <a
                href="#comments"
                className="flex items-center gap-1 rounded text-sm font-medium text-slate-500 transition-colors hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 dark:text-slate-400 dark:hover:text-slate-200"
                aria-label="댓글 영역으로 이동"
              >
                <MessageSquare size={16} aria-hidden="true" />
                {commentTotal}
              </a>
            </div>
            <div>
              <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-50">{title}</h1>
              <p className="mt-2 text-lg leading-relaxed text-slate-600 dark:text-slate-300">
                {summary}
              </p>
            </div>
            {tags.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full bg-slate-100 px-3 py-1 text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 2단 그리드 */}
      <div className="grid grid-cols-1 items-start gap-8 xl:grid-cols-12">
        {/* 본문 */}
        <div className="space-y-8 xl:col-span-8">
          {/* 솔루션 소개 */}
          {description && (
            <section className={cardCls}>
              <div className={cardHeaderCls}>
                <h2 className={cardTitleCls}>
                  <FileText size={18} className="text-indigo-500" aria-hidden="true" /> 프로젝트 소개
                </h2>
              </div>
              <div className="p-6">
                {/* max-w-none — 넓은 카드 폭을 채우도록 prose 기본 65ch 제한 해제 */}
                <MarkdownRenderer source={description} className="max-w-none" />
              </div>
            </section>
          )}

          {/* 스크린샷 */}
          {assets.length > 0 && (
            <section className={cardCls}>
              <div className={cardHeaderCls}>
                <h2 className={cardTitleCls}>
                  <Images size={18} className="text-indigo-500" aria-hidden="true" /> 스크린샷
                </h2>
              </div>
              <div className="p-6">
                <SolutionGallery assets={assets} />
              </div>
            </section>
          )}

          {/* 평가 및 리뷰 — 평점/댓글 작성 시 표시 항목이 즉시 라이브 갱신 */}
          <ReviewSection
            slug={slug}
            initialAverage={averageRating}
            initialCount={ratingCount}
            initialDistribution={distribution}
            initialMyScore={myRating?.score ?? null}
            initialComments={initialComments}
            initialCommentTotal={commentTotal}
            topLevelTotal={topLevelTotal}
            isAdmin={isAdmin}
            currentUserId={currentUserId}
            isModerator={isModerator}
          />
        </div>

        {/* 사이드바 */}
        <div className="space-y-6 xl:col-span-4 xl:sticky xl:top-20">
          {/* 바로가기 */}
          <div className={cardCls}>
            <div className={cardHeaderCls}>
              <h2 className={cardTitleCls}>
                <ExternalLink size={18} className="text-indigo-500" aria-hidden="true" /> 바로가기
              </h2>
            </div>
            <div className="space-y-3 p-6">
              {safeLinks.length === 0 ? (
                <p className="text-base text-slate-400 dark:text-slate-500">
                  등록된 링크가 없습니다.
                </p>
              ) : (
                safeLinks.map((link) => {
                  const s = linkStyle(link.url);
                  const Icon = s.Icon;
                  let host = "";
                  try {
                    host = new URL(link.safeUrl).hostname.replace(/^www\./, "");
                  } catch {
                    host = "";
                  }
                  return (
                    <a
                      key={link.id}
                      href={link.safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={link.label}
                      className={`group flex items-center justify-between gap-2 rounded-lg border border-slate-300 p-3 transition-all dark:border-slate-600 ${s.anchor}`}
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded ${s.badge}`}
                        >
                          <Icon size={18} aria-hidden="true" />
                        </span>
                        <span className="min-w-0">
                          <span
                            className={`block truncate text-base font-semibold text-slate-800 dark:text-slate-200 ${s.label}`}
                          >
                            {link.label}
                          </span>
                          {host && (
                            <span className="block max-w-[160px] truncate text-sm text-slate-500 dark:text-slate-400">
                              {host}
                            </span>
                          )}
                        </span>
                      </span>
                      <ArrowUpRight
                        size={18}
                        aria-hidden="true"
                        className={`shrink-0 text-slate-400 ${s.arrow}`}
                      />
                    </a>
                  );
                })
              )}
            </div>
          </div>

          {/* 담당 팀 — 이름·직책·부서만 노출 */}
          {team.length > 0 && (
            <div className={cardCls}>
              <div className={cardHeaderCls}>
                <h2 className={cardTitleCls}>
                  <Users size={18} className="text-indigo-500" aria-hidden="true" /> 팀원
                </h2>
              </div>
              <div className="space-y-2 p-6">
                {team.map((m) => {
                  const meta = [m.adminUser.position, m.adminUser.department]
                    .filter(Boolean)
                    .join(" · ");
                  const initials =
                    (m.adminUser.name ?? "")
                      .replace(/[^A-Za-z0-9가-힣]/g, "")
                      .slice(-2)
                      .toUpperCase() || "??";
                  return (
                    <div
                      key={m.id}
                      className="flex items-center gap-3 rounded-lg border border-slate-300 p-3 dark:border-slate-600"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-600 dark:bg-indigo-950/40 dark:text-indigo-300">
                        {initials}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-base font-semibold text-slate-800 dark:text-slate-200">
                          {m.adminUser.name ?? "(이름 없음)"}
                        </span>
                        {meta && (
                          <span className="block truncate text-sm text-slate-500 dark:text-slate-400">
                            {meta}
                          </span>
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 첨부파일 (ADR-0021) — 다운로드 */}
          {attachments.length > 0 && (
            <div className={cardCls}>
              <div className={cardHeaderCls}>
                <h2 className={cardTitleCls}>
                  <Paperclip size={18} className="text-indigo-500" aria-hidden="true" /> 첨부파일
                </h2>
              </div>
              <div className="space-y-2 p-6">
                {attachments.map((att) => {
                  const Icon = attachmentIcon(att.mime);
                  // PDF는 새 탭에서 브라우저 뷰어로 즉시 표시(inline), 그 외는 다운로드
                  const isPdf = att.mime === "application/pdf";
                  return (
                    <a
                      key={att.id}
                      href={`/api/solutions/${slug}/attachments/${att.id}/download`}
                      target={isPdf ? "_blank" : undefined}
                      rel={isPdf ? "noopener noreferrer" : undefined}
                      className="group flex items-center gap-3 rounded-lg border border-slate-300 p-3 transition-all hover:border-indigo-500 hover:bg-indigo-50/50 dark:border-slate-600 dark:hover:border-indigo-500 dark:hover:bg-indigo-950/20"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded bg-indigo-100 text-indigo-600 dark:bg-indigo-950/40 dark:text-indigo-400">
                        <Icon size={18} aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-base font-semibold text-slate-800 group-hover:text-indigo-600 dark:text-slate-200">
                          {att.filename}
                        </span>
                        <span className="block text-sm text-slate-500 dark:text-slate-400">
                          {formatBytes(att.size)}
                        </span>
                      </span>
                      <Download
                        size={16}
                        aria-hidden="true"
                        className="shrink-0 text-slate-400 group-hover:text-indigo-600"
                      />
                    </a>
                  );
                })}
              </div>
            </div>
          )}

          {/* 부가 정보 */}
          <div className={cardCls}>
            <div className={cardHeaderCls}>
              <h2 className={cardTitleCls}>
                <Info size={18} className="text-indigo-500" aria-hidden="true" /> 부가 정보
              </h2>
            </div>
            <div className="p-6">
              <ul className="space-y-4 text-sm">
                {category && (
                  <li className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">카테고리</span>
                    <span className="font-medium text-slate-900 dark:text-slate-100">
                      {category.name}
                    </span>
                  </li>
                )}
                <li className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">등록일</span>
                  <span className="font-medium text-slate-900 dark:text-slate-100">
                    {fmtDate(createdAt)}
                  </span>
                </li>
                <li className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">최근 업데이트</span>
                  <span className="font-medium text-slate-900 dark:text-slate-100">
                    {fmtDate(updatedAt)}
                  </span>
                </li>
                <li className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">공개 상태</span>
                  <span className="rounded bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400">
                    공개됨
                  </span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
