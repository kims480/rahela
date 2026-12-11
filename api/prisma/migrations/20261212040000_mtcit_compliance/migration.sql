-- AlterTable
ALTER TABLE "Company" ADD COLUMN     "contractEnd" TIMESTAMP(3),
ADD COLUMN     "contractNo" TEXT,
ADD COLUMN     "contractStart" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "trainingCompletedAt" TIMESTAMP(3),
ADD COLUMN     "trainingRef" TEXT;

-- CreateTable
CREATE TABLE "CompliancePolicy" (
    "id" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "owner" TEXT,
    "nextAction" TEXT,
    "note" TEXT,
    "dueDate" TIMESTAMP(3),
    "reviewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedById" TEXT,

    CONSTRAINT "CompliancePolicy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Registration" (
    "id" TEXT NOT NULL,
    "key" TEXT,
    "title" TEXT NOT NULL,
    "titleAr" TEXT,
    "authority" TEXT NOT NULL,
    "article" TEXT,
    "requirement" TEXT,
    "required" TEXT[],
    "status" TEXT NOT NULL DEFAULT 'NOT_STARTED',
    "referenceNo" TEXT,
    "appliedAt" TIMESTAMP(3),
    "issuedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "fee" DECIMAL(12,3),
    "feePaid" BOOLEAN NOT NULL DEFAULT false,
    "contact" TEXT,
    "owner" TEXT,
    "notes" TEXT,
    "remindedAt" INTEGER,
    "sort" INTEGER NOT NULL DEFAULT 100,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Registration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RegistrationDocument" (
    "id" TEXT NOT NULL,
    "registrationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "fileUrl" TEXT NOT NULL,
    "uploadedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RegistrationDocument_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Registration_key_key" ON "Registration"("key");

-- CreateIndex
CREATE INDEX "RegistrationDocument_registrationId_idx" ON "RegistrationDocument"("registrationId");

-- AddForeignKey
ALTER TABLE "RegistrationDocument" ADD CONSTRAINT "RegistrationDocument_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "Registration"("id") ON DELETE CASCADE ON UPDATE CASCADE;

