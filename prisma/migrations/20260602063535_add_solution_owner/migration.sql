-- AlterTable
ALTER TABLE "Solution" ADD COLUMN     "createdById" TEXT;

-- CreateIndex
CREATE INDEX "Solution_createdById_idx" ON "Solution"("createdById");

-- AddForeignKey
ALTER TABLE "Solution" ADD CONSTRAINT "Solution_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "AdminUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;
