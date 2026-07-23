// src/app/admin/admins/page.tsx
// 관리자 계정 목록 페이지 — 서버 컴포넌트, Prisma 직접 조회
// 미들웨어가 인증을 보장하지만 defense-in-depth로 auth() 재확인
import Link from "next/link";
import { Prisma } from "@prisma/client";
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { parseListQuery, TABLE_PAGE_SIZE } from "@/lib/listQuery";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { SearchBar } from "@/components/SearchBar";
import { Pagination } from "@/components/Pagination";
import { DeleteAdminButton } from "./_components/DeleteAdminButton";
import type { AdminRole } from "@/../next-auth";

// 항상 최신 목록을 서버에서 가져오도록 캐시 비활성화
export const dynamic = "force-dynamic";

// Next.js 16: searchParams는 Promise
interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

// 날짜를 YYYY-MM-DD 형식으로 변환하는 헬퍼
function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

// role을 사람이 읽기 쉬운 한국어 레이블로 변환
function roleLabel(role: AdminRole): string {
  switch (role) {
    case "SUPERADMIN": return "슈퍼 관리자";
    case "ADMIN": return "관리자";
    case "EDITOR": return "편집자";
  }
}

export default async function AdminUsersPage({ searchParams }: PageProps) {
  const session = await auth();

  // 미들웨어 우회 방어 (SECURITY_NOTES §2)
  if (!session?.user) {
    redirect("/admin/login");
  }

  const currentRole = session.user.role as AdminRole;
  const isSuperAdmin = currentRole === "SUPERADMIN";

  // SUPERADMIN 외에는 대시보드로 redirect — 메뉴/페이지/API 일관 가드
  if (!isSuperAdmin) {
    redirect("/admin");
  }

  // 검색(q) + 페이지(page) 파싱 — 이메일·이름·부서·직책 대상
  const { q, page } = parseListQuery(await searchParams);
  const where: Prisma.AdminUserWhereInput = q
    ? {
        OR: [
          { email: { contains: q, mode: "insensitive" } },
          { name: { contains: q, mode: "insensitive" } },
          { department: { contains: q, mode: "insensitive" } },
          { position: { contains: q, mode: "insensitive" } },
        ],
      }
    : {};

  // passwordHash는 절대 select 안 함 (SECURITY_NOTES §7.2)
  // superadminCount는 검색과 무관하게 전체 기준 — 마지막 SUPERADMIN 판단 정확성 보장
  const [admins, total, superadminCount] = await prisma.$transaction([
    prisma.adminUser.findMany({
      where,
      select: { id: true, email: true, name: true, role: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * TABLE_PAGE_SIZE,
      take: TABLE_PAGE_SIZE,
    }),
    prisma.adminUser.count({ where }),
    prisma.adminUser.count({ where: { role: "SUPERADMIN" } }),
  ]);
  const pageCount = Math.max(1, Math.ceil(total / TABLE_PAGE_SIZE));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-12">
      {/* 상단 네비게이션 — 관리자 대시보드로 */}
      <div className="mb-6">
        <Link
          href="/admin"
          className="text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          ← 관리 대시보드
        </Link>
      </div>

      {/* 헤더 영역 */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-foreground">관리자 계정</h1>
        {/* 새 관리자 추가 버튼 — SUPERADMIN만 표시 */}
        {isSuperAdmin && (
          <Button asChild>
            <Link href="/admin/admins/new">새 관리자 추가</Link>
          </Button>
        )}
      </div>

      {/* 검색바 — 이메일·이름·부서·직책 */}
      <div className="mb-4">
        <SearchBar
          initialQ={q}
          action="/admin/admins"
          placeholder="이메일·이름·부서·직책 검색..."
          ariaLabel="관리자 검색"
        />
      </div>

      {admins.length === 0 ? (
        // 빈 상태 — 검색 결과 없음 / 등록 없음 구분
        <div className="flex flex-col items-center gap-4 py-24 text-center">
          <p className="text-muted-foreground">
            {q ? "검색 결과가 없습니다." : "등록된 관리자가 없습니다."}
          </p>
        </div>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>이메일</TableHead>
              <TableHead className="w-[160px]">이름</TableHead>
              <TableHead className="w-[120px]">역할</TableHead>
              <TableHead className="w-[140px]">생성일</TableHead>
              <TableHead className="w-[360px] text-right">액션</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {admins.map((admin) => {
              // 현재 로그인한 사용자 본인 여부 판단
              const isSelf = session.user.id === admin.id;
              // 이 admin이 마지막 SUPERADMIN인지 — 강등/삭제 불가
              const isLastSuperadmin =
                admin.role === "SUPERADMIN" && superadminCount <= 1;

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

                  {/* 이름 — 없으면 — 표시 */}
                  <TableCell className="text-foreground">
                    {admin.name?.trim() ? (
                      <span>{admin.name}</span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>

                  {/* 역할 배지 */}
                  <TableCell>
                    <span
                      className={
                        admin.role === "SUPERADMIN"
                          ? "text-xs font-semibold text-indigo-600 dark:text-indigo-400"
                          : admin.role === "ADMIN"
                          ? "text-xs font-medium text-foreground"
                          : "text-xs text-muted-foreground"
                      }
                    >
                      {roleLabel(admin.role as AdminRole)}
                    </span>
                  </TableCell>

                  {/* 생성일 */}
                  <TableCell className="text-muted-foreground text-xs">
                    {formatDate(admin.createdAt)}
                  </TableCell>

                  {/* 액션: 비밀번호 변경 + 역할 변경(SUPERADMIN만) + 삭제(SUPERADMIN만) */}
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-2">
                      {/* 이름 변경 — 본인은 항상 가능, 타인은 SUPERADMIN만 */}
                      {(isSelf || isSuperAdmin) && (
                        <Button variant="outline" size="sm" asChild>
                          <Link href={`/admin/admins/${admin.id}/name`}>
                            이름 변경
                          </Link>
                        </Button>
                      )}

                      {/* 비밀번호 변경 — 본인은 항상 가능, 타인은 SUPERADMIN만 */}
                      {(isSelf || isSuperAdmin) && (
                        <Button variant="outline" size="sm" asChild>
                          <Link href={`/admin/admins/${admin.id}/password`}>
                            비밀번호 변경
                          </Link>
                        </Button>
                      )}

                      {/* 역할 변경 — SUPERADMIN만, 마지막 SUPERADMIN은 자신에게 비활성 */}
                      {isSuperAdmin && (
                        <Button
                          variant="outline"
                          size="sm"
                          asChild={!isSelf && !isLastSuperadmin}
                          disabled={isSelf || isLastSuperadmin}
                          title={
                            isSelf
                              ? "자기 자신의 역할은 변경할 수 없습니다."
                              : isLastSuperadmin
                              ? "마지막 SUPERADMIN은 강등할 수 없습니다."
                              : undefined
                          }
                        >
                          {isSelf || isLastSuperadmin ? (
                            <span>역할 변경</span>
                          ) : (
                            <Link href={`/admin/admins/${admin.id}/role`}>
                              역할 변경
                            </Link>
                          )}
                        </Button>
                      )}

                      {/* 삭제 — SUPERADMIN만 */}
                      {isSuperAdmin && (
                        <DeleteAdminButton
                          id={admin.id}
                          email={admin.email}
                          isSelf={isSelf}
                          isLastSuperadmin={isLastSuperadmin}
                        />
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}

      {/* 페이지네이션 — 검색어(q) 보존 */}
      <div className="mt-6">
        <Pagination
          page={page}
          pageCount={pageCount}
          baseUrl="/admin/admins"
          query={q ? { q } : {}}
        />
      </div>
    </div>
  );
}
