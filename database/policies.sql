-- ============================================================================
-- LAVISH — Customized Elevator Solutions
-- Row Level Security (RLS), Storage Buckets & Realtime Policies (policies.sql)
-- ============================================================================

-- ============================================================================
-- 1. ENABLE RLS ON ALL APPLICATION TABLES
-- ============================================================================
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lift_models ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lift_customizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quotation_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 2. USERS POLICIES
-- ============================================================================
DROP POLICY IF EXISTS "users_select_own_or_admin" ON public.users;
CREATE POLICY "users_select_own_or_admin" ON public.users
    FOR SELECT USING (
        auth_user_id = auth.uid()
        OR public.current_app_role() = 'Administrator'
        OR (
            public.current_app_role() = 'Employee'
            AND user_id IN (
                SELECT c.user_id FROM public.customers c
                WHERE c.customer_id IN (
                    SELECT l.customer_id FROM public.lifts l WHERE l.assigned_employee = public.current_employee_id()
                    UNION
                    SELECT cmp.customer_id FROM public.complaints cmp WHERE cmp.assigned_employee = public.current_employee_id()
                    UNION
                    SELECT s.customer_id FROM public.services s WHERE s.employee_id = public.current_employee_id() AND s.customer_id IS NOT NULL
                )
            )
        )
    );

DROP POLICY IF EXISTS "users_update_own_safe_fields" ON public.users;
CREATE POLICY "users_update_own_safe_fields" ON public.users
    FOR UPDATE USING (auth_user_id = auth.uid() OR public.current_app_role() = 'Administrator')
    WITH CHECK (
        public.current_app_role() = 'Administrator'
        OR (
            auth_user_id = auth.uid()
            AND role = (SELECT u.role FROM public.users u WHERE u.auth_user_id = auth.uid())
            AND account_status = (SELECT u.account_status FROM public.users u WHERE u.auth_user_id = auth.uid())
        )
    );

DROP POLICY IF EXISTS "users_admin_insert" ON public.users;
CREATE POLICY "users_admin_insert" ON public.users
    FOR INSERT WITH CHECK (public.current_app_role() = 'Administrator');

DROP POLICY IF EXISTS "users_admin_delete" ON public.users;
CREATE POLICY "users_admin_delete" ON public.users
    FOR DELETE USING (public.current_app_role() = 'Administrator');

-- ============================================================================
-- 3. CUSTOMERS POLICIES
-- ============================================================================
DROP POLICY IF EXISTS "customers_select" ON public.customers;
CREATE POLICY "customers_select" ON public.customers
    FOR SELECT USING (
        public.current_app_role() = 'Administrator'
        OR user_id = public.current_app_user_id()
        OR (
            public.current_app_role() = 'Employee'
            AND customer_id IN (
                SELECT l.customer_id FROM public.lifts l WHERE l.assigned_employee = public.current_employee_id()
                UNION
                SELECT cmp.customer_id FROM public.complaints cmp WHERE cmp.assigned_employee = public.current_employee_id()
                UNION
                SELECT s.customer_id FROM public.services s WHERE s.employee_id = public.current_employee_id() AND s.customer_id IS NOT NULL
            )
        )
    );

DROP POLICY IF EXISTS "customers_update_own_or_admin" ON public.customers;
CREATE POLICY "customers_update_own_or_admin" ON public.customers
    FOR UPDATE USING (
        public.current_app_role() = 'Administrator'
        OR user_id = public.current_app_user_id()
    );

DROP POLICY IF EXISTS "customers_admin_insert" ON public.customers;
CREATE POLICY "customers_admin_insert" ON public.customers
    FOR INSERT WITH CHECK (public.current_app_role() = 'Administrator');

DROP POLICY IF EXISTS "customers_admin_delete" ON public.customers;
CREATE POLICY "customers_admin_delete" ON public.customers
    FOR DELETE USING (public.current_app_role() = 'Administrator');

-- ============================================================================
-- 4. EMPLOYEES POLICIES
-- ============================================================================
DROP POLICY IF EXISTS "employees_select" ON public.employees;
CREATE POLICY "employees_select" ON public.employees
    FOR SELECT USING (
        public.current_app_role() = 'Administrator'
        OR user_id = public.current_app_user_id()
    );

DROP POLICY IF EXISTS "employees_admin_all" ON public.employees;
CREATE POLICY "employees_admin_all" ON public.employees
    FOR ALL USING (public.current_app_role() = 'Administrator')
    WITH CHECK (public.current_app_role() = 'Administrator');

