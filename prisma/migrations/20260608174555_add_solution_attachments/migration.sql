-- CreateTable
CREATE TABLE "SolutionAttachment" (
    "id" TEXT NOT NULL,
    "solutionId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SolutionAttachment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SolutionAttachment_solutionId_sortOrder_idx" ON "SolutionAttachment"("solutionId", "sortOrder");

-- AddForeignKey
ALTER TABLE "SolutionAttachment" ADD CONSTRAINT "SolutionAttachment_solutionId_fkey" FOREIGN KEY ("solutionId") REFERENCES "Solution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

