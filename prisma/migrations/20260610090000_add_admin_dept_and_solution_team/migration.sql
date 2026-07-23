-- AlterTable
ALTER TABLE "AdminUser" ADD COLUMN     "department" TEXT,
ADD COLUMN     "position" TEXT;

-- CreateTable
CREATE TABLE "SolutionTeamMember" (
    "id" TEXT NOT NULL,
    "solutionId" TEXT NOT NULL,
    "adminUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SolutionTeamMember_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SolutionTeamMember_solutionId_idx" ON "SolutionTeamMember"("solutionId");

-- CreateIndex
CREATE INDEX "SolutionTeamMember_adminUserId_idx" ON "SolutionTeamMember"("adminUserId");

-- CreateIndex
CREATE UNIQUE INDEX "SolutionTeamMember_solutionId_adminUserId_key" ON "SolutionTeamMember"("solutionId", "adminUserId");

-- AddForeignKey
ALTER TABLE "SolutionTeamMember" ADD CONSTRAINT "SolutionTeamMember_solutionId_fkey" FOREIGN KEY ("solutionId") REFERENCES "Solution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SolutionTeamMember" ADD CONSTRAINT "SolutionTeamMember_adminUserId_fkey" FOREIGN KEY ("adminUserId") REFERENCES "AdminUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

