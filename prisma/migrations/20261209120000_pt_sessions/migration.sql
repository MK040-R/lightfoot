-- PT sessions: trainer working hours and session length, and bookings against a PT package.
-- attended and no_show each use one session of the package (src/lib/pt/service.ts).
-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "booked_by" TEXT NOT NULL DEFAULT 'staff',
ADD COLUMN     "created_by" UUID,
ADD COLUMN     "marked_at" TIMESTAMPTZ,
ADD COLUMN     "marked_by" UUID,
ADD COLUMN     "note" TEXT,
ADD COLUMN     "series_id" UUID,
ADD COLUMN     "subscription_id" UUID;

-- AlterTable
ALTER TABLE "staff" ADD COLUMN     "session_mins" INTEGER NOT NULL DEFAULT 60,
ADD COLUMN     "work_hours" JSONB NOT NULL DEFAULT '{}';

-- CreateIndex
CREATE INDEX "bookings_member_id_status_idx" ON "bookings"("member_id", "status");

-- CreateIndex
CREATE INDEX "bookings_subscription_id_status_idx" ON "bookings"("subscription_id", "status");

-- CreateIndex
CREATE INDEX "trainer_slots_gym_id_starts_at_idx" ON "trainer_slots"("gym_id", "starts_at");

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "staff" ADD CONSTRAINT "staff_session_mins_range" CHECK ("session_mins" BETWEEN 15 AND 180);
