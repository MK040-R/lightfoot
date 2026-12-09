-- AlterTable
ALTER TABLE "members" ADD COLUMN     "date_of_birth" DATE,
ADD COLUMN     "emergency" JSONB,
ADD COLUMN     "gender" TEXT,
ADD COLUMN     "photo_path" TEXT;

-- AlterTable
ALTER TABLE "visits" ADD COLUMN     "accuracy_m" INTEGER,
ADD COLUMN     "day" DATE,
ADD COLUMN     "recorded_by" UUID;

-- Existing visits (if any) get the India calendar day of the visit; keep the first per member per day.
UPDATE "visits" SET "day" = ("at" AT TIME ZONE 'Asia/Kolkata')::date WHERE "day" IS NULL;
DELETE FROM "visits" v USING "visits" w
  WHERE v."member_id" = w."member_id" AND v."day" = w."day" AND (v."at", v."id") > (w."at", w."id");
ALTER TABLE "visits" ALTER COLUMN "day" SET NOT NULL;

-- CreateTable
CREATE TABLE "member_notes" (
    "id" UUID NOT NULL,
    "gym_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "author_id" UUID,
    "body" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "member_notes_pkey" PRIMARY KEY ("id")
);

-- Row-level security on, no policies (design rule 2; tests/db/rls.test.ts)
ALTER TABLE "member_notes" ENABLE ROW LEVEL SECURITY;

-- CreateIndex
CREATE INDEX "member_notes_member_id_created_at_idx" ON "member_notes"("member_id", "created_at");

-- CreateIndex
CREATE INDEX "visits_gym_id_day_idx" ON "visits"("gym_id", "day");

-- CreateIndex
CREATE UNIQUE INDEX "visits_member_id_day_key" ON "visits"("member_id", "day");

-- AddForeignKey
ALTER TABLE "member_notes" ADD CONSTRAINT "member_notes_gym_id_fkey" FOREIGN KEY ("gym_id") REFERENCES "gyms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member_notes" ADD CONSTRAINT "member_notes_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id") ON DELETE CASCADE ON UPDATE CASCADE;

