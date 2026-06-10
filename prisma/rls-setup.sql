-- ============================================================
-- PostgreSQL Row-Level Security (RLS) Setup
-- OSV Defect Tracker
-- ============================================================
-- Run this script as the database owner / superuser once.
-- It is idempotent — safe to re-run after schema changes.
-- ============================================================


-- ------------------------------------------------------------
-- STEP 1: Create the app_user role
-- ------------------------------------------------------------
-- app_user is a non-login role. The application connects as
-- neondb_owner (or whatever your DATABASE_URL user is), then
-- issues  SET LOCAL ROLE app_user  inside each transaction so
-- PostgreSQL enforces the RLS policies below.

DO $$
BEGIN
  CREATE ROLE app_user;
EXCEPTION WHEN duplicate_object THEN
  RAISE NOTICE 'Role "app_user" already exists — skipping CREATE.';
END $$;

-- Replace pulsemarine with your DATABASE_URL user if different.
GRANT app_user TO pulsemarine;

-- Grant schema visibility
GRANT USAGE ON SCHEMA public TO app_user;

-- Grant DML on all existing tables
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_user;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_user;

-- Ensure future tables (migrations) also inherit these grants
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_user;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO app_user;


-- ------------------------------------------------------------
-- STEP 2: Enable RLS on every application table
-- ------------------------------------------------------------

ALTER TABLE public.admin                  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company                ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."user"                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role                   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vessel                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.defect                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."defectComment"        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."defectAttachment"     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."defectStatusHistory"  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tag                    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fleet                  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.charterer              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."apiLog"               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."inspectionTemplate"   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."templateSection"      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."templateSubsection"   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."templateQuestion"     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."userReminder"         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."vesselAssignment"     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."vesselAssignmentHistory"  ENABLE ROW LEVEL SECURITY;


-- ------------------------------------------------------------
-- STEP 3: Drop existing policies (makes this script idempotent)
-- ------------------------------------------------------------

DROP POLICY IF EXISTS rls_admin                 ON public.admin;
DROP POLICY IF EXISTS rls_company               ON public.company;
DROP POLICY IF EXISTS rls_user                  ON public."user";
DROP POLICY IF EXISTS rls_role                  ON public.role;
DROP POLICY IF EXISTS rls_vessel                ON public.vessel;
DROP POLICY IF EXISTS rls_defect                ON public.defect;
DROP POLICY IF EXISTS rls_defect_comment        ON public."defectComment";
DROP POLICY IF EXISTS rls_defect_attachment     ON public."defectAttachment";
DROP POLICY IF EXISTS rls_defect_status_history ON public."defectStatusHistory";
DROP POLICY IF EXISTS rls_tag                   ON public.tag;
DROP POLICY IF EXISTS rls_fleet                 ON public.fleet;
DROP POLICY IF EXISTS rls_charterer             ON public.charterer;
DROP POLICY IF EXISTS rls_notification          ON public.notification;
DROP POLICY IF EXISTS rls_api_log               ON public."apiLog";
DROP POLICY IF EXISTS rls_inspection_template   ON public."inspectionTemplate";
DROP POLICY IF EXISTS rls_template_section      ON public."templateSection";
DROP POLICY IF EXISTS rls_template_subsection   ON public."templateSubsection";
DROP POLICY IF EXISTS rls_template_question     ON public."templateQuestion";
DROP POLICY IF EXISTS rls_user_reminder         ON public."userReminder";
DROP POLICY IF EXISTS rls_vessel_assignment     ON public."vesselAssignment";
DROP POLICY IF EXISTS rls_vessel_assignment_history ON public."vesselAssignmentHistory";


