CREATE TYPE "VendorJobType" AS ENUM ('TEST', 'SYNC', 'BACKFILL');
CREATE TYPE "VendorJobStatus" AS ENUM ('PENDING', 'RUNNING', 'SUCCEEDED', 'FAILED');
CREATE TABLE "VendorJob" (
  "id" TEXT NOT NULL,
  "connectionId" TEXT NOT NULL,
  "type" "VendorJobType" NOT NULL,
  "status" "VendorJobStatus" NOT NULL DEFAULT 'PENDING',
  "message" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "startedAt" TIMESTAMP(3),
  "finishedAt" TIMESTAMP(3),
  CONSTRAINT "VendorJob_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "VendorJob_connectionId_fkey" FOREIGN KEY ("connectionId") REFERENCES "Connection"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "VendorJob_status_createdAt_idx" ON "VendorJob"("status", "createdAt");
CREATE INDEX "VendorJob_connectionId_createdAt_idx" ON "VendorJob"("connectionId", "createdAt");
ALTER TABLE "VendorJob" ENABLE ROW LEVEL SECURITY;
