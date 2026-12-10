-- ============================================================
-- ParshWebCraft — Supabase Database Security & Lead Tracking Migration
-- Run this idempotently in Supabase Dashboard → SQL Editor
-- Preserves all historical records, constraints, and existing API routes.
-- ============================================================

-- ─────────────────────────────────────────────────────────────
-- 1. Ensure admin_activity_log exists before applying RLS
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.admin_activity_log (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_email text,
  action      text        NOT NULL,
  details     jsonb       DEFAULT '{}',
  ip          text,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- ─────────────────────────────────────────────────────────────
-- 2. Add optional notification status tracking columns on leads
--    (Non-destructive; leaves all historical rows intact)
-- ─────────────────────────────────────────────────────────────
ALTER TABLE IF EXISTS public.leads
  ADD COLUMN IF NOT EXISTS notification_status    text,
  ADD COLUMN IF NOT EXISTS customer_ack_status    text,
  ADD COLUMN IF NOT EXISTS whatsapp_notify_status text,
  ADD COLUMN IF NOT EXISTS notification_error     text,
  ADD COLUMN IF NOT EXISTS notified_at            timestamptz;

-- ─────────────────────────────────────────────────────────────
-- 3 & 4. Enable Row-Level Security (RLS) & Server-Only Policies
--        Safely skips any optional table not yet created in this DB
-- ─────────────────────────────────────────────────────────────
DO $$
DECLARE
  tbl text;
  server_only_tables text[] := ARRAY[
    'leads',
    'ai_chat_sessions',
    'ai_chat_messages',
    'contact_rate_limit',
    'newsletter',
    'newsletter_rate_limit',
    'settings',
    'visits',
    'admin_activity_log'
  ];
BEGIN
  FOREACH tbl IN ARRAY server_only_tables
  LOOP
    IF to_regclass(format('public.%I', tbl)) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
      EXECUTE format('DROP POLICY IF EXISTS "service_role_only" ON public.%I', tbl);
      EXECUTE format(
        'CREATE POLICY "service_role_only" ON public.%I AS RESTRICTIVE FOR ALL TO public USING (false) WITH CHECK (false)',
        tbl
      );
    END IF;
  END LOOP;
END $$;

-- ─────────────────────────────────────────────────────────────
-- 5. Safe Scoped Policies for Careers Tables (if present)
-- ─────────────────────────────────────────────────────────────
DO $$
BEGIN
  IF to_regclass('public.careers_jobs') IS NOT NULL THEN
    ALTER TABLE public.careers_jobs ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "service_role_only_write_jobs" ON public.careers_jobs;
    DROP POLICY IF EXISTS "Allow public read of active jobs" ON public.careers_jobs;
    CREATE POLICY "Allow public read of active jobs" ON public.careers_jobs
      FOR SELECT TO public USING (is_active = true);
  END IF;

  IF to_regclass('public.careers_applications') IS NOT NULL THEN
    ALTER TABLE public.careers_applications ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "service_role_only_admin_applications" ON public.careers_applications;
    DROP POLICY IF EXISTS "Candidates can select own applications" ON public.careers_applications;
    CREATE POLICY "Candidates can select own applications" ON public.careers_applications
      FOR SELECT TO authenticated USING (auth.uid() = user_id);
    DROP POLICY IF EXISTS "Candidates can insert own applications" ON public.careers_applications;
    CREATE POLICY "Candidates can insert own applications" ON public.careers_applications
      FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
  END IF;
END $$;

-- ─────────────────────────────────────────────────────────────
-- 6. Verify Table RLS Status (all public tables should be true)
-- ─────────────────────────────────────────────────────────────
SELECT
  tablename AS table_name,
  rowsecurity AS rls_enabled
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename;