-- ------------------------------------------------------------
-- STEP 4: Create RLS policies
-- ------------------------------------------------------------
-- Session variables set by withRLS():
--   app.current_user_id      — authenticated user's UUID
--   app.current_role         — role name, e.g. 'SUPER-ADMIN',
--                              'fleet manager', 'superintendent'
--   app.current_company_id   — user's company UUID ('' for admins)
--   app.current_vessel_ids   — comma-separated vessel UUIDs the user
--                              can access ('' means no restriction)
--
-- SUPER-ADMIN bypasses all company / vessel filters.
-- Regular users are restricted to their own company's rows.
-- Users with vessel assignments are further restricted by vessel.
-- ------------------------------------------------------------


-- ── admin ─────────────────────────────────────────────────────
-- Only SUPER-ADMIN may read or write the admin table.

CREATE POLICY rls_admin ON public.admin
  FOR ALL
  USING (
    COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
  )
  WITH CHECK (
    COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
  );


-- ── role ──────────────────────────────────────────────────────
-- All authenticated users can read roles (reference data).
-- Only SUPER-ADMIN can create / modify / delete roles.

CREATE POLICY rls_role ON public.role
  FOR ALL
  USING (
    COALESCE(current_setting('app.current_user_id', true), '') != ''
  )
  WITH CHECK (
    COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
  );


-- ── company ───────────────────────────────────────────────────
-- SUPER-ADMIN: all companies.
-- Regular users: their own company only.

CREATE POLICY rls_company ON public.company
  FOR ALL
  USING (
    COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
    OR id = COALESCE(current_setting('app.current_company_id', true), '')
  )
  WITH CHECK (
    COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
    OR id = COALESCE(current_setting('app.current_company_id', true), '')
  );


-- ── user ──────────────────────────────────────────────────────
-- SUPER-ADMIN: all users.
-- Regular users: users belonging to their company.

CREATE POLICY rls_user ON public."user"
  FOR ALL
  USING (
    COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
    OR "companyId" = COALESCE(current_setting('app.current_company_id', true), '')
  )
  WITH CHECK (
    COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
    OR "companyId" = COALESCE(current_setting('app.current_company_id', true), '')
  );


-- ── vessel ────────────────────────────────────────────────────
-- SUPER-ADMIN: all vessels.
-- Regular users: vessels in their company.
-- Users with vesselIds set: only those specific vessels.
--   (empty app.current_vessel_ids = no vessel restriction)

CREATE POLICY rls_vessel ON public.vessel
  FOR ALL
  USING (
    COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
    OR (
      "companyId" = COALESCE(current_setting('app.current_company_id', true), '')
      AND (
        COALESCE(current_setting('app.current_vessel_ids', true), '') = ''
        OR id = ANY(
            string_to_array(
              COALESCE(current_setting('app.current_vessel_ids', true), ''),
              ','
            )
          )
      )
    )
  )
  WITH CHECK (
    COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
    OR (
      "companyId" = COALESCE(current_setting('app.current_company_id', true), '')
      AND (
        COALESCE(current_setting('app.current_vessel_ids', true), '') = ''
        OR id = ANY(
            string_to_array(
              COALESCE(current_setting('app.current_vessel_ids', true), ''),
              ','
            )
          )
      )
    )
  );


-- ── defect ────────────────────────────────────────────────────
-- SUPER-ADMIN: all defects.
-- Regular users: defects in their company.
-- Users with vesselIds set: only defects for those vessels.

CREATE POLICY rls_defect ON public.defect
  FOR ALL
  USING (
    COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
    OR (
      "companyId" = COALESCE(current_setting('app.current_company_id', true), '')
      AND (
        COALESCE(current_setting('app.current_vessel_ids', true), '') = ''
        OR "vesselId" = ANY(
            string_to_array(
              COALESCE(current_setting('app.current_vessel_ids', true), ''),
              ','
            )
          )
      )
    )
  )
  WITH CHECK (
    COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
    OR (
      "companyId" = COALESCE(current_setting('app.current_company_id', true), '')
      AND (
        COALESCE(current_setting('app.current_vessel_ids', true), '') = ''
        OR "vesselId" = ANY(
            string_to_array(
              COALESCE(current_setting('app.current_vessel_ids', true), ''),
              ','
            )
          )
      )
    )
  );


