-- AlterTable
ALTER TABLE "Message" ADD COLUMN     "ackDeadlineMinutes" INTEGER,
ADD COLUMN     "requireAcknowledgement" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "requiredAcknowledgement" TEXT;

-- AlterTable
ALTER TABLE "MessageRecipient" ADD COLUMN     "ackReminderSentAt" TIMESTAMP(3),
ADD COLUMN     "ackStatus" TEXT,
ADD COLUMN     "acknowledgedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "MessageAcknowledgement" (
    "id" TEXT NOT NULL,
    "messageRecipientId" TEXT NOT NULL,
    "recipientId" TEXT NOT NULL,
    "response" TEXT NOT NULL,
    "note" TEXT,
    "respondedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MessageAcknowledgement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssuranceEvent" (
    "id" TEXT NOT NULL,
    "messageRecipientId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "detail" TEXT,
    "isSystemReceipt" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AssuranceEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContextTrustValidation" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "subject" TEXT NOT NULL DEFAULT 'live',
    "scenarioKey" TEXT,
    "overallTrustScore" DOUBLE PRECISION NOT NULL,
    "freshness" DOUBLE PRECISION NOT NULL,
    "reliability" DOUBLE PRECISION NOT NULL,
    "consistency" DOUBLE PRECISION NOT NULL,
    "decision" TEXT NOT NULL,
    "detailsJson" TEXT NOT NULL,
    "simulated" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContextTrustValidation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContextSourceConfig" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "paramKey" TEXT NOT NULL,
    "reliabilityScore" DOUBLE PRECISION NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContextSourceConfig_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MessageAcknowledgement_messageRecipientId_idx" ON "MessageAcknowledgement"("messageRecipientId");

-- CreateIndex
CREATE INDEX "MessageAcknowledgement_recipientId_respondedAt_idx" ON "MessageAcknowledgement"("recipientId", "respondedAt");

-- CreateIndex
CREATE INDEX "AssuranceEvent_messageRecipientId_createdAt_idx" ON "AssuranceEvent"("messageRecipientId", "createdAt");

-- CreateIndex
CREATE INDEX "ContextTrustValidation_userId_createdAt_idx" ON "ContextTrustValidation"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ContextSourceConfig_userId_paramKey_key" ON "ContextSourceConfig"("userId", "paramKey");

-- CreateIndex
CREATE INDEX "MessageRecipient_ackStatus_idx" ON "MessageRecipient"("ackStatus");

-- AddForeignKey
ALTER TABLE "MessageAcknowledgement" ADD CONSTRAINT "MessageAcknowledgement_messageRecipientId_fkey" FOREIGN KEY ("messageRecipientId") REFERENCES "MessageRecipient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssuranceEvent" ADD CONSTRAINT "AssuranceEvent_messageRecipientId_fkey" FOREIGN KEY ("messageRecipientId") REFERENCES "MessageRecipient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContextTrustValidation" ADD CONSTRAINT "ContextTrustValidation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContextSourceConfig" ADD CONSTRAINT "ContextSourceConfig_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
