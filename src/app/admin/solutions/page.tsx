// src/app/admin/solutions/page.tsx
// 솔루션 관리 목록 페이지 — 서버 컴포넌트, Prisma 직접 조회
import Link from "next/link";
import Image from "next/image";
import { prisma } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DeleteSolutionButton } from "./_components/DeleteSolutionButton";

// 항상 최신 목록을 서버에서 가져오도록 캐시 비활성화
export const dynamic = "force-dynamic";

// 날짜를 YYYY-MM-DD 형식으로 변환하는 헬퍼
function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export default async function AdminSolutionsPage() {
  // 관리자는 published 필터 없이 전체 조회
  const solutions = await prisma.solution.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      slug: true,
      title: true,
      thumbnailUrl: true,
      published: true,
      createdAt: true,
    },
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-12">
      {/* 헤더 영역 */}
      <div className="flex items-center justify-between mb-8">
        <h1 className="text-2xl font-bold text-foreground">솔루션 관리</h1>
        <Button asChild>
          <Link href="/admin/solutions/new">새 솔루션</Link>
        </Button>
      </div>

      {solutions.length === 0 ? (
        // 빈 상태
        <div className="flex flex-col items-center gap-4 py-24 text-center">
          <p className="text-muted-foreground">등록된 솔루션이 없습니다.</p>
          <Button asChild>
            <Link href="/admin/solutions/new">첫 솔루션 추가</Link>
          </Button>
        </div>
      ) : (
        // 솔루션 목록 테이블
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[60px]">썸네일</TableHead>
              <TableHead>제목</TableHead>
              <TableHead>슬러그</TableHead>
              <TableHead className="w-[80px]">공개</TableHead>
              <TableHead className="w-[120px]">생성일</TableHead>
              <TableHead className="w-[160px] text-right">액션</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {solutions.map((solution) => (
              <TableRow key={solution.id}>
                {/* 썸네일 미리보기 */}
                <TableCell>
                  {solution.thumbnailUrl ? (
                    <div className="relative w-10 h-10 rounded overflow-hidden border border-border bg-muted">
                      <Image
                        src={solution.thumbnailUrl}
                        alt={`${solution.title} 썸네일`}
                        fill
                        className="object-cover"
                        sizes="40px"
                      />
                    </div>
                  ) : (
                    <div
                      className="w-10 h-10 rounded border border-border bg-muted flex items-center justify-center"
                      aria-label="썸네일 없음"
                    >
                      <span className="text-xs text-muted-foreground">—</span>
                    </div>
                  )}
                </TableCell>

                {/* 제목 */}
                <TableCell className="font-medium text-foreground max-w-[200px] truncate">
                  {solution.title}
                </TableCell>

                {/* 슬러그 */}
                <TableCell className="text-muted-foreground font-mono text-xs">
                  {solution.slug}
                </TableCell>

                {/* 공개 여부 배지 */}
                <TableCell>
                  <Badge variant={solution.published ? "default" : "secondary"}>
                    {solution.published ? "Yes" : "No"}
                  </Badge>
                </TableCell>

                {/* 생성일 */}
                <TableCell className="text-muted-foreground text-xs">
                  {formatDate(solution.createdAt)}
                </TableCell>

                {/* 편집/삭제 액션 */}
                <TableCell className="text-right">
                  <div className="flex items-center justify-end gap-2">
                    <Button variant="outline" size="sm" asChild>
                      <Link href={`/admin/solutions/${solution.slug}/edit`}>
                        편집
                      </Link>
                    </Button>
                    <DeleteSolutionButton
                      slug={solution.slug}
                      title={solution.title}
                    />
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
