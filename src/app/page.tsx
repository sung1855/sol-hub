// 홈 페이지 — 솔루션 카드 그리드 (서버 컴포넌트)
import { Inbox } from "lucide-react";
import { prisma } from "@/lib/db";
import { SolutionCard } from "@/components/SolutionCard";

// M1: 매 요청마다 최신 데이터 제공 — 캐싱 전략은 별도 ADR로 결정
export const dynamic = "force-dynamic";

export default async function Home() {
  // published 된 솔루션만 최신순 조회
  const solutions = await prisma.solution.findMany({
    where: { published: true },
    orderBy: { createdAt: "desc" },
    select: {
      slug: true,
      title: true,
      summary: true,
      thumbnailUrl: true,
      tags: true,
    },
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-12">
      {/* 히어로 섹션 */}
      <div className="mb-10">
        <h1 className="text-3xl font-bold text-slate-900">솔루션</h1>
        <p className="mt-2 text-base text-slate-500">
          다양한 웹 프로젝트 솔루션을 한 자리에서 확인하세요.
        </p>
      </div>

      {/* 빈 상태 */}
      {solutions.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 border border-dashed border-slate-300 rounded-lg bg-slate-50">
          <Inbox size={48} className="text-slate-300 mb-4" aria-hidden="true" />
          <p className="text-base text-slate-500">표시할 솔루션이 없습니다.</p>
          <p className="mt-1 text-sm text-slate-400">
            관리자 페이지에서 첫 솔루션을 추가해보세요.
          </p>
        </div>
      ) : (
        /* 카드 그리드 — DESIGN_SYSTEM §4.3 반응형 */
        <ul
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6"
          aria-label="솔루션 목록"
        >
          {solutions.map((solution) => (
            <li key={solution.slug}>
              <SolutionCard solution={solution} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
