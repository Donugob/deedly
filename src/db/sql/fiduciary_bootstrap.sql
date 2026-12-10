-- ====================================================================
-- DEEDLY — FIDUCIARY VIEWS, APPEND-ONLY TRIGGERS & RLS BOOTSTRAP
-- Idempotent SQL applied after Drizzle schema migrations.
-- ====================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. DERIVED SQL VIEWS (Zero Time-Derived Status Drift, Invoker RLS Enforced)
CREATE OR REPLACE VIEW v_tenancy_urgency
WITH (security_invoker = true) AS
SELECT
    t.id AS tenancy_id,
    t.chamber_id,
    t.unit_id,
    t.tenant_id,
    t.status AS legal_status,
    t.current_cycle_end,
    (t.current_cycle_end - (NOW() AT TIME ZONE c.timezone)::date) AS days_until_expiry,
    CASE
        WHEN (t.current_cycle_end - (NOW() AT TIME ZONE c.timezone)::date) < 0
            THEN 'OVERDUE'
        WHEN (t.current_cycle_end - (NOW() AT TIME ZONE c.timezone)::date) <= 30
            THEN 'DUE_1_30'
        WHEN (t.current_cycle_end - (NOW() AT TIME ZONE c.timezone)::date) <= 90
            THEN 'DUE_31_90'
        WHEN (t.current_cycle_end - (NOW() AT TIME ZONE c.timezone)::date) <= 183
            THEN 'NOTICE_HORIZON_3_6M'
        ELSE 'ACTIVE_6M_PLUS'
    END AS urgency_bucket
FROM tenancies t
JOIN chambers c ON c.id = t.chamber_id
WHERE t.status IN ('ACTIVE', 'NOTICE_SERVED', 'IN_LITIGATION');

CREATE OR REPLACE VIEW v_client_trust_balances
WITH (security_invoker = true) AS
SELECT
    chamber_id,
    client_id,
    currency,
    COALESCE(SUM(
        CASE WHEN direction = 'CREDIT' THEN amount_minor ELSE -amount_minor END
    ), 0)::BIGINT AS net_trust_balance_minor
FROM ledger_entries
WHERE fund_bucket = 'LANDLORD_TRUST'
GROUP BY chamber_id, client_id, currency;

-- 2. APPEND-ONLY IMMUTABILITY TRIGGERS (ledger_entries & audit_logs)
-- audit_logs is unconditionally append-only.
-- ledger_entries blocks all UPDATE and DELETE mutations on real fiduciary
-- records, permitting DELETE ONLY during a chamber-scoped sample portfolio
-- purge AND only for clients verified to be sample records.
CREATE OR REPLACE FUNCTION prevent_mutation()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'Table % is strictly append-only; % is not permitted.',
        TG_TABLE_NAME, TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION prevent_ledger_mutation()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'DELETE'
       AND current_setting('app.purging_sample_portfolio', true) = 'true'
       AND EXISTS (
           SELECT 1
           FROM audit_logs a
           WHERE a.chamber_id = OLD.chamber_id
             AND a.action = 'SAMPLE_PORTFOLIO_LOADED'
             AND a.target_table = 'clients'
             AND a.target_id = OLD.client_id
       )
    THEN
        RETURN OLD;
    END IF;

    RAISE EXCEPTION 'Table % is strictly append-only; % is not permitted.',
        TG_TABLE_NAME, TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_ledger_entries_append_only ON ledger_entries;
CREATE TRIGGER trg_ledger_entries_append_only
    BEFORE UPDATE OR DELETE ON ledger_entries
    FOR EACH ROW EXECUTE FUNCTION prevent_ledger_mutation();

DROP TRIGGER IF EXISTS trg_audit_logs_append_only ON audit_logs;
CREATE TRIGGER trg_audit_logs_append_only
    BEFORE UPDATE OR DELETE ON audit_logs
    FOR EACH ROW EXECUTE FUNCTION prevent_mutation();

-- 3. ROW-LEVEL SECURITY ON ALL 14 CHAMBER-OWNED DOMAIN TABLES
DO $$
DECLARE
    tbl TEXT;
    tenant_tables TEXT[] := ARRAY[
        'chamber_sequences',
        'clients',
        'properties',
        'units',
        'tenants',
        'tenancies',
        'rent_cycles',
        'statutory_notices',
        'remittances',
        'ledger_entries',
        'remittance_allocations',
        'documents',
        'notification_logs',
        'audit_logs'
    ];
BEGIN
    FOREACH tbl IN ARRAY tenant_tables LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
        EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);
        EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_%I ON %I', tbl, tbl);
        EXECUTE format(
            'CREATE POLICY tenant_isolation_%I ON %I
             USING (chamber_id = NULLIF(current_setting(''app.current_chamber_id'', true), '''')::uuid)
             WITH CHECK (chamber_id = NULLIF(current_setting(''app.current_chamber_id'', true), '''')::uuid)',
            tbl, tbl
        );
    END LOOP;
END $$;

-- 4. GLOBAL / AUTH TABLES: KEEP RLS ENABLED, SCOPED STRICTLY TO `deedly_app`
-- Prevents Supabase PostgREST (`anon`/`authenticated`) exposure while allowing
-- Better Auth sign-up/sign-in and chamber onboarding under `deedly_app`.
DO $$
DECLARE
    tbl TEXT;
    global_tables TEXT[] := ARRAY[
        'users',
        'accounts',
        'sessions',
        'two_factors',
        'verifications',
        'rate_limit',
        'chambers',
        'chamber_memberships'
    ];
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'deedly_app') THEN
        FOREACH tbl IN ARRAY global_tables LOOP
            EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
            EXECUTE format('DROP POLICY IF EXISTS deedly_app_global_%I ON %I', tbl, tbl);
            EXECUTE format(
                'CREATE POLICY deedly_app_global_%I ON %I FOR ALL TO deedly_app USING (true) WITH CHECK (true)',
                tbl, tbl
            );
        END LOOP;
    END IF;
END $$;

-- 5. LOCK DOWN SUPABASE POSTGREST ROLES (`anon`, `authenticated`) IF PRESENT
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
        ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        REVOKE ALL ON ALL TABLES IN SCHEMA public FROM authenticated;
        ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM authenticated;
    END IF;
END $$;

-- 6. ENSURE `deedly_app` NON-SUPERUSER ROLE HAS GRANTS ON ALL TABLES & VIEWS
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'deedly_app') THEN
        GRANT USAGE ON SCHEMA public TO deedly_app;
        GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO deedly_app;
        GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO deedly_app;
        ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO deedly_app;
        ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO deedly_app;
    END IF;
END $$;
