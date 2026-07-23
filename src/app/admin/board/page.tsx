// src/app/admin/board/page.tsx
// 게시판 목록 — 서버 컴포넌트, Prisma 직접 조회. 전 스태프 열람.
// 검색(q)·유형 필터(type)·페이지네이션(page) 지원. 공지(NOTICE)는 상단 고정.
import Link from "next/link";
import { redirect } from "next/navigation";
import { Pin } from "lucide-react";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { canEditBoardPost } from "@/lib/authGuard";
import { parseListQuery, TABLE_PAGE_SIZE } from "@/lib/listQuery";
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
import { SearchBar } from "@/components/SearchBar";
import { Pagination } from "@/components/Pagination";
import { DeleteBoardButton } from "./_components/DeleteBoardButton";

export const dynamic = "force-dynamic";

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

const TYPE_TABS: { value: "ALL" | "NOTICE" | "GENERAL"; label: string }[] = [
  { value: "ALL", label: "전체" },
  { value: "NOTICE", label: "공지사항" },
  { value: "GENERAL", label: "일반 게시글" },
];

export default async function AdminBoardPage({ searchParams }: PageProps) {
  const session = await auth();
  if (!session?.user) {
    redirect("/admin/login");
  }

  const rawParams = await searchParams;
  const { q, page } = parseListQuery(rawParams);

  const typeParam = rawParams["type"];
  const type =
    typeParam === "NOTICE" || typeParam === "GENERAL" ? typeParam : null;

  const where: Prisma.BoardPostWhereInput = {
    ...(type ? { type } : {}),
    ...(q
      ? {
          OR: [
            { title: { contains: q, mode: "insensitive" } },
            { content: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  // 유형 미지정 시 공지 상단 고정 후 최신순. 유형 필터 시 최신순.
  const orderBy: Prisma.BoardPostOrderByWithRelationInput[] = type
    ? [{ createdAt: "desc" }]
    : [{ type: "asc" }, { createdAt: "desc" }];

  const [posts, total] = await prisma.$transaction([
    prisma.boardPost.findMany({
      where,
      orderBy,
      skip: (page - 1) * TABLE_PAGE_SIZE,
      take: TABLE_PAGE_SIZE,
      select: {
        id: true,
        type: true,
        title: true,
        createdAt: true,
        createdById: true,
        createdBy: { select: { name: true, email: true } },
        _count: { select: { comments: true } },
      },
    }),
    prisma.boardPost.count({ where }),
  ]);

  const pageCount = Math.max(1, Math.ceil(total / TABLE_PAGE_SIZE));

  const paginationQuery: Record<string, string> = {};
  if (q) paginationQuery.q = q;
  if (type) paginationQuery.type = type;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 py-12">
      <div className="mb-6">
        <Link
          href="/admin"
          className="text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          ← 관리 대시보드
        </Link>
      </div>

      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-foreground">게시판</h1>
        <Button asChild>
          <Link href="/admin/board/new">글쓰기</Link>
        </Button>
      </div>

      {/* 유형 탭 */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {TYPE_TABS.map((tab) => {
          const active =
            (tab.value === "ALL" && !type) || tab.value === type;
          const href =
            tab.value === "ALL"
              ? `/admin/board${q ? `?q=${encodeURIComponent(q)}` : ""}`
              : `/admin/board?type=${tab.value}${q ? `&q=${encodeURIComponent(q)}` : ""}`;
          return (
            <Link
              key={tab.value}
              href={href}
              className={
                active
                  ? "rounded-full bg-indigo-600 px-4 py-1.5 text-sm font-medium text-white"
                  : "rounded-full border border-slate-300 dark:border-slate-600 px-4 py-1.5 text-sm text-muted-foreground hover:bg-slate-50 dark:hover:bg-slate-800"
              }
            >
              {tab.label}
            </Link>
          );
        })}
      </div>

      {/* 검색바 */}
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <SearchBar initialQ={q} action="/admin/board" placeholder="제목·내용 검색..." />
      </div>

      {posts.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-4 py-24 text-center">
          <p className="text-muted-foreground">
            {q || type ? "검색 결과가 없습니다." : "등록된 글이 없습니다."}
          </p>
          {(q || type) && (
            <Link
              href="/admin/board"
              className="text-sm text-indigo-600 hover:underline"
            >
              필터 초기화
            </Link>
          )}
        </div>
      ) : (
        <>
          <div className="rounded-xl border border-slate-300 dark:border-slate-600 overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="bg-[#e1f0ff] dark:bg-slate-800 hover:bg-[#e1f0ff] dark:hover:bg-slate-800">
                <TableHead className="w-[90px] text-slate-700 dark:text-slate-200 font-semibold">유형</TableHead>
                <TableHead className="text-slate-700 dark:text-slate-200 font-semibold">제목</TableHead>
                <TableHead className="w-[140px] text-slate-700 dark:text-slate-200 font-semibold">작성자</TableHead>
                <TableHead className="w-[110px] text-slate-700 dark:text-slate-200 font-semibold">작성일</TableHead>
                <TableHead className="w-[150px] text-right text-slate-700 dark:text-slate-200 font-semibold">액션</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {posts.map((post) => {
                const editable = canEditBoardPost(session, post.createdById);
                const isNotice = post.type === "NOTICE";
                const author =
                  post.createdBy?.name?.trim() ||
                  post.createdBy?.email ||
                  "(삭제된 관리자)";
                return (
                  <TableRow
                    key={post.id}
                    className={
                      isNotice
                        ? "bg-indigo-50/70 dark:bg-indigo-950/20 hover:bg-indigo-50 dark:hover:bg-indigo-950/30"
                        : undefined
                    }
                  >
                    <TableCell>
                      {isNotice ? (
                        <Badge className="bg-indigo-600 text-white hover:bg-indigo-600 gap-1">
                          <Pin size={12} aria-hidden="true" />
                          공지
                        </Badge>
                      ) : (
                        <Badge variant="secondary">일반</Badge>
                      )}
                    </TableCell>
                    <TableCell className="font-medium text-foreground max-w-[320px] truncate">
                      <Link
                        href={`/admin/board/${post.id}`}
                        className="hover:underline"
                      >
                        {post.title}
                      </Link>
                      {post._count.comments > 0 && (
                        <span className="ml-2 text-xs text-muted-foreground">
                          [{post._count.comments}]
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm max-w-[140px] truncate">
                      {author}
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs">
                      {formatDate(post.createdAt)}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        {editable ? (
                          <Button variant="outline" size="sm" asChild>
                            <Link href={`/admin/board/${post.id}/edit`}>편집</Link>
                          </Button>
                        ) : (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled
                            title="작성자 또는 관리자만 편집할 수 있습니다."
                          >
                            편집
                          </Button>
                        )}
                        {editable && (
                          <DeleteBoardButton id={post.id} title={post.title} />
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          </div>

          <div className="mt-6">
            <Pagination
              page={page}
              pageCount={pageCount}
              baseUrl="/admin/board"
              query={paginationQuery}
            />
          </div>
        </>
      )}
    </div>
  );
}
