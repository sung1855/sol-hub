// src/app/admin/page.tsx
// 관리자 대시보드 랜딩 — 서버 컴포넌트
// 미들웨어가 이미 인증을 보장하지만, 서버에서도 auth() 재확인 (defense-in-depth)
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { SignOutButton } from "./_components/SignOutButton";

export default async function AdminPage() {
  const session = await auth();

  // 미들웨어를 우회한 경우 재확인 (SECURITY_NOTES §2 defense-in-depth)
  if (!session?.user || session.user.role !== "admin") {
    redirect("/admin/login");
  }

  return (
    <div className="max-w-2xl mx-auto py-12 px-4">
      <h1 className="text-2xl font-bold text-foreground mb-2">
        관리자 대시보드
      </h1>
      <p className="text-muted-foreground mb-8">
        sol-hub 솔루션 콘텐츠를 관리합니다. Solution CRUD는 다음 슬라이스에서
        추가됩니다.
      </p>

      {/* 로그인된 사용자 정보 카드 */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="text-base">로그인 정보</CardTitle>
          <CardDescription>현재 세션의 관리자 계정입니다.</CardDescription>
        </CardHeader>
        <CardContent className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-foreground">
              {session.user.email}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              역할: {session.user.role}
            </p>
          </div>
          <SignOutButton />
        </CardContent>
      </Card>
    </div>
  );
}
