// next-auth.d.ts
// Session, User, JWT 타입에 role 필드 augment — AdminRole enum 반영 (ADR-0018)
import "next-auth";
import "next-auth/jwt";

// AdminRole enum과 동기화 — prisma enum 값을 문자열 유니온으로 선언
export type AdminRole = "SUPERADMIN" | "ADMIN" | "EDITOR";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      email: string;
      role: AdminRole;
      name?: string | null;
      image?: string | null;
    };
  }
  interface User {
    role: AdminRole;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    role?: AdminRole;
    sub?: string;
  }
}
