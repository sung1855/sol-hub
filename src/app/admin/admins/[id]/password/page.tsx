// src/app/admin/admins/[id]/password/page.tsx
// 관리자 비밀번호 변경 페이지 — 서버 컴포넌트
import Link from "next/link";
import { Lock, AlertCircle } from "lucide-react";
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
import { PasswordChangeForm } from "../../_components/PasswordChangeForm";

// Next.js 16: params·searchParams는 Promise
interface PageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ mustChange?: string }>;
}

export default async function PasswordChangePage({
  params,
  searchParams,
}: PageProps) {
  const { id } = await params;
  const { mustChange } = await searchParams;
  // 초기 비밀번호 강제 변경 진입 여부
  const isMustChange = mustChange === "1";

  // 본인 또는 SUPERADMIN만 접근 — API와 일관 가드
  const session = await auth();
  if (!session?.user) redirect("/admin/login");
  const isSelf = session.user.id === id;
  const isSuperAdmin = session.user.role === "SUPERADMIN";
  if (!isSelf && !isSuperAdmin) redirect("/admin");

  // 대상 관리자 존재 확인 — passwordHash select 안 함. 표시용 프로필(이름·직책·부서) 포함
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
            <Lock size={18} className="text-indigo-500" aria-hidden="true" />
            비밀번호 변경
          </CardTitle>
          <CardDescription>{profileLine}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          {/* 초기 비밀번호 강제 변경 안내 */}
          {isMustChange && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-sm text-amber-800 dark:text-amber-300"
            >
              <AlertCircle
                size={16}
                className="mt-0.5 shrink-0"
                aria-hidden="true"
              />
              <span className="break-keep leading-relaxed">
                <strong>초기 비밀번호</strong>를 사용 중입니다. 비밀번호를 변경해주세요.
              </span>
            </div>
          )}

          <PasswordChangeForm adminId={admin.id} isSelf={isSelf} />
        </CardContent>
      </Card>
    </div>
  );
}
