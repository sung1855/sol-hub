"use client";
// src/app/admin/_components/SignOutButton.tsx
// 로그아웃 버튼 — 클라이언트 컴포넌트에서 signOut 호출
import { signOut } from "next-auth/react";
import { Button } from "@/components/ui/button";

export function SignOutButton() {
  return (
    <Button
      variant="outline"
      onClick={() => signOut({ callbackUrl: "/admin/login" })}
    >
      로그아웃
    </Button>
  );
}
