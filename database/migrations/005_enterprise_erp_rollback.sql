-- ============================================================================
-- LAVISH — Non-Destructive Rollback Guide for Enterprise ERP Migrations 002-004
-- Execute ONLY if reverting newly introduced ERP modules while preserving core tables.
-- ============================================================================

-- 1. Remove ERP Realtime table publications safely
DO $$
DECLARE
    rt_tbl TEXT;
BEGIN
    FOREACH rt_tbl IN ARRAY ARRAY[
        'attendance', 'attendance_corrections', 'leave_requests',
        'installations', 'installation_progress', 'amc_contracts',
        'material_requests', 'announcements', 'payroll', 'expenses'
    ]
    LOOP
        BEGIN
            EXECUTE format('ALTER PUBLICATION supabase_realtime DROP TABLE public.%I;', rt_tbl);
        EXCEPTION WHEN OTHERS THEN NULL;
        END;
    END LOOP;
END $$;

-- 2. Drop newly added ERP atomic RPC functions
DROP FUNCTION IF EXISTS public.erp_decide_leave_request(UUID, UUID, TEXT, TEXT);
DROP FUNCTION IF EXISTS public.erp_apply_stock_transaction(UUID, TEXT, INT, TEXT, TEXT, TEXT, UUID);
DROP FUNCTION IF EXISTS public.erp_assign_structured_codes();
DROP FUNCTION IF EXISTS public.erp_next_formatted_code(TEXT, TEXT);
DROP FUNCTION IF EXISTS public.erp_business_date(TIMESTAMPTZ, TEXT);
DROP FUNCTION IF EXISTS public.is_admin_role();

-- Note: Newly added tables (payroll, leave_requests, inventory, etc.) and nullable
-- extension columns do NOT interfere with legacy endpoints, so dropping tables
-- with live business records is NOT automatic. Manually export/archive before
-- running targeted DROP TABLE IF EXISTS statements if a full teardown is required.
