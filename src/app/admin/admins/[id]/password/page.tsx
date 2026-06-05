// src/app/admin/admins/[id]/password/page.tsx
// 관리자 비밀번호 변경 페이지 — 서버 컴포넌트
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PasswordChangeForm } from "../../_components/PasswordChangeForm";

// Next.js 16: params는 Promise
interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function PasswordChangePage({ params }: PageProps) {
  const { id } = await params;

  // 본인 또는 SUPERADMIN만 접근 — API와 일관 가드
  const session = await auth();
  if (!session?.user) redirect("/admin/login");
  const isSelf = session.user.id === id;
  const isSuperAdmin = session.user.role === "SUPERADMIN";
  if (!isSelf && !isSuperAdmin) redirect("/admin");

  // 대상 관리자 존재 확인 — passwordHash select 안 함
  const admin = await prisma.adminUser.findUnique({
    where: { id },
    select: { id: true, email: true },
  });

  if (!admin) {
    notFound();
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-12">
      {/* 상단 네비게이션 — 본인이면 대시보드, 타인이면 관리자 목록 */}
      <div className="mb-6">
        <Link
          href={isSelf ? "/admin" : "/admin/admins"}
          className="text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          {isSelf ? "← 대시보드" : "← 관리자 목록"}
        </Link>
      </div>

      <h1 className="text-2xl font-bold text-foreground mb-8">
        비밀번호 변경: {admin.email}
      </h1>

      <PasswordChangeForm adminId={admin.id} isSelf={isSelf} />
    </div>
  );
}
