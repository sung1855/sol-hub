// src/app/admin/solutions/[slug]/edit/page.tsx
// 솔루션 편집 페이지 — v2 디자인 (카드형 2-column 레이아웃 + AssetManagerV2)
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { canEditSolution, hasRole } from "@/lib/authGuard";
import { SolutionFormV2 } from "../../_components/SolutionFormV2";
import { AssetManagerV2 } from "../../_components/AssetManagerV2";
import { AttachmentManagerV2 } from "../../_components/AttachmentManagerV2";
import { TeamManagerV2 } from "../../_components/TeamManagerV2";

interface Props {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ created?: string }>;
}

export default async function EditSolutionPage({ params, searchParams }: Props) {
  const [{ slug }, { created }] = await Promise.all([params, searchParams]);
  const justCreated = created === "1";

  const [session, solution, categories] = await Promise.all([
    auth(),
    prisma.solution.findUnique({
      where: { slug },
      include: {
        assets: { orderBy: { sortOrder: "asc" } },
        links: { orderBy: { sortOrder: "asc" } },
        attachments: { orderBy: { sortOrder: "asc" } },
        // 담당 팀원 — 편집 권한 판정 + 팀 관리 UI 초기값
        team: {
          orderBy: { createdAt: "asc" },
          include: {
            adminUser: {
              select: { id: true, name: true, email: true, department: true, position: true },
            },
          },
        },
      },
    }),
    prisma.category.findMany({
      orderBy: { sortOrder: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  if (!solution) notFound();
  const teamMemberIds = solution.team.map((t) => t.adminUserId);
  if (!canEditSolution(session, solution.createdById, teamMemberIds))
    redirect("/admin/solutions");
  // 팀 구성 변경(추가/삭제)은 등록자 본인 또는 SUPERADMIN/ADMIN만 (팀원은 불가)
  const canManageTeam =
    solution.createdById === session?.user?.id ||
    hasRole(session, "SUPERADMIN", "ADMIN");

  return (
    <div className="max-w-[1600px] mx-auto px-4 sm:px-8 py-8">
      {justCreated && (
        <div
          role="status"
          className="mb-6 rounded-md border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-300"
        >
          프로젝트가 등록되었습니다. 아래 <strong>추가 스크린샷</strong> 영역에서 이미지를 더
          등록할 수 있습니다.
        </div>
      )}

      <SolutionFormV2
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
          links: solution.links.map((l) => ({ label: l.label, url: l.url })),
        }}
        submitUrl={`/api/solutions/${slug}`}
        submitMethod="PATCH"
        categories={categories}
        sidebarExtra={
          <>
            <AttachmentManagerV2
              solutionSlug={slug}
              initialAttachments={solution.attachments.map((a) => ({
                id: a.id,
                url: a.url,
                filename: a.filename,
                mime: a.mime,
                size: a.size,
                sortOrder: a.sortOrder,
              }))}
            />
            <TeamManagerV2
              solutionSlug={slug}
              canManage={canManageTeam}
              initialMembers={solution.team.map((t) => ({
                id: t.id,
                adminUser: {
                  id: t.adminUser.id,
                  name: t.adminUser.name,
                  email: t.adminUser.email,
                  department: t.adminUser.department,
                  position: t.adminUser.position,
                },
              }))}
            />
          </>
        }
      >
        <AssetManagerV2
          solutionSlug={slug}
          initialAssets={solution.assets.map((a) => ({
            id: a.id,
            url: a.url,
            caption: a.caption,
            sortOrder: a.sortOrder,
          }))}
        />
      </SolutionFormV2>
    </div>
  );
}
