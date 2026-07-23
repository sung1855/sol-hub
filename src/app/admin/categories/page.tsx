// src/app/admin/categories/page.tsx
// 카테고리 관리 목록 페이지 — 서버 컴포넌트
// EDITOR 역할 접근 차단: SUPERADMIN/ADMIN만 허용
import { redirect } from "next/navigation";
import Link from "next/link";
import { Prisma } from "@prisma/client";
import { auth } from "@/lib/auth";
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
import { DeleteCategoryButton } from "./_components/DeleteCategoryButton";

// 항상 최신 데이터 제공
export const dynamic = "force-dynamic";

// Next.js 16: searchParams는 Promise
interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function AdminCategoriesPage({ searchParams }: PageProps) {
  const session = await auth();

  // 미인증 또는 EDITOR 역할 접근 차단 — 미들웨어 우회 방어 (SECURITY_NOTES §2)
  if (!session?.user) {
    redirect("/admin/login");
  }
  if (session.user.role === "EDITOR") {
    redirect("/admin");
  }

  // 검색(q) + 페이지(page) 파싱 — 이름·슬러그 대상
  const { q, page } = parseListQuery(await searchParams);
  const where: Prisma.CategoryWhereInput = q
    ? {
        OR: [
          { name: { contains: q, mode: "insensitive" } },
          { slug: { contains: q, mode: "insensitive" } },
        ],
      }
    : {};

  // 카테고리 목록 + 각 카테고리의 솔루션 수 + 전체 건수
  const [categories, total] = await prisma.$transaction([
    prisma.category.findMany({
      where,
      orderBy: { sortOrder: "asc" },
      include: { _count: { select: { solutions: true } } },
      skip: (page - 1) * TABLE_PAGE_SIZE,
      take: TABLE_PAGE_SIZE,
    }),
    prisma.category.count({ where }),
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
        <div>
          <h1 className="text-2xl font-bold text-foreground">카테고리 관리</h1>
          <p className="text-sm text-muted-foreground mt-1">
            프로젝트 분류 카테고리를 관리합니다.
          </p>
        </div>
        <Button asChild>
          <Link href="/admin/categories/new">새 카테고리</Link>
        </Button>
      </div>

      {/* 검색바 — 이름·슬러그 */}
      <div className="mb-4">
        <SearchBar
          initialQ={q}
          action="/admin/categories"
          placeholder="이름·슬러그 검색..."
          ariaLabel="카테고리 검색"
        />
      </div>

      {categories.length === 0 ? (
        // 빈 상태 — 검색 결과 없음 / 등록 없음 구분
        <div className="flex flex-col items-center gap-4 py-24 text-center">
          <p className="text-muted-foreground">
            {q ? "검색 결과가 없습니다." : "등록된 카테고리가 없습니다."}
          </p>
          {!q && (
            <Button asChild>
              <Link href="/admin/categories/new">첫 카테고리 추가</Link>
            </Button>
          )}
        </div>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>이름</TableHead>
              <TableHead>슬러그</TableHead>
              <TableHead className="w-[100px]">정렬 순서</TableHead>
              <TableHead className="w-[100px]">프로젝트 수</TableHead>
              <TableHead className="w-[160px] text-right">액션</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {categories.map((cat) => (
              <TableRow key={cat.id}>
                {/* 이름 */}
                <TableCell className="font-medium text-foreground">
                  {cat.name}
                </TableCell>

                {/* 슬러그 */}
                <TableCell className="text-muted-foreground font-mono text-xs">
                  {cat.slug}
                </TableCell>

                {/* 정렬 순서 */}
                <TableCell className="text-muted-foreground text-sm">
                  {cat.sortOrder}
                </TableCell>

                {/* 솔루션 수 */}
                <TableCell className="text-muted-foreground text-sm">
                  {cat._count.solutions}건
                </TableCell>

                {/* 편집/삭제 액션 */}
                <TableCell className="text-right">
                  <div className="flex items-center justify-end gap-2">
                    <Button variant="outline" size="sm" asChild>
                      <Link href={`/admin/categories/${cat.slug}/edit`}>
                        편집
                      </Link>
                    </Button>
                    <DeleteCategoryButton
                      slug={cat.slug}
                      name={cat.name}
                      solutionCount={cat._count.solutions}
                    />
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      {/* 페이지네이션 — 검색어(q) 보존 */}
      <div className="mt-6">
        <Pagination
          page={page}
          pageCount={pageCount}
          baseUrl="/admin/categories"
          query={q ? { q } : {}}
        />
      </div>
    </div>
  );
}
