// next-auth.d.ts
// Session, User, JWT 타입에 role 필드 augment — as any 캐스팅 최소화
import "next-auth";
import "next-auth/jwt";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      email: string;
      role: "admin";
      name?: string | null;
      image?: string | null;
    };
  }
  interface User {
    role: "admin";
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    role?: "admin";
    sub?: string;
  }
}
