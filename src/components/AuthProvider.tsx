"use client";
// src/components/AuthProvider.tsx
// next-auth/react의 signIn/signOut/useSession이 client 측에서 만드는 fetch URL의
// basePath를 SessionProvider 컨텍스트로 주입. 서브패스 배포 환경에서 필수.
// (없으면 signIn이 default "/api/auth/..."로 fetch → 404 → /api/auth/error redirect)
import { SessionProvider } from "next-auth/react";
import { BASE_PATH } from "@/lib/basePath";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider basePath={`${BASE_PATH}/api/auth`}>
      {children}
    </SessionProvider>
  );
}