-- ============================================================================
-- 5. LIFT MODELS POLICIES (Public Brochure Read, Admin Manage)
-- ============================================================================
DROP POLICY IF EXISTS "lift_models_public_select" ON public.lift_models;
CREATE POLICY "lift_models_public_select" ON public.lift_models
    FOR SELECT USING (true);

DROP POLICY IF EXISTS "lift_models_admin_write" ON public.lift_models;
CREATE POLICY "lift_models_admin_write" ON public.lift_models
    FOR ALL USING (public.current_app_role() = 'Administrator')
    WITH CHECK (public.current_app_role() = 'Administrator');

-- ============================================================================
-- 6. LIFTS POLICIES
-- ============================================================================
DROP POLICY IF EXISTS "lifts_select" ON public.lifts;
CREATE POLICY "lifts_select" ON public.lifts
    FOR SELECT USING (
        public.current_app_role() = 'Administrator'
        OR customer_id = public.current_customer_id()
        OR assigned_employee = public.current_employee_id()
    );

DROP POLICY IF EXISTS "lifts_admin_write" ON public.lifts;
CREATE POLICY "lifts_admin_write" ON public.lifts
    FOR ALL USING (public.current_app_role() = 'Administrator')
    WITH CHECK (public.current_app_role() = 'Administrator');

-- ============================================================================
-- 7. LIFT CUSTOMIZATIONS POLICIES
-- ============================================================================
DROP POLICY IF EXISTS "customizations_select" ON public.lift_customizations;
CREATE POLICY "customizations_select" ON public.lift_customizations
    FOR SELECT USING (
        public.current_app_role() = 'Administrator'
        OR customer_id = public.current_customer_id()
    );

DROP POLICY IF EXISTS "customizations_customer_insert" ON public.lift_customizations;
CREATE POLICY "customizations_customer_insert" ON public.lift_customizations
    FOR INSERT WITH CHECK (
        public.current_app_role() = 'Administrator'
        OR customer_id = public.current_customer_id()
    );

DROP POLICY IF EXISTS "customizations_customer_delete" ON public.lift_customizations;
CREATE POLICY "customizations_customer_delete" ON public.lift_customizations
    FOR DELETE USING (
        public.current_app_role() = 'Administrator'
        OR customer_id = public.current_customer_id()
    );

-- ============================================================================
-- 8. QUOTATION REQUESTS POLICIES
-- ============================================================================
DROP POLICY IF EXISTS "quotations_select" ON public.quotation_requests;
CREATE POLICY "quotations_select" ON public.quotation_requests
    FOR SELECT USING (
        public.current_app_role() = 'Administrator'
        OR customer_id = public.current_customer_id()
        OR assigned_employee = public.current_employee_id()
    );

-- Allow authenticated customers (or public inquiry submissions) to create quotation requests safely
DROP POLICY IF EXISTS "quotations_insert" ON public.quotation_requests;
CREATE POLICY "quotations_insert" ON public.quotation_requests
    FOR INSERT WITH CHECK (
        public.current_app_role() = 'Administrator'
        OR customer_id = public.current_customer_id()
        OR (auth.uid() IS NULL AND customer_id IS NULL)
    );

DROP POLICY IF EXISTS "quotations_admin_update" ON public.quotation_requests;
CREATE POLICY "quotations_admin_update" ON public.quotation_requests
    FOR UPDATE USING (public.current_app_role() = 'Administrator');

DROP POLICY IF EXISTS "quotations_admin_delete" ON public.quotation_requests;
CREATE POLICY "quotations_admin_delete" ON public.quotation_requests
    FOR DELETE USING (public.current_app_role() = 'Administrator');

-- ============================================================================
-- 9. COMPLAINTS POLICIES
-- ============================================================================
DROP POLICY IF EXISTS "complaints_select" ON public.complaints;
CREATE POLICY "complaints_select" ON public.complaints
    FOR SELECT USING (
        public.current_app_role() = 'Administrator'
        OR customer_id = public.current_customer_id()
        OR assigned_employee = public.current_employee_id()
    );

DROP POLICY IF EXISTS "complaints_customer_insert" ON public.complaints;
CREATE POLICY "complaints_customer_insert" ON public.complaints
    FOR INSERT WITH CHECK (
        public.current_app_role() = 'Administrator'
        OR customer_id = public.current_customer_id()
    );

DROP POLICY IF EXISTS "complaints_update" ON public.complaints;
CREATE POLICY "complaints_update" ON public.complaints
    FOR UPDATE USING (
        public.current_app_role() = 'Administrator'
        OR assigned_employee = public.current_employee_id()
    );

