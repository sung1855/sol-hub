-- CreateEnum
CREATE TYPE "BoardType" AS ENUM ('NOTICE', 'GENERAL');

-- CreateTable
CREATE TABLE "BoardPost" (
    "id" TEXT NOT NULL,
    "type" "BoardType" NOT NULL DEFAULT 'GENERAL',
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BoardPost_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BoardComment" (
    "id" TEXT NOT NULL,
    "boardPostId" TEXT NOT NULL,
    "adminUserId" TEXT,
    "content" TEXT NOT NULL,
    "parentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BoardComment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BoardAttachment" (
    "id" TEXT NOT NULL,
    "boardPostId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BoardAttachment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BoardPost_type_createdAt_idx" ON "BoardPost"("type", "createdAt");

-- CreateIndex
CREATE INDEX "BoardPost_createdAt_idx" ON "BoardPost"("createdAt");

-- CreateIndex
CREATE INDEX "BoardPost_createdById_idx" ON "BoardPost"("createdById");

-- CreateIndex
CREATE INDEX "BoardComment_boardPostId_createdAt_idx" ON "BoardComment"("boardPostId", "createdAt");

-- CreateIndex
CREATE INDEX "BoardComment_parentId_idx" ON "BoardComment"("parentId");

-- CreateIndex
CREATE INDEX "BoardAttachment_boardPostId_sortOrder_idx" ON "BoardAttachment"("boardPostId", "sortOrder");

-- AddForeignKey
ALTER TABLE "BoardPost" ADD CONSTRAINT "BoardPost_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "AdminUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BoardComment" ADD CONSTRAINT "BoardComment_boardPostId_fkey" FOREIGN KEY ("boardPostId") REFERENCES "BoardPost"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BoardComment" ADD CONSTRAINT "BoardComment_adminUserId_fkey" FOREIGN KEY ("adminUserId") REFERENCES "AdminUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BoardComment" ADD CONSTRAINT "BoardComment_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "BoardComment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BoardAttachment" ADD CONSTRAINT "BoardAttachment_boardPostId_fkey" FOREIGN KEY ("boardPostId") REFERENCES "BoardPost"("id") ON DELETE CASCADE ON UPDATE CASCADE;
