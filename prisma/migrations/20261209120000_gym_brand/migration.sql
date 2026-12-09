-- Gym brand: display name, colour and logo, so members see their gym's app (Lightfoot stays in the footer).
-- AlterTable
ALTER TABLE "gyms" ADD COLUMN     "brand_color" TEXT,
ADD COLUMN     "display_name" TEXT,
ADD COLUMN     "logo_tone" TEXT,
ADD COLUMN     "logo_version" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "gym_logos" (
    "gym_id" UUID NOT NULL,
    "data" BYTEA NOT NULL,
    "content_type" TEXT NOT NULL DEFAULT 'image/png',
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "gym_logos_pkey" PRIMARY KEY ("gym_id")
);

-- AddForeignKey
ALTER TABLE "gym_logos" ADD CONSTRAINT "gym_logos_gym_id_fkey" FOREIGN KEY ("gym_id") REFERENCES "gyms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "gym_logos" ENABLE ROW LEVEL SECURITY;