DROP POLICY IF EXISTS "complaints_admin_delete" ON public.complaints;
CREATE POLICY "complaints_admin_delete" ON public.complaints
    FOR DELETE USING (public.current_app_role() = 'Administrator');

-- ============================================================================
-- 10. SERVICES POLICIES
-- ============================================================================
DROP POLICY IF EXISTS "services_select" ON public.services;
CREATE POLICY "services_select" ON public.services
    FOR SELECT USING (
        public.current_app_role() = 'Administrator'
        OR customer_id = public.current_customer_id()
        OR employee_id = public.current_employee_id()
    );

DROP POLICY IF EXISTS "services_insert" ON public.services;
CREATE POLICY "services_insert" ON public.services
    FOR INSERT WITH CHECK (
        public.current_app_role() = 'Administrator'
        OR customer_id = public.current_customer_id()
        OR (auth.uid() IS NULL AND customer_id IS NULL)
    );

DROP POLICY IF EXISTS "services_update" ON public.services;
CREATE POLICY "services_update" ON public.services
    FOR UPDATE USING (
        public.current_app_role() = 'Administrator'
        OR employee_id = public.current_employee_id()
    );

DROP POLICY IF EXISTS "services_admin_delete" ON public.services;
CREATE POLICY "services_admin_delete" ON public.services
    FOR DELETE USING (public.current_app_role() = 'Administrator');

-- ============================================================================
-- 11. ATTENDANCE POLICIES
-- ============================================================================
DROP POLICY IF EXISTS "attendance_select" ON public.attendance;
CREATE POLICY "attendance_select" ON public.attendance
    FOR SELECT USING (
        public.current_app_role() = 'Administrator'
        OR employee_id = public.current_employee_id()
    );

DROP POLICY IF EXISTS "attendance_employee_insert" ON public.attendance;
CREATE POLICY "attendance_employee_insert" ON public.attendance
    FOR INSERT WITH CHECK (
        public.current_app_role() = 'Administrator'
        OR employee_id = public.current_employee_id()
    );

DROP POLICY IF EXISTS "attendance_employee_update" ON public.attendance;
CREATE POLICY "attendance_employee_update" ON public.attendance
    FOR UPDATE USING (
        public.current_app_role() = 'Administrator'
        OR employee_id = public.current_employee_id()
    );

-- ============================================================================
-- 12. INVOICES & PAYMENTS POLICIES
-- ============================================================================
DROP POLICY IF EXISTS "invoices_select" ON public.invoices;
CREATE POLICY "invoices_select" ON public.invoices
    FOR SELECT USING (
        public.current_app_role() = 'Administrator'
        OR customer_id = public.current_customer_id()
    );

DROP POLICY IF EXISTS "invoices_admin_write" ON public.invoices;
CREATE POLICY "invoices_admin_write" ON public.invoices
    FOR ALL USING (public.current_app_role() = 'Administrator')
    WITH CHECK (public.current_app_role() = 'Administrator');

DROP POLICY IF EXISTS "payments_select" ON public.payments;
CREATE POLICY "payments_select" ON public.payments
    FOR SELECT USING (
        public.current_app_role() = 'Administrator'
        OR customer_id = public.current_customer_id()
    );

-- Note: Payments are verified and inserted/updated strictly via server-side secret key
DROP POLICY IF EXISTS "payments_admin_write" ON public.payments;
CREATE POLICY "payments_admin_write" ON public.payments
    FOR ALL USING (public.current_app_role() = 'Administrator')
    WITH CHECK (public.current_app_role() = 'Administrator');

-- ============================================================================
-- 13. NOTIFICATIONS POLICIES
-- ============================================================================
DROP POLICY IF EXISTS "notifications_select_own" ON public.notifications;
CREATE POLICY "notifications_select_own" ON public.notifications
    FOR SELECT USING (
        user_id = public.current_app_user_id()
        OR public.current_app_role() = 'Administrator'
    );

DROP POLICY IF EXISTS "notifications_update_own" ON public.notifications;
CREATE POLICY "notifications_update_own" ON public.notifications
    FOR UPDATE USING (
        user_id = public.current_app_user_id()
        OR public.current_app_role() = 'Administrator'
    );

DROP POLICY IF EXISTS "notifications_admin_insert" ON public.notifications;
CREATE POLICY "notifications_admin_insert" ON public.notifications
    FOR INSERT WITH CHECK (public.current_app_role() = 'Administrator');

