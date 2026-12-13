-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ADMIN', 'CLIENT');

-- CreateEnum
CREATE TYPE "Platform" AS ENUM ('FUSIONSOLAR', 'SOLIS', 'GOODWE');

-- CreateEnum
CREATE TYPE "ConnectionStatus" AS ENUM ('OK', 'AUTH_ERROR', 'RATE_LIMITED', 'ERROR');

-- CreateEnum
CREATE TYPE "HealthStatus" AS ENUM ('ONLINE', 'OFFLINE', 'FAULT', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "AlarmSeverity" AS ENUM ('CRITICAL', 'WARNING', 'INFO');

-- CreateTable
CREATE TABLE "Client" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Client_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "clientId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Connection" (
    "id" TEXT NOT NULL,
    "platform" "Platform" NOT NULL,
    "label" TEXT NOT NULL,
    "region" TEXT,
    "baseUrl" TEXT,
    "credentialsEnc" TEXT NOT NULL,
    "status" "ConnectionStatus" NOT NULL DEFAULT 'OK',
    "lastSyncAt" TIMESTAMP(3),
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Connection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Plant" (
    "id" TEXT NOT NULL,
    "connectionId" TEXT NOT NULL,
    "externalCode" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "capacityKwp" DOUBLE PRECISION,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Karachi',
    "clientId" TEXT,

    CONSTRAINT "Plant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Reading" (
    "id" TEXT NOT NULL,
    "plantId" TEXT NOT NULL,
    "ts" TIMESTAMP(3) NOT NULL,
    "energyTodayKwh" DOUBLE PRECISION NOT NULL,
    "energyMonthKwh" DOUBLE PRECISION NOT NULL,
    "energyTotalKwh" DOUBLE PRECISION NOT NULL,
    "powerKw" DOUBLE PRECISION,
    "health" "HealthStatus" NOT NULL DEFAULT 'UNKNOWN',
    "raw" JSONB NOT NULL,

    CONSTRAINT "Reading_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DailyStat" (
    "id" TEXT NOT NULL,
    "plantId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "energyKwh" DOUBLE PRECISION NOT NULL,
    "specificYield" DOUBLE PRECISION,

    CONSTRAINT "DailyStat_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Alarm" (
    "id" TEXT NOT NULL,
    "plantId" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "severity" "AlarmSeverity" NOT NULL,
    "message" TEXT NOT NULL,
    "device" TEXT,
    "raisedAt" TIMESTAMP(3) NOT NULL,
    "resolvedAt" TIMESTAMP(3),
    "raw" JSONB NOT NULL,

    CONSTRAINT "Alarm_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_clientId_idx" ON "User"("clientId");

-- CreateIndex
CREATE INDEX "Connection_platform_idx" ON "Connection"("platform");

-- CreateIndex
CREATE INDEX "Plant_clientId_idx" ON "Plant"("clientId");

-- CreateIndex
CREATE UNIQUE INDEX "Plant_connectionId_externalCode_key" ON "Plant"("connectionId", "externalCode");

-- CreateIndex
CREATE INDEX "Reading_plantId_ts_idx" ON "Reading"("plantId", "ts");

-- CreateIndex
CREATE INDEX "DailyStat_plantId_date_idx" ON "DailyStat"("plantId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "DailyStat_plantId_date_key" ON "DailyStat"("plantId", "date");

-- CreateIndex
CREATE INDEX "Alarm_plantId_raisedAt_idx" ON "Alarm"("plantId", "raisedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Alarm_plantId_externalId_key" ON "Alarm"("plantId", "externalId");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Plant" ADD CONSTRAINT "Plant_connectionId_fkey" FOREIGN KEY ("connectionId") REFERENCES "Connection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Plant" ADD CONSTRAINT "Plant_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reading" ADD CONSTRAINT "Reading_plantId_fkey" FOREIGN KEY ("plantId") REFERENCES "Plant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyStat" ADD CONSTRAINT "DailyStat_plantId_fkey" FOREIGN KEY ("plantId") REFERENCES "Plant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Alarm" ADD CONSTRAINT "Alarm_plantId_fkey" FOREIGN KEY ("plantId") REFERENCES "Plant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

