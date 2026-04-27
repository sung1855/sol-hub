// src/lib/db.ts
// PrismaClient 싱글턴 — Next.js dev HMR로 인한 다중 인스턴스 방지
// PG driver adapter를 사용해 Prisma 자체 엔진 대신 node-postgres로 쿼리
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

// PG 드라이버 어댑터 생성 (pg.PoolConfig 형태로 연결 문자열 전달)
const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
});

// globalThis를 통해 개발 서버 HMR 사이클마다 새 인스턴스가 생기는 것을 방지
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ?? new PrismaClient({ adapter });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
