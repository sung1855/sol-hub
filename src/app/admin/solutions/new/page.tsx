// src/app/admin/solutions/new/page.tsx
// 새 솔루션 등록 페이지 — v2 디자인 (카드형 2-column 레이아웃)
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { SolutionFormV2 } from "../_components/SolutionFormV2";

export default async function NewSolutionPage() {
  const session = await auth();
  if (!session?.user) redirect("/admin/login");

  const categories = await prisma.category.findMany({
    orderBy: { sortOrder: "asc" },
    select: { id: true, name: true },
  });

  return (
    <div className="max-w-[1600px] mx-auto px-4 sm:px-8 py-8">
      <SolutionFormV2
        mode="create"
        submitUrl="/api/solutions"
        submitMethod="POST"
        categories={categories}
      />
    </div>
  );
}