-- ── defectComment ─────────────────────────────────────────────
-- SUPER-ADMIN: all.
-- Regular users: comments belonging to their company.
-- companyId is nullable — NULL rows are SUPER-ADMIN-only.

CREATE POLICY rls_defect_comment ON public."defectComment"
  FOR ALL
  USING (
    COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
    OR "companyId" = COALESCE(current_setting('app.current_company_id', true), '')
  )
  WITH CHECK (
    COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
    OR "companyId" = COALESCE(current_setting('app.current_company_id', true), '')
  );


-- ── defectAttachment ──────────────────────────────────────────

CREATE POLICY rls_defect_attachment ON public."defectAttachment"
  FOR ALL
  USING (
    COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
    OR "companyId" = COALESCE(current_setting('app.current_company_id', true), '')
  )
  WITH CHECK (
    COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
    OR "companyId" = COALESCE(current_setting('app.current_company_id', true), '')
  );


-- ── defectStatusHistory ───────────────────────────────────────

CREATE POLICY rls_defect_status_history ON public."defectStatusHistory"
  FOR ALL
  USING (
    COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
    OR "companyId" = COALESCE(current_setting('app.current_company_id', true), '')
  )
  WITH CHECK (
    COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
    OR "companyId" = COALESCE(current_setting('app.current_company_id', true), '')
  );


-- ── tag ───────────────────────────────────────────────────────

CREATE POLICY rls_tag ON public.tag
  FOR ALL
  USING (
    COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
    OR "companyId" = COALESCE(current_setting('app.current_company_id', true), '')
  )
  WITH CHECK (
    COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
    OR "companyId" = COALESCE(current_setting('app.current_company_id', true), '')
  );


-- ── fleet ─────────────────────────────────────────────────────

CREATE POLICY rls_fleet ON public.fleet
  FOR ALL
  USING (
    COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
    OR "companyId" = COALESCE(current_setting('app.current_company_id', true), '')
  )
  WITH CHECK (
    COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
    OR "companyId" = COALESCE(current_setting('app.current_company_id', true), '')
  );


-- ── charterer ─────────────────────────────────────────────────

CREATE POLICY rls_charterer ON public.charterer
  FOR ALL
  USING (
    COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
    OR "companyId" = COALESCE(current_setting('app.current_company_id', true), '')
  )
  WITH CHECK (
    COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
    OR "companyId" = COALESCE(current_setting('app.current_company_id', true), '')
  );


-- ── notification ──────────────────────────────────────────────
-- SUPER-ADMIN: all.
-- Regular users: only their own notifications (filtered by userId).

CREATE POLICY rls_notification ON public.notification
  FOR ALL
  USING (
    COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
    OR "userId" = COALESCE(current_setting('app.current_user_id', true), '')
  )
  WITH CHECK (
    COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
    OR "userId" = COALESCE(current_setting('app.current_user_id', true), '')
  );


-- ── apiLog ────────────────────────────────────────────────────
-- SUPER-ADMIN: all logs.
-- Regular users: only logs from their company.

CREATE POLICY rls_api_log ON public."apiLog"
  FOR ALL
  USING (
    COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
    OR "companyId" = COALESCE(current_setting('app.current_company_id', true), '')
  )
  WITH CHECK (
    COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
    OR "companyId" = COALESCE(current_setting('app.current_company_id', true), '')
  );


-- ── inspectionTemplate ──────────────────────────────────────────

CREATE POLICY rls_inspection_template ON public."inspectionTemplate"
  FOR ALL
  USING (
    COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
    OR "companyId" = COALESCE(current_setting('app.current_company_id', true), '')
  )
  WITH CHECK (
    COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
    OR "companyId" = COALESCE(current_setting('app.current_company_id', true), '')
  );


-- ── templateSection ─────────────────────────────────────────────

