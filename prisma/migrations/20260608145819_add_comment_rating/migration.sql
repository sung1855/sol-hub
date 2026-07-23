-- CreateTable
CREATE TABLE "SolutionRating" (
    "id" TEXT NOT NULL,
    "solutionId" TEXT NOT NULL,
    "adminUserId" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SolutionRating_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SolutionComment" (
    "id" TEXT NOT NULL,
    "solutionId" TEXT NOT NULL,
    "adminUserId" TEXT,
    "content" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SolutionComment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SolutionRating_solutionId_idx" ON "SolutionRating"("solutionId");

-- CreateIndex
CREATE UNIQUE INDEX "SolutionRating_solutionId_adminUserId_key" ON "SolutionRating"("solutionId", "adminUserId");

-- CreateIndex
CREATE INDEX "SolutionComment_solutionId_createdAt_idx" ON "SolutionComment"("solutionId", "createdAt");

-- AddForeignKey
ALTER TABLE "SolutionRating" ADD CONSTRAINT "SolutionRating_solutionId_fkey" FOREIGN KEY ("solutionId") REFERENCES "Solution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SolutionRating" ADD CONSTRAINT "SolutionRating_adminUserId_fkey" FOREIGN KEY ("adminUserId") REFERENCES "AdminUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SolutionComment" ADD CONSTRAINT "SolutionComment_solutionId_fkey" FOREIGN KEY ("solutionId") REFERENCES "Solution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SolutionComment" ADD CONSTRAINT "SolutionComment_adminUserId_fkey" FOREIGN KEY ("adminUserId") REFERENCES "AdminUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

