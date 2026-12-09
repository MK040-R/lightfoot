-- The owner finished (or closed) the setup guide. Null = show the guide / dashboard card.
ALTER TABLE "gyms" ADD COLUMN "setup_done_at" TIMESTAMPTZ;

-- Gyms already in use have been set up by hand: don't push their owners into the guide.
UPDATE "gyms" SET "setup_done_at" = now()
WHERE EXISTS (SELECT 1 FROM "members" m WHERE m."gym_id" = "gyms"."id");
