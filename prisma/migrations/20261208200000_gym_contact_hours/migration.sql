-- Gym setup (wave 1, stream A): contact number and opening hours.
ALTER TABLE "gyms" ADD COLUMN "phone" TEXT;
ALTER TABLE "gyms" ADD COLUMN "hours" JSONB NOT NULL DEFAULT '{}';
