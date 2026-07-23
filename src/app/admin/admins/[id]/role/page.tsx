// src/app/admin/admins/[id]/role/page.tsx
// 역할 변경 페이지 — 서버 컴포넌트 (SUPERADMIN만 접근 허용)
import Link from "next/link";
import { Shield } from "lucide-react";
import { auth } from "@/lib/auth";
import { redirect, notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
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

  // 대상 관리자 조회 — 표시용 프로필(이름·직책·부서) 포함
  const target = await prisma.adminUser.findUnique({
    where: { id },
    select: {
      id: true,
      email: true,
      role: true,
      name: true,
      department: true,
      position: true,
    },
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

  // 이름 · 직책 · 부서 — 값이 있는 항목만, 없으면 이메일로 대체
  const profileLine =
    [target.name, target.position, target.department]
      .filter(Boolean)
      .join(" · ") || target.email;

  return (
    <div className="max-w-lg mx-auto px-4 py-16">
      {/* 상단 네비게이션 */}
      <div className="mb-4">
        <Link
          href="/admin/admins"
          className="text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          ← 관리자 목록
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-xl">
            <Shield size={18} className="text-indigo-500" aria-hidden="true" />
            역할 변경
          </CardTitle>
          <CardDescription>{profileLine}</CardDescription>
        </CardHeader>
        <CardContent>
          <RoleChangeForm
            id={target.id}
            currentRole={target.role as AdminRole}
            isLastSuperadmin={isLastSuperadmin}
          />
        </CardContent>
      </Card>
    </div>
  );
}
