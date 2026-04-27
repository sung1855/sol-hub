"use client";
// src/app/admin/login/page.tsx
// 관리자 로그인 폼 — shadcn Card, Tailwind v4 + new-york/slate 토큰
// RootLayout 그대로 사용 (헤더/푸터 유지)
import { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";

// useSearchParams는 Suspense 경계 안에서만 허용됨
function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawCallbackUrl = searchParams.get("callbackUrl") ?? "/admin";
  // 오픈 리다이렉트 차단 — 상대 경로(/로 시작)만 허용, protocol-relative(//)도 차단
  const callbackUrl =
    rawCallbackUrl.startsWith("/") && !rawCallbackUrl.startsWith("//")
      ? rawCallbackUrl
      : "/admin";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // NextAuth가 미들웨어 리다이렉트 후 붙이는 error 쿼리 파라미터 처리
  const urlError = searchParams.get("error");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const result = await signIn("credentials", {
        email,
        password,
        redirect: false,
      });

      if (result?.error) {
        // NextAuth가 반환하는 에러는 일반화된 메시지만 표시 (내부 에러 노출 금지)
        setError("이메일 또는 비밀번호가 올바르지 않습니다.");
      } else {
        // 로그인 성공 — callbackUrl 또는 관리자 대시보드로 이동
        router.push(callbackUrl);
        router.refresh();
      }
    } catch {
      setError("이메일 또는 비밀번호가 올바르지 않습니다.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-sm mx-auto py-16 px-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">관리자 로그인</CardTitle>
          <CardDescription>
            sol-hub 관리자 계정으로 로그인하세요.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="email"
                className="text-sm font-medium text-foreground"
              >
                이메일
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50"
                placeholder="admin@example.com"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="password"
                className="text-sm font-medium text-foreground"
              >
                비밀번호
              </label>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50"
                placeholder="비밀번호를 입력하세요"
              />
            </div>

            {/* 에러 메시지 — URL error 파라미터 또는 로그인 실패 결과 */}
            {(error ?? urlError) && (
              <p role="alert" className="text-sm text-destructive">
                이메일 또는 비밀번호가 올바르지 않습니다.
              </p>
            )}

            <Button type="submit" disabled={loading} className="w-full">
              {loading ? "로그인 중..." : "로그인"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

// 페이지 컴포넌트 — useSearchParams를 위한 Suspense 래핑
export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-sm mx-auto py-16 px-4 text-center text-muted-foreground">
          로딩 중...
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
