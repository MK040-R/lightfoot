-- Check-in rewards: what a member can swap points for, and their requests.
ALTER TABLE "rewards" ADD COLUMN "description" TEXT;
ALTER TABLE "rewards" ADD COLUMN "stock" INTEGER;
ALTER TABLE "rewards" ADD COLUMN "created_at" TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE "rewards" ADD CONSTRAINT "rewards_cost_positive" CHECK ("cost" BETWEEN 1 AND 100000);
ALTER TABLE "rewards" ADD CONSTRAINT "rewards_stock_nonneg" CHECK ("stock" IS NULL OR "stock" >= 0);

ALTER TABLE "redemptions" ADD COLUMN "points" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "redemptions" ADD COLUMN "handled_by" UUID;
ALTER TABLE "redemptions" ADD COLUMN "handled_at" TIMESTAMPTZ;
ALTER TABLE "redemptions" ADD CONSTRAINT "redemptions_status_check" CHECK ("status" IN ('requested', 'given', 'cancelled'));
CREATE INDEX "redemptions_gym_id_status_idx" ON "redemptions"("gym_id", "status");
CREATE INDEX "redemptions_member_id_idx" ON "redemptions"("member_id");
