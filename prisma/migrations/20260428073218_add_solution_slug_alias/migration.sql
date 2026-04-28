-- CreateTable
CREATE TABLE "SolutionSlugAlias" (
    "id" TEXT NOT NULL,
    "oldSlug" TEXT NOT NULL,
    "solutionId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SolutionSlugAlias_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SolutionSlugAlias_oldSlug_key" ON "SolutionSlugAlias"("oldSlug");

-- CreateIndex
CREATE INDEX "SolutionSlugAlias_solutionId_idx" ON "SolutionSlugAlias"("solutionId");

-- AddForeignKey
ALTER TABLE "SolutionSlugAlias" ADD CONSTRAINT "SolutionSlugAlias_solutionId_fkey" FOREIGN KEY ("solutionId") REFERENCES "Solution"("id") ON DELETE CASCADE ON UPDATE CASCADE;
