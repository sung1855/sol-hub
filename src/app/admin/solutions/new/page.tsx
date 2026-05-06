// src/app/admin/solutions/new/page.tsx
// 새 솔루션 등록 페이지 — 서버 컴포넌트 (폼 자체는 클라이언트)
import Link from "next/link";
import { prisma } from "@/lib/db";
import { SolutionForm } from "../_components/SolutionForm";

export default async function NewSolutionPage() {
  // 카테고리 목록 조회 — sortOrder asc, id/name만 선택
  const categories = await prisma.category.findMany({
    orderBy: { sortOrder: "asc" },
    select: { id: true, name: true },
  });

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

      <h1 className="text-2xl font-bold text-foreground mb-8">새 솔루션</h1>

      <SolutionForm
        mode="create"
        submitUrl="/api/solutions"
        submitMethod="POST"
        categories={categories}
      />
    </div>
  );
}
