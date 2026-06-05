"use client";
// src/app/admin/_components/SignOutButton.tsx
// 로그아웃 버튼 — 클라이언트 컴포넌트에서 signOut 호출
import { signOut } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { withBase } from "@/lib/basePath";

export function SignOutButton() {
  return (
    <Button
      variant="outline"
      // NextAuth가 callbackUrl을 cookie에 저장 후 redirect — basePath 포함된 절대 path 필요.
      onClick={() => signOut({ callbackUrl: withBase("/admin/login") })}
    >
      로그아웃
    </Button>
  );
}
