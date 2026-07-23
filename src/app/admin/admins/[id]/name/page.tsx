// src/app/admin/admins/[id]/name/page.tsx
// 관리자 이름(표시용) 변경 페이지 — 서버 컴포넌트 (비밀번호 변경 페이지와 동일 카드 디자인)
import Link from "next/link";
import { User } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { NameChangeForm } from "../../_components/NameChangeForm";

// Next.js 16: params는 Promise
interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function NameChangePage({ params }: PageProps) {
  const { id } = await params;

  // 본인 또는 SUPERADMIN만 접근 — API와 일관 가드
  const session = await auth();
  if (!session?.user) redirect("/admin/login");
  const isSelf = session.user.id === id;
  const isSuperAdmin = session.user.role === "SUPERADMIN";
  if (!isSelf && !isSuperAdmin) redirect("/admin");

  // 대상 관리자 존재 확인 — 표시용 프로필(이름·직책·부서) 포함
  const admin = await prisma.adminUser.findUnique({
    where: { id },
    select: {
      id: true,
      email: true,
      name: true,
      department: true,
      position: true,
    },
  });

  if (!admin) {
    notFound();
  }

  // 이름 · 직책 · 부서 — 값이 있는 항목만, 없으면 이메일로 대체
  const profileLine =
    [admin.name, admin.position, admin.department].filter(Boolean).join(" · ") ||
    admin.email;

  return (
    <div className="max-w-lg mx-auto px-4 py-16">
      {/* 상단 네비게이션 — 본인이면 대시보드, 타인이면 관리자 목록 */}
      <div className="mb-4">
        <Link
          href={isSelf ? "/admin" : "/admin/admins"}
          className="text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          {isSelf ? "← 대시보드" : "← 관리자 목록"}
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-xl">
            <User size={18} className="text-indigo-500" aria-hidden="true" />
            이름 변경
          </CardTitle>
          <CardDescription>{profileLine}</CardDescription>
        </CardHeader>
        <CardContent>
          <NameChangeForm
            adminId={admin.id}
            initialName={admin.name}
            isSelf={isSelf}
          />
        </CardContent>
      </Card>
    </div>
  );
}
