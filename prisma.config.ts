// prisma.config.ts
// Prisma 7 — datasource.url은 prisma.config.ts에서 관리
// (schema.prisma에서는 datasource 블록만 선언, url은 여기서 주입)
// PG adapter 배선은 런타임 PrismaClient 생성 시점(src/lib/db.ts)에서 처리
import path from "node:path";
import type { PrismaConfig } from "prisma";

export default {
  schema: path.join("prisma", "schema.prisma"),
  migrations: {
    // Prisma 7 방식: package.json prisma.seed 대신 prisma.config.ts에 등록
    seed: "dotenv -e .env.local -- tsx prisma/seed.ts",
  },
  datasource: {
    url: process.env.DATABASE_URL!,
  },
} satisfies PrismaConfig;
