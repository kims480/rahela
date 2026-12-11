-- Real SMS / WhatsApp notifications.
ALTER TABLE "User" ADD COLUMN "messaging" BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE "MessageLog" (
    "id" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "providerId" TEXT,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MessageLog_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "MessageLog_phone_createdAt_idx" ON "MessageLog"("phone", "createdAt");
