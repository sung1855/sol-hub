// src/app/admin/admins/new/page.tsx
// 새 관리자 추가 페이지 — 서버 컴포넌트 (폼은 클라이언트)
import { redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/lib/auth";
import { AdminCreateForm } from "../_components/AdminCreateForm";

export default async function NewAdminPage() {
  const session = await auth();
  if (!session?.user) redirect("/admin/login");
  // SUPERADMIN만 접근 — API와 일관 가드
  if (session.user.role !== "SUPERADMIN") redirect("/admin");

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-12">
      {/* 상단 네비게이션 */}
      <div className="mb-6">
        <Link
          href="/admin/admins"
          className="text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          ← 관리자 목록
        </Link>
      </div>

      <h1 className="text-2xl font-bold text-foreground mb-8">
        새 관리자 추가
      </h1>

      <AdminCreateForm />
    </div>
  );
}
