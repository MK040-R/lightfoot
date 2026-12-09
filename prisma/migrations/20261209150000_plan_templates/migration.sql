-- Workout plan templates: built by trainers, shared in the gym, assigned to members as PlanVersions.
-- AlterTable
ALTER TABLE "plan_versions" ADD COLUMN     "template_id" UUID;

-- CreateTable
CREATE TABLE "plan_templates" (
    "id" UUID NOT NULL,
    "gym_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "goal" TEXT,
    "level" TEXT NOT NULL DEFAULT 'beginner',
    "notes" TEXT,
    "content" JSONB NOT NULL,
    "sharing" TEXT NOT NULL DEFAULT 'private',
    "shared_with" UUID[] DEFAULT ARRAY[]::UUID[],
    "copied_from" UUID,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "plan_templates_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "plan_templates_gym_id_archived_idx" ON "plan_templates"("gym_id", "archived");

-- CreateIndex
CREATE INDEX "plan_versions_template_id_idx" ON "plan_versions"("template_id");

-- AddForeignKey
ALTER TABLE "plan_versions" ADD CONSTRAINT "plan_versions_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "plan_templates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_templates" ADD CONSTRAINT "plan_templates_gym_id_fkey" FOREIGN KEY ("gym_id") REFERENCES "gyms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_templates" ADD CONSTRAINT "plan_templates_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Every table has RLS on with no policies (see 20261208000100_enable_rls).
ALTER TABLE "plan_templates" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "plan_templates" ADD CONSTRAINT "plan_templates_sharing" CHECK ("sharing" IN ('private', 'gym', 'some'));
ALTER TABLE "plan_templates" ADD CONSTRAINT "plan_templates_level" CHECK ("level" IN ('beginner', 'intermediate', 'advanced'));
