// src/app/admin/page.tsx
// 관리자 대시보드 랜딩 — 서버 컴포넌트
// 미들웨어가 이미 인증을 보장하지만, 서버에서도 auth() 재확인 (defense-in-depth)
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { redirect } from "next/navigation";
import Link from "next/link";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SignOutButton } from "./_components/SignOutButton";

export default async function AdminPage() {
  const session = await auth();

  // 미들웨어를 우회한 경우 재확인 (SECURITY_NOTES §2 defense-in-depth)
  // AdminRole enum: SUPERADMIN / ADMIN / EDITOR 모두 대시보드 접근 허용
  if (!session?.user) {
    redirect("/admin/login");
  }

  // 현재 로그인 사용자의 프로필(이름·부서·직책) — 세션엔 없어 DB에서 조회
  const me = await prisma.adminUser.findUnique({
    where: { id: session.user.id },
    select: { name: true, department: true, position: true },
  });
  // 이름 · 직책 · 부서 — 값이 있는 항목만 표시
  const profileLine =
    [me?.name, me?.position, me?.department].filter(Boolean).join(" · ") ||
    "이름·부서·직책 정보가 없습니다.";

  return (
    <div className="max-w-2xl mx-auto py-12 px-4">
      <h1 className="text-2xl font-bold text-foreground mb-2">
        2026 솔리데오 AX 해커톤 관리
      </h1>
      <p className="text-muted-foreground mb-8">
        해커톤 출품작 콘텐츠를 관리합니다.
      </p>

      {/* 솔루션 관리 카드 */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="text-base">프로젝트 관리</CardTitle>
          <CardDescription>
            등록된 프로젝트를 추가/편집/삭제합니다.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild>
            <Link href="/admin/solutions">프로젝트 목록 보기</Link>
          </Button>
        </CardContent>
      </Card>

      {/* 게시판 카드 — 전 역할 노출 */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="text-base">게시판</CardTitle>
          <CardDescription>
            공지사항과 일반 게시글을 작성·열람합니다.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild variant="outline">
            <Link href="/admin/board">게시판 보기</Link>
          </Button>
        </CardContent>
      </Card>

      {/* 카테고리 관리 카드 — EDITOR에게는 표시 안 함 */}
      {session.user.role !== "EDITOR" && (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="text-base">카테고리</CardTitle>
            <CardDescription>
              프로젝트 분류 카테고리를 추가/편집/삭제합니다.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline">
              <Link href="/admin/categories">카테고리 목록 보기</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {/* 관리자 계정 관리 카드 — SUPERADMIN만 표시 */}
      {session.user.role === "SUPERADMIN" && (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="text-base">관리자 계정</CardTitle>
            <CardDescription>
              관리자 계정을 추가하거나 비밀번호를 변경합니다.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline">
              <Link href="/admin/admins">관리자 목록 보기</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {/* 로그인된 사용자 정보 카드 */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="text-base">로그인 정보</CardTitle>
          <CardDescription>{profileLine}</CardDescription>
        </CardHeader>
        <CardContent className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-foreground">
              {session.user.email}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              역할: {session.user.role}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href={`/admin/admins/${session.user.id}/password`}>
                비밀번호 변경
              </Link>
            </Button>
            <SignOutButton />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
