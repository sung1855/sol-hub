// src/app/api/auth/[...nextauth]/route.ts
// NextAuth v5 핸들러 — handlers 객체를 auth.ts 에서 import 해서 재 export
import { handlers } from "@/lib/auth";

export const { GET, POST } = handlers;
