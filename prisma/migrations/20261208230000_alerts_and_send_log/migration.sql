-- Alerts (wave 4 keep stream): the alerts inbox, and who sent each one-tap WhatsApp message.
-- AlterTable
ALTER TABLE "messages" ADD COLUMN     "alert_id" UUID,
ADD COLUMN     "sent_by" UUID;

-- CreateTable
CREATE TABLE "alerts" (
    "id" UUID NOT NULL,
    "gym_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'open',
    "due_on" DATE NOT NULL,
    "data" JSONB NOT NULL DEFAULT '{}',
    "rules_version" TEXT NOT NULL,
    "raised_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "snoozed_until" TIMESTAMPTZ,
    "contacted_at" TIMESTAMPTZ,
    "resolved_at" TIMESTAMPTZ,
    "resolved_by" UUID,

    CONSTRAINT "alerts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "alerts_gym_id_status_idx" ON "alerts"("gym_id", "status");

-- CreateIndex
CREATE INDEX "alerts_member_id_idx" ON "alerts"("member_id");

-- CreateIndex
CREATE UNIQUE INDEX "alerts_gym_id_key_key" ON "alerts"("gym_id", "key");

-- AddForeignKey
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_gym_id_fkey" FOREIGN KEY ("gym_id") REFERENCES "gyms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_alert_id_fkey" FOREIGN KEY ("alert_id") REFERENCES "alerts"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Every table gets row-level security with no policies (see 20261208000100_enable_rls).
ALTER TABLE "alerts" ENABLE ROW LEVEL SECURITY;
