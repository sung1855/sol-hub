// src/app/admin/admins/page.tsx
// 관리자 계정 목록 페이지 — 서버 컴포넌트, Prisma 직접 조회
// 미들웨어가 인증을 보장하지만 defense-in-depth로 auth() 재확인
import Link from "next/link";
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DeleteAdminButton } from "./_components/DeleteAdminButton";

// 항상 최신 목록을 서버에서 가져오도록 캐시 비활성화
export const dynamic = "force-dynamic";

// 날짜를 YYYY-MM-DD 형식으로 변환하는 헬퍼
function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export default async function AdminUsersPage() {
  const session = await auth();

  // 미들웨어 우회 방어 (SECURITY_NOTES §2)
  if (!session?.user || session.user.role !== "admin") {
    redirect("/admin/login");
  }

  // passwordHash는 절대 select 안 함 (SECURITY_NOTES §7.2)
  const admins = await prisma.adminUser.findMany({
    select: { id: true, email: true, createdAt: true },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-12">
      {/* 헤더 영역 */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-foreground">관리자 계정</h1>
        <Button asChild>
          <Link href="/admin/admins/new">새 관리자 추가</Link>
        </Button>
      </div>

      {/* 상단 네비게이션 */}
      <div className="mb-6">
        <Link
          href="/admin"
          className="text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          ← 관리자 대시보드
        </Link>
      </div>

      {admins.length === 0 ? (
        // 빈 상태 (시드 admin이 있어 사실상 발생 안 함)
        <div className="flex flex-col items-center gap-4 py-24 text-center">
          <p className="text-muted-foreground">등록된 관리자가 없습니다.</p>
        </div>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>이메일</TableHead>
              <TableHead className="w-[140px]">생성일</TableHead>
              <TableHead className="w-[200px] text-right">액션</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {admins.map((admin) => {
              // 현재 로그인한 사용자 본인 여부 판단
              const isSelf = session.user.id === admin.id;

              return (
                <TableRow key={admin.id}>
                  {/* 이메일 + 본인 표시 */}
                  <TableCell className="font-medium text-foreground">
                    <span>{admin.email}</span>
                    {isSelf && (
                      <span className="ml-2 text-xs text-muted-foreground">
                        (나)
                      </span>
                    )}
                  </TableCell>

                  {/* 생성일 */}
                  <TableCell className="text-muted-foreground text-xs">
                    {formatDate(admin.createdAt)}
                  </TableCell>

                  {/* 액션: 비밀번호 변경 링크 + 삭제 버튼 */}
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-2">
                      <Button variant="outline" size="sm" asChild>
                        <Link href={`/admin/admins/${admin.id}/password`}>
                          비밀번호 변경
                        </Link>
                      </Button>
                      <DeleteAdminButton
                        id={admin.id}
                        email={admin.email}
                        isSelf={isSelf}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
