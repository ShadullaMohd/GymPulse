-- CreateEnum
CREATE TYPE "PlatformRole" AS ENUM ('SUPER_ADMIN', 'USER');

-- AlterTable
ALTER TABLE "AuditLog" ALTER COLUMN "gymId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "AuthSession" ALTER COLUMN "activeGymId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "Gym" ADD COLUMN     "enabledFeatures" JSONB NOT NULL DEFAULT '{"members":true,"expiries":true,"plans":true,"payments":true,"reports":true,"whatsapp":true,"auditLogs":true,"dataExport":true}';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "platformRole" "PlatformRole" NOT NULL DEFAULT 'USER',
ALTER COLUMN "email" DROP NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");
