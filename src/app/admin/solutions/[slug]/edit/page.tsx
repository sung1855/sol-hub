// src/app/admin/solutions/[slug]/edit/page.tsx
// 솔루션 편집 페이지 — 서버 컴포넌트 (폼 자체는 클라이언트)
// Next.js 16에서 params는 Promise 타입
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { canEditSolution } from "@/lib/authGuard";
import { SolutionForm } from "../../_components/SolutionForm";
import { AssetManager } from "../../_components/AssetManager";


interface Props {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ created?: string }>;
}

export default async function EditSolutionPage({ params, searchParams }: Props) {
  // Next.js 16: params/searchParams 모두 await 필요
  const [{ slug }, { created }] = await Promise.all([params, searchParams]);
  const justCreated = created === "1";

  // 세션 및 편집 대상 솔루션(asset 포함)과 카테고리 목록을 병렬 조회
  const [session, solution, categories] = await Promise.all([
    auth(),
    prisma.solution.findUnique({
      where: { slug },
      include: {
        assets: { orderBy: { sortOrder: "asc" } },
        // links 포함 — 편집 폼의 초기값으로 사용
        links: { orderBy: { sortOrder: "asc" } },
      },
    }),
    prisma.category.findMany({
      orderBy: { sortOrder: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  if (!solution) {
    notFound();
  }

  // EDITOR 소유 검사 — 직접 URL 접근 시에도 차단
  if (!canEditSolution(session, solution.createdById)) {
    redirect("/admin/solutions");
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-12">
      {/* 뒤로 가기 링크 */}
      <div className="mb-6">
        <Link
          href="/admin/solutions"
          className="text-sm text-muted-foreground hover:text-foreground transition-colors"
          aria-label="솔루션 목록으로 돌아가기"
        >
          ← 솔루션 목록
        </Link>
      </div>

      <h1 className="text-2xl font-bold text-foreground mb-8">
        솔루션 편집: {solution.title}
      </h1>

      {/* 생성 직후 진입 시 — 추가 스크린샷 등록 안내 (SolutionForm가 ?created=1 쿼리로 진입 표시) */}
      {justCreated && (
        <div
          role="status"
          className="mb-8 rounded-md border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-300"
        >
          솔루션이 등록되었습니다. 아래 <strong>추가 스크린샷</strong> 영역에서 이미지를
          더 등록할 수 있습니다.
        </div>
      )}

      {/* 솔루션 기본 정보 폼 — AssetManager를 폼 액션(저장/취소) 위에 nested 배치 */}
      <SolutionForm
        mode="edit"
        initial={{
          slug: solution.slug,
          title: solution.title,
          summary: solution.summary,
          description: solution.description,
          thumbnailUrl: solution.thumbnailUrl,
          tags: solution.tags,
          published: solution.published,
          categoryId: solution.categoryId,
          // links: 편집 폼 초기값으로 전달 (sortOrder asc 정렬)
          links: solution.links.map((l) => ({ label: l.label, url: l.url })),
        }}
        submitUrl={`/api/solutions/${slug}`}
        submitMethod="PATCH"
        categories={categories}
      >
        {/* 구분선 + 추가 스크린샷 관리 (D3) — edit 모드에서만 노출 */}
        <hr className="my-6 border-border" />
        <AssetManager
          solutionSlug={slug}
          initialAssets={solution.assets.map((a) => ({
            id: a.id,
            url: a.url,
            caption: a.caption,
            sortOrder: a.sortOrder,
          }))}
        />
      </SolutionForm>
    </div>
  );
}
