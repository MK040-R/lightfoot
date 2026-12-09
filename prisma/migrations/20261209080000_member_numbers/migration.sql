-- Member IDs: a short, gym-scoped, human-readable number per member, shown as <prefix>-0042
-- (e.g. IR-0042 for Iron Republic Fitness). The prefix comes from the gym's name; numbers are
-- handed out by a trigger from a per-gym counter, so every way of adding a member (lead form,
-- Excel import, self sign-up, seed) gets one without code changes. Numbers are never reused.

-- AlterTable
ALTER TABLE "gyms" ADD COLUMN "member_prefix" TEXT NOT NULL DEFAULT '',
ADD COLUMN "next_member_no" INTEGER NOT NULL DEFAULT 1;

ALTER TABLE "members" ADD COLUMN "member_no" INTEGER;

-- Initials of the first two words, or the first two letters of a one-word name. "LF" if no letters.
CREATE FUNCTION public.member_prefix_for(gym_name TEXT) RETURNS TEXT
LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
DECLARE
  words TEXT[] := regexp_split_to_array(btrim(regexp_replace(coalesce(gym_name, ''), '[^A-Za-z ]', ' ', 'g')), '\s+');
BEGIN
  IF coalesce(words[1], '') = '' THEN RETURN 'LF'; END IF;
  IF array_length(words, 1) >= 2 THEN RETURN upper(left(words[1], 1) || left(words[2], 1)); END IF;
  RETURN upper(left(words[1], 2));
END $$;

CREATE FUNCTION public.gyms_fill_member_prefix() RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.member_prefix IS NULL OR NEW.member_prefix = '' THEN
    NEW.member_prefix := public.member_prefix_for(NEW.name);
  END IF;
  RETURN NEW;
END $$;

-- Takes the gym row lock, so two members added at the same moment never get the same number.
CREATE FUNCTION public.members_assign_member_no() RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.member_no IS NULL THEN
    UPDATE public.gyms SET next_member_no = next_member_no + 1
    WHERE id = NEW.gym_id
    RETURNING next_member_no - 1 INTO NEW.member_no;
  END IF;
  RETURN NEW;
END $$;

-- Backfill: existing gyms get a prefix, existing members are numbered by when they were added.
UPDATE "gyms" SET "member_prefix" = public.member_prefix_for("name");

UPDATE "members" m SET "member_no" = s.n
FROM (SELECT id, row_number() OVER (PARTITION BY gym_id ORDER BY created_at, id) AS n FROM "members") s
WHERE m.id = s.id;

UPDATE "gyms" g SET "next_member_no" = coalesce((SELECT max(member_no) FROM "members" WHERE gym_id = g.id), 0) + 1;

ALTER TABLE "members" ALTER COLUMN "member_no" SET NOT NULL;

CREATE TRIGGER gyms_fill_member_prefix BEFORE INSERT ON "gyms"
  FOR EACH ROW EXECUTE FUNCTION public.gyms_fill_member_prefix();

CREATE TRIGGER members_assign_member_no BEFORE INSERT ON "members"
  FOR EACH ROW EXECUTE FUNCTION public.members_assign_member_no();

-- CreateIndex
CREATE UNIQUE INDEX "members_gym_id_member_no_key" ON "members"("gym_id", "member_no");

-- Not callable through Supabase's public API.
REVOKE EXECUTE ON FUNCTION public.member_prefix_for(TEXT) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.gyms_fill_member_prefix() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.members_assign_member_no() FROM PUBLIC;
