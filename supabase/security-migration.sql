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
-- 3. Enable Row-Level Security (RLS) on All Public Tables
--    Fixes "UNRESTRICTED" tables in Supabase Dashboard
-- ─────────────────────────────────────────────────────────────
ALTER TABLE IF EXISTS public.leads                ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.ai_chat_sessions     ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.ai_chat_messages     ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.contact_rate_limit   ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.newsletter           ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.newsletter_rate_limit ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.settings             ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.visits               ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.admin_activity_log   ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.careers_jobs         ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.careers_applications ENABLE ROW LEVEL SECURITY;

-- ─────────────────────────────────────────────────────────────
-- 4. Lock Down Server-Only Tables (Block anon & authenticated REST access;
--    Next.js API routes use SUPABASE_SERVICE_ROLE_KEY which bypasses RLS)
-- ─────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "service_role_only" ON public.leads;
CREATE POLICY "service_role_only" ON public.leads
  AS RESTRICTIVE FOR ALL TO public USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS "service_role_only" ON public.ai_chat_sessions;
CREATE POLICY "service_role_only" ON public.ai_chat_sessions
  AS RESTRICTIVE FOR ALL TO public USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS "service_role_only" ON public.ai_chat_messages;
CREATE POLICY "service_role_only" ON public.ai_chat_messages
  AS RESTRICTIVE FOR ALL TO public USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS "service_role_only" ON public.contact_rate_limit;
CREATE POLICY "service_role_only" ON public.contact_rate_limit
  AS RESTRICTIVE FOR ALL TO public USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS "service_role_only" ON public.newsletter;
CREATE POLICY "service_role_only" ON public.newsletter
  AS RESTRICTIVE FOR ALL TO public USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS "service_role_only" ON public.newsletter_rate_limit;
CREATE POLICY "service_role_only" ON public.newsletter_rate_limit
  AS RESTRICTIVE FOR ALL TO public USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS "service_role_only" ON public.settings;
CREATE POLICY "service_role_only" ON public.settings
  AS RESTRICTIVE FOR ALL TO public USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS "service_role_only" ON public.visits;
CREATE POLICY "service_role_only" ON public.visits
  AS RESTRICTIVE FOR ALL TO public USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS "service_role_only" ON public.admin_activity_log;
CREATE POLICY "service_role_only" ON public.admin_activity_log
  AS RESTRICTIVE FOR ALL TO public USING (false) WITH CHECK (false);

-- ─────────────────────────────────────────────────────────────
-- 5. Safe Scoped Policies for Careers Tables
-- ─────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "service_role_only_write_jobs" ON public.careers_jobs;
DROP POLICY IF EXISTS "Allow public read of active jobs" ON public.careers_jobs;
CREATE POLICY "Allow public read of active jobs" ON public.careers_jobs
  FOR SELECT TO public USING (is_active = true);

DROP POLICY IF EXISTS "service_role_only_admin_applications" ON public.careers_applications;
DROP POLICY IF EXISTS "Candidates can select own applications" ON public.careers_applications;
CREATE POLICY "Candidates can select own applications" ON public.careers_applications
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Candidates can insert own applications" ON public.careers_applications;
CREATE POLICY "Candidates can insert own applications" ON public.careers_applications
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

-- ─────────────────────────────────────────────────────────────
-- 6. Verify Table RLS Status (all rows should show rls_enabled = true)
-- ─────────────────────────────────────────────────────────────
SELECT
  tablename AS table_name,
  rowsecurity AS rls_enabled
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN (
    'leads',
    'ai_chat_sessions',
    'ai_chat_messages',
    'contact_rate_limit',
    'newsletter',
    'newsletter_rate_limit',
    'settings',
    'visits',
    'admin_activity_log',
    'careers_jobs',
    'careers_applications'
  )
ORDER BY tablename;
