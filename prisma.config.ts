// prisma.config.ts
// Prisma 7 — datasource.url은 prisma.config.ts에서 관리
// (schema.prisma에서는 datasource 블록만 선언, url은 여기서 주입)
// PG adapter 배선은 런타임 PrismaClient 생성 시점(src/lib/db.ts, 추후 추가)에서 처리
import path from "node:path";
import type { PrismaConfig } from "prisma";

export default {
  schema: path.join("prisma", "schema.prisma"),
  datasource: {
    url: process.env.DATABASE_URL!,
  },
} satisfies PrismaConfig;