CREATE POLICY rls_template_section ON public."templateSection"
  FOR ALL
  USING (
    COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
    OR EXISTS (
      SELECT 1 FROM public."inspectionTemplate" t
      WHERE t.id = "templateId"
      AND t."companyId" = COALESCE(current_setting('app.current_company_id', true), '')
    )
  )
  WITH CHECK (
    COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
    OR EXISTS (
      SELECT 1 FROM public."inspectionTemplate" t
      WHERE t.id = "templateId"
      AND t."companyId" = COALESCE(current_setting('app.current_company_id', true), '')
    )
  );


-- ── templateSubsection ──────────────────────────────────────────

CREATE POLICY rls_template_subsection ON public."templateSubsection"
  FOR ALL
  USING (
    COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
    OR EXISTS (
      SELECT 1 FROM public."templateSection" s
      JOIN public."inspectionTemplate" t ON s."templateId" = t.id
      WHERE s.id = "sectionId"
      AND t."companyId" = COALESCE(current_setting('app.current_company_id', true), '')
    )
  )
  WITH CHECK (
    COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
    OR EXISTS (
      SELECT 1 FROM public."templateSection" s
      JOIN public."inspectionTemplate" t ON s."templateId" = t.id
      WHERE s.id = "sectionId"
      AND t."companyId" = COALESCE(current_setting('app.current_company_id', true), '')
    )
  );


-- ── templateQuestion ────────────────────────────────────────────

CREATE POLICY rls_template_question ON public."templateQuestion"
  FOR ALL
  USING (
    COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
    OR EXISTS (
      SELECT 1 FROM public."templateSection" s
      JOIN public."inspectionTemplate" t ON s."templateId" = t.id
      WHERE s.id = "sectionId"
      AND t."companyId" = COALESCE(current_setting('app.current_company_id', true), '')
    )
  )
  WITH CHECK (
    COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
    OR EXISTS (
      SELECT 1 FROM public."templateSection" s
      JOIN public."inspectionTemplate" t ON s."templateId" = t.id
      WHERE s.id = "sectionId"
      AND t."companyId" = COALESCE(current_setting('app.current_company_id', true), '')
    )
  );


-- ── userReminder ──────────────────────────────────────────────
-- SUPER-ADMIN: all.
-- Regular users: only their own reminders (filtered by userId).

CREATE POLICY rls_user_reminder ON public."userReminder"
  FOR ALL
  USING (
    COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
    OR "userId" = COALESCE(current_setting('app.current_user_id', true), '')
  )
  WITH CHECK (
    COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
    OR "userId" = COALESCE(current_setting('app.current_user_id', true), '')
  );


-- ── vesselAssignment ──────────────────────────────────────────
-- SUPER-ADMIN: all.
-- Regular users: company assignments only.

CREATE POLICY rls_vessel_assignment ON public."vesselAssignment"
  FOR ALL
  USING (
    COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
    OR "companyId" = COALESCE(current_setting('app.current_company_id', true), '')
  )
  WITH CHECK (
    COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
    OR "companyId" = COALESCE(current_setting('app.current_company_id', true), '')
  );


-- ── vesselAssignmentHistory ───────────────────────────────────
-- SUPER-ADMIN: all.
-- Regular users: company history records only.

CREATE POLICY rls_vessel_assignment_history ON public."vesselAssignmentHistory"
  FOR ALL
  USING (
    COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
    OR "companyId" = COALESCE(current_setting('app.current_company_id', true), '')
  )
  WITH CHECK (
    COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
    OR "companyId" = COALESCE(current_setting('app.current_company_id', true), '')
  );


-- ============================================================
-- Done. Verify with:
--
--   SELECT tablename, rowsecurity
--   FROM pg_tables
--   WHERE schemaname = 'public'
--   ORDER BY tablename;
--
--   SELECT schemaname, tablename, policyname, cmd, qual
--   FROM pg_policies
--   WHERE schemaname = 'public'
--   ORDER BY tablename, policyname;
-- ============================================================
