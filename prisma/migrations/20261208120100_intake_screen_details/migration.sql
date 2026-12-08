-- Member door (wave 1, stream C): keep the goal detail, how the intake was given, and the
-- rules version the health screen was worked out with.
ALTER TABLE "intakes" ADD COLUMN "goal_note" TEXT,
ADD COLUMN "rules_version" TEXT,
ADD COLUMN "given_via" TEXT NOT NULL DEFAULT 'self';
