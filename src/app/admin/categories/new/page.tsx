// src/app/admin/categories/new/page.tsx
// 새 카테고리 등록 페이지 — 서버 컴포넌트 (폼은 클라이언트)
import { redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/lib/auth";
import { CategoryForm } from "../_components/CategoryForm";

export default async function NewCategoryPage() {
  const session = await auth();

  // 미인증 또는 EDITOR 역할 접근 차단
  if (!session?.user) {
    redirect("/admin/login");
  }
  if (session.user.role === "EDITOR") {
    redirect("/admin");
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

      <h1 className="text-2xl font-bold text-foreground mb-8">새 카테고리</h1>

      <CategoryForm mode="create" />
    </div>
  );
}
