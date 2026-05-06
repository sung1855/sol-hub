// src/app/admin/categories/[slug]/edit/page.tsx
// 카테고리 편집 페이지 — 서버 컴포넌트 (폼은 클라이언트)
// Next.js 16에서 params는 Promise 타입
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { CategoryForm } from "../../_components/CategoryForm";

interface Props {
  params: Promise<{ slug: string }>;
}

export default async function EditCategoryPage({ params }: Props) {
  const session = await auth();

  // 미인증 또는 EDITOR 역할 접근 차단
  if (!session?.user) {
    redirect("/admin/login");
  }
  if (session.user.role === "EDITOR") {
    redirect("/admin");
  }

  // Next.js 16: params를 await로 해제
  const { slug } = await params;

  // 편집 대상 카테고리 조회
  const category = await prisma.category.findUnique({
    where: { slug },
  });

  if (!category) {
    notFound();
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-12">
      {/* 뒤로 가기 링크 */}
      <div className="mb-6">
        <Link
          href="/admin/categories"
          className="text-sm text-muted-foreground hover:text-foreground transition-colors"
          aria-label="카테고리 목록으로 돌아가기"
        >
          ← 카테고리 목록
        </Link>
      </div>

      <h1 className="text-2xl font-bold text-foreground mb-8">
        카테고리 편집: {category.name}
      </h1>

      <CategoryForm
        mode="edit"
        initial={{
          slug: category.slug,
          name: category.name,
          sortOrder: category.sortOrder,
        }}
      />
    </div>
  );
}
