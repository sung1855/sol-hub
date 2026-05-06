-- CreateTable
CREATE TABLE "SolutionAsset" (
    "id" TEXT NOT NULL,
    "solutionId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "caption" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SolutionAsset_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SolutionAsset_solutionId_sortOrder_idx" ON "SolutionAsset"("solutionId", "sortOrder");

-- AddForeignKey
ALTER TABLE "SolutionAsset" ADD CONSTRAINT "SolutionAsset_solutionId_fkey" FOREIGN KEY ("solutionId") REFERENCES "Solution"("id") ON DELETE CASCADE ON UPDATE CASCADE;
