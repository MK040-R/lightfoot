-- Row-level security ON, with NO policies, for every table in public.
-- The app reaches the database only through Prisma on the server (as the table owner,
-- which bypasses RLS). With RLS on and no policies, Supabase's public REST/GraphQL API
-- (anon and authenticated roles) can read and write nothing.
--
-- Every later migration that adds a table must also enable RLS on it;
-- tests/db/rls.test.ts fails CI if any public table is left without it.
DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
END $$;
