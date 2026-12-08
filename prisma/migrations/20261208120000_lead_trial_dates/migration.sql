-- Leads and members (wave 1, stream B): trial dates and close reason on members, a note on follow-ups.
ALTER TABLE "members" ADD COLUMN "trial_starts_on" DATE,
ADD COLUMN "trial_ends_on" DATE,
ADD COLUMN "closed_reason" TEXT;

ALTER TABLE "follow_ups" ADD COLUMN "note" TEXT;
