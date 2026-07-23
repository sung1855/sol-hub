-- AlterTable
ALTER TABLE "SolutionComment" ADD COLUMN     "parentId" TEXT;

-- CreateIndex
CREATE INDEX "SolutionComment_parentId_idx" ON "SolutionComment"("parentId");

-- AddForeignKey
ALTER TABLE "SolutionComment" ADD CONSTRAINT "SolutionComment_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "SolutionComment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

