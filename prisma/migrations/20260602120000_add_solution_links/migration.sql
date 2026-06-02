-- SolutionLink 테이블 생성 — externalUrl 단일 컬럼을 복수 링크로 일반화
CREATE TABLE "SolutionLink" (
    "id" TEXT NOT NULL,
    "solutionId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SolutionLink_pkey" PRIMARY KEY ("id")
);

-- 인덱스 생성 (solutionId + sortOrder 복합)
CREATE INDEX "SolutionLink_solutionId_sortOrder_idx" ON "SolutionLink"("solutionId", "sortOrder");

-- 외래키 제약 추가 — 솔루션 삭제 시 cascade 정리
ALTER TABLE "SolutionLink" ADD CONSTRAINT "SolutionLink_solutionId_fkey" FOREIGN KEY ("solutionId") REFERENCES "Solution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 기존 externalUrl 데이터를 SolutionLink 행으로 backfill
-- label="프로젝트 열기", sortOrder=0으로 마이그레이션
INSERT INTO "SolutionLink" (id, "solutionId", label, url, "sortOrder", "createdAt")
SELECT
    'sl_' || substr(md5(random()::text || id), 1, 22),
    id,
    '프로젝트 열기',
    "externalUrl",
    0,
    NOW()
FROM "Solution"
WHERE "externalUrl" IS NOT NULL AND "externalUrl" != '';

-- externalUrl 컬럼 삭제 — links로 일원화 완료
ALTER TABLE "Solution" DROP COLUMN "externalUrl";
