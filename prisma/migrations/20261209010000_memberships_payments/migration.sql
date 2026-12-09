-- Memberships and payments (wave 2, stream: sell). Prices, freezes and renewals on subscriptions;
-- payment status and provider fields so an online provider can plug in later; the gym's UPI ID.
-- AlterTable
ALTER TABLE "membership_plans" ADD COLUMN     "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "description" TEXT,
ADD COLUMN     "max_freeze_days" INTEGER;

-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "note" TEXT,
ADD COLUMN     "provider" TEXT NOT NULL DEFAULT 'manual',
ADD COLUMN     "provider_ref" TEXT,
ADD COLUMN     "source" TEXT NOT NULL DEFAULT 'staff',
ADD COLUMN     "status" TEXT NOT NULL DEFAULT 'paid',
ADD COLUMN     "void_reason" TEXT,
ADD COLUMN     "voided_at" TIMESTAMPTZ,
ADD COLUMN     "voided_by" UUID;

-- AlterTable
ALTER TABLE "pt_packages" ADD COLUMN     "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "description" TEXT;

-- AlterTable
ALTER TABLE "subscriptions" ADD COLUMN     "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "created_by" UUID,
ADD COLUMN     "frozen_days" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "frozen_from" DATE,
ADD COLUMN     "frozen_until" DATE,
ADD COLUMN     "note" TEXT,
ADD COLUMN     "price_paise" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "renewal_of" UUID,
ADD COLUMN     "trainer_id" UUID;

-- CreateTable
CREATE TABLE "payment_accounts" (
    "id" UUID NOT NULL,
    "gym_id" UUID NOT NULL,
    "upi_id" TEXT,
    "upi_name" TEXT,
    "provider" TEXT NOT NULL DEFAULT 'none',
    "provider_account" TEXT,
    "provider_status" TEXT,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "payment_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "payment_accounts_gym_id_key" ON "payment_accounts"("gym_id");

-- CreateIndex
CREATE UNIQUE INDEX "payments_provider_ref_key" ON "payments"("provider_ref");

-- CreateIndex
CREATE INDEX "payments_gym_id_status_idx" ON "payments"("gym_id", "status");

-- CreateIndex
CREATE INDEX "subscriptions_member_id_idx" ON "subscriptions"("member_id");

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_trainer_id_fkey" FOREIGN KEY ("trainer_id") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_accounts" ADD CONSTRAINT "payment_accounts_gym_id_fkey" FOREIGN KEY ("gym_id") REFERENCES "gyms"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- No policies: only the server (Prisma) reads this table (design rule 2).
ALTER TABLE "payment_accounts" ENABLE ROW LEVEL SECURITY;
