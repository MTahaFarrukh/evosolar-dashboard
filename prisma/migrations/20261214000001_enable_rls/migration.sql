-- Lock down the Supabase public data API.
--
-- Supabase exposes tables in the public schema through PostgREST (anon /
-- authenticated roles). We do not use that API at all: the app talks to
-- Postgres through Prisma as the database owner. Enabling RLS with NO
-- policies denies anon/authenticated access while leaving the owner
-- (Prisma's connection) unaffected.
--
-- Do not add policies here. If a future table is added, add a migration that
-- enables RLS on it too.

DO $$
DECLARE
  tbl record;
BEGIN
  FOR tbl IN
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
  LOOP
    EXECUTE format(
      'ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;',
      tbl.tablename
    );
  END LOOP;
END
$$;