-- ============================================================================
-- 14. DOCUMENTS POLICIES
-- ============================================================================
DROP POLICY IF EXISTS "documents_select" ON public.documents;
CREATE POLICY "documents_select" ON public.documents
    FOR SELECT USING (
        public.current_app_role() = 'Administrator'
        OR user_id = public.current_app_user_id()
        OR (
            public.current_app_role() = 'Employee'
            AND lift_id IN (SELECT lift_id FROM public.lifts WHERE assigned_employee = public.current_employee_id())
        )
    );

DROP POLICY IF EXISTS "documents_insert_own_or_staff" ON public.documents;
CREATE POLICY "documents_insert_own_or_staff" ON public.documents
    FOR INSERT WITH CHECK (
        public.current_app_role() IN ('Administrator', 'Employee', 'Customer')
        AND user_id = public.current_app_user_id()
    );

-- ============================================================================
-- 15. CONTACT MESSAGES POLICIES
-- ============================================================================
DROP POLICY IF EXISTS "contact_messages_public_insert" ON public.contact_messages;
CREATE POLICY "contact_messages_public_insert" ON public.contact_messages
    FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "contact_messages_admin_read_update" ON public.contact_messages;
CREATE POLICY "contact_messages_admin_read_update" ON public.contact_messages
    FOR ALL USING (public.current_app_role() = 'Administrator')
    WITH CHECK (public.current_app_role() = 'Administrator');

-- ============================================================================
-- 16. SUPPORT MESSAGES, COMPANY SETTINGS & ACTIVITY LOGS
-- ============================================================================
DROP POLICY IF EXISTS "support_messages_select" ON public.support_messages;
CREATE POLICY "support_messages_select" ON public.support_messages
    FOR SELECT USING (
        public.current_app_role() IN ('Administrator', 'Employee')
        OR customer_id = public.current_customer_id()
    );

DROP POLICY IF EXISTS "support_messages_insert" ON public.support_messages;
CREATE POLICY "support_messages_insert" ON public.support_messages
    FOR INSERT WITH CHECK (
        public.current_app_role() IN ('Administrator', 'Employee')
        OR customer_id = public.current_customer_id()
    );

DROP POLICY IF EXISTS "company_settings_select" ON public.company_settings;
CREATE POLICY "company_settings_select" ON public.company_settings
    FOR SELECT USING (true);

DROP POLICY IF EXISTS "company_settings_admin_write" ON public.company_settings;
CREATE POLICY "company_settings_admin_write" ON public.company_settings
    FOR ALL USING (public.current_app_role() = 'Administrator')
    WITH CHECK (public.current_app_role() = 'Administrator');

DROP POLICY IF EXISTS "activity_logs_admin_select" ON public.activity_logs;
CREATE POLICY "activity_logs_admin_select" ON public.activity_logs
    FOR SELECT USING (public.current_app_role() = 'Administrator');

-- ============================================================================
-- 17. SUPABASE STORAGE BUCKETS & POLICIES
-- ============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES
    ('profile-images', 'profile-images', false),
    ('employee-documents', 'employee-documents', false),
    ('customer-documents', 'customer-documents', false),
    ('lift-images', 'lift-images', true),
    ('lift-models', 'lift-models', true),
    ('invoices', 'invoices', false),
    ('service-reports', 'service-reports', false),
    ('company-assets', 'company-assets', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "public_product_buckets_read" ON storage.objects;
CREATE POLICY "public_product_buckets_read" ON storage.objects
    FOR SELECT USING (bucket_id IN ('lift-images', 'lift-models', 'company-assets'));

DROP POLICY IF EXISTS "admin_all_storage" ON storage.objects;
CREATE POLICY "admin_all_storage" ON storage.objects
    FOR ALL USING (public.current_app_role() = 'Administrator')
    WITH CHECK (public.current_app_role() = 'Administrator');

DROP POLICY IF EXISTS "authenticated_user_own_storage" ON storage.objects;
CREATE POLICY "authenticated_user_own_storage" ON storage.objects
    FOR ALL USING (
        auth.uid() IS NOT NULL
        AND bucket_id IN ('profile-images', 'customer-documents', 'employee-documents', 'service-reports')
        AND (storage.foldername(name))[1] = auth.uid()::text
    )
    WITH CHECK (
        auth.uid() IS NOT NULL
        AND bucket_id IN ('profile-images', 'customer-documents', 'employee-documents', 'service-reports')
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

-- ============================================================================
-- 18. REALTIME PUBLICATION
-- ============================================================================
DO $$
BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.complaints;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.services;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.quotation_requests;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.support_messages;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
