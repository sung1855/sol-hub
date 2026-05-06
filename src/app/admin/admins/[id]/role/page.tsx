// src/app/admin/admins/[id]/role/page.tsx
// 역할 변경 페이지 — 서버 컴포넌트 (SUPERADMIN만 접근 허용)
import Link from "next/link";
import { auth } from "@/lib/auth";
import { redirect, notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { RoleChangeForm } from "./_components/RoleChangeForm";
import type { AdminRole } from "@/../next-auth";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function AdminRolePage({ params }: Props) {
  const session = await auth();

  // SUPERADMIN만 접근 허용
  if (!session?.user || session.user.role !== "SUPERADMIN") {
    redirect("/admin/admins");
  }

  const { id } = await params;

  // 대상 관리자 조회
  const target = await prisma.adminUser.findUnique({
    where: { id },
    select: { id: true, email: true, role: true },
  });
  if (!target) notFound();

  // 자기 자신 역할 변경 불가
  if (session.user.id === id) {
    redirect("/admin/admins");
  }

  // SUPERADMIN 총 수 — 마지막 SUPERADMIN 강등 차단용
  const superadminCount = await prisma.adminUser.count({
    where: { role: "SUPERADMIN" },
  });
  const isLastSuperadmin = target.role === "SUPERADMIN" && superadminCount <= 1;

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

      <h1 className="text-2xl font-bold text-foreground mb-2">역할 변경</h1>
      <p className="text-muted-foreground mb-8">
        <strong>{target.email}</strong>의 역할을 변경합니다.
      </p>

      <RoleChangeForm
        id={target.id}
        currentRole={target.role as AdminRole}
        isLastSuperadmin={isLastSuperadmin}
      />
    </div>
  );
}
