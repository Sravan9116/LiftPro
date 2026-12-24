-- ============================================================================
-- LAVISH — Enterprise ERP Row Level Security, Storage & Realtime Migration 004
-- ============================================================================

DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'roles', 'permissions', 'role_permissions',
        'departments', 'designations', 'branches', 'work_locations', 'shifts',
        'employee_shifts', 'employee_documents', 'employee_performance',
        'attendance_breaks', 'attendance_locations', 'attendance_corrections',
        'leave_types', 'leave_balances', 'leave_requests', 'holidays',
        'salary_structures', 'payroll', 'payslips', 'expenses',
        'customer_enquiries', 'installations', 'installation_progress',
        'service_assignments', 'service_reports', 'amc_contracts', 'maintenance_schedules',
        'suppliers', 'inventory', 'purchase_orders', 'material_requests', 'stock_transactions',
        'invoice_items', 'feedback', 'announcements', 'notification_preferences'
    ]
    LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
    END LOOP;
END $$;

-- Read-only org reference policies for authenticated users
DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY['roles', 'permissions', 'departments', 'designations', 'branches', 'shifts', 'leave_types', 'holidays']
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS "ref_%I_read" ON public.%I;', tbl, tbl);
        EXECUTE format('CREATE POLICY "ref_%I_read" ON public.%I FOR SELECT USING (auth.uid() IS NOT NULL);', tbl, tbl);
        EXECUTE format('DROP POLICY IF EXISTS "ref_%I_admin" ON public.%I;', tbl, tbl);
        EXECUTE format('CREATE POLICY "ref_%I_admin" ON public.%I FOR ALL USING (public.is_admin_role()) WITH CHECK (public.is_admin_role());', tbl, tbl);
    END LOOP;
END $$;

-- Role permissions read/admin write
DROP POLICY IF EXISTS "role_perms_read" ON public.role_permissions;
CREATE POLICY "role_perms_read" ON public.role_permissions FOR SELECT USING (auth.uid() IS NOT NULL);
DROP POLICY IF EXISTS "role_perms_superadmin" ON public.role_permissions;
CREATE POLICY "role_perms_superadmin" ON public.role_permissions FOR ALL
    USING (public.current_app_role() = 'Super Administrator')
    WITH CHECK (public.current_app_role() = 'Super Administrator');

-- Strict Employee Personal / Salary / Payroll Isolation Policies
DROP POLICY IF EXISTS "emp_docs_policy" ON public.employee_documents;
CREATE POLICY "emp_docs_policy" ON public.employee_documents FOR SELECT USING (
    public.is_admin_role() OR employee_id = public.current_employee_id()
);

DROP POLICY IF EXISTS "emp_perf_policy" ON public.employee_performance;
CREATE POLICY "emp_perf_policy" ON public.employee_performance FOR SELECT USING (
    public.is_admin_role() OR employee_id = public.current_employee_id()
);

DROP POLICY IF EXISTS "salary_struct_policy" ON public.salary_structures;
CREATE POLICY "salary_struct_policy" ON public.salary_structures FOR SELECT USING (
    public.is_admin_role() OR employee_id = public.current_employee_id()
);

DROP POLICY IF EXISTS "payroll_policy" ON public.payroll;
CREATE POLICY "payroll_policy" ON public.payroll FOR SELECT USING (
    public.is_admin_role() OR employee_id = public.current_employee_id()
);

DROP POLICY IF EXISTS "payslips_policy" ON public.payslips;
CREATE POLICY "payslips_policy" ON public.payslips FOR SELECT USING (
    public.is_admin_role() OR employee_id = public.current_employee_id()
);

-- Leave & Attendance Extensions Policies
DROP POLICY IF EXISTS "leave_balances_own" ON public.leave_balances;
CREATE POLICY "leave_balances_own" ON public.leave_balances FOR SELECT USING (
    public.is_admin_role() OR employee_id = public.current_employee_id()
);

DROP POLICY IF EXISTS "leave_requests_own" ON public.leave_requests;
CREATE POLICY "leave_requests_own" ON public.leave_requests FOR ALL USING (
    public.is_admin_role() OR employee_id = public.current_employee_id()
) WITH CHECK (
    public.is_admin_role() OR employee_id = public.current_employee_id()
);

DROP POLICY IF EXISTS "att_breaks_own" ON public.attendance_breaks;
CREATE POLICY "att_breaks_own" ON public.attendance_breaks FOR ALL USING (
    public.is_admin_role() OR employee_id = public.current_employee_id()
) WITH CHECK (
    public.is_admin_role() OR employee_id = public.current_employee_id()
);

DROP POLICY IF EXISTS "att_corrections_own" ON public.attendance_corrections;
CREATE POLICY "att_corrections_own" ON public.attendance_corrections FOR ALL USING (
    public.is_admin_role() OR employee_id = public.current_employee_id()
) WITH CHECK (
    public.is_admin_role() OR employee_id = public.current_employee_id()
);

DROP POLICY IF EXISTS "att_locations_own" ON public.attendance_locations;
CREATE POLICY "att_locations_own" ON public.attendance_locations FOR SELECT USING (
    public.is_admin_role() OR employee_id = public.current_employee_id()
);

-- Installations & AMC Policies
DROP POLICY IF EXISTS "installations_select" ON public.installations;
CREATE POLICY "installations_select" ON public.installations FOR SELECT USING (
    public.is_admin_role()
    OR customer_id = public.current_customer_id()
    OR lead_engineer_id = public.current_employee_id()
);

DROP POLICY IF EXISTS "install_progress_select" ON public.installation_progress;
CREATE POLICY "install_progress_select" ON public.installation_progress FOR SELECT USING (
    public.is_admin_role()
    OR installation_id IN (
        SELECT installation_id FROM public.installations
        WHERE customer_id = public.current_customer_id() OR lead_engineer_id = public.current_employee_id()
    )
);

DROP POLICY IF EXISTS "amc_contracts_select" ON public.amc_contracts;
CREATE POLICY "amc_contracts_select" ON public.amc_contracts FOR SELECT USING (
    public.is_admin_role()
    OR customer_id = public.current_customer_id()
    OR assigned_technician = public.current_employee_id()
);

DROP POLICY IF EXISTS "announcements_read" ON public.announcements;
CREATE POLICY "announcements_read" ON public.announcements FOR SELECT USING (
    public.is_admin_role()
    OR target_audience = 'All'
    OR (target_audience = 'Employees' AND public.current_app_role() = 'Employee')
    OR (target_audience = 'Customers' AND public.current_app_role() = 'Customer')
);

DROP POLICY IF EXISTS "notif_pref_own" ON public.notification_preferences;
CREATE POLICY "notif_pref_own" ON public.notification_preferences FOR ALL USING (
    user_id = public.current_app_user_id() OR public.is_admin_role()
) WITH CHECK (
    user_id = public.current_app_user_id() OR public.is_admin_role()
);

-- Inventory, Suppliers, Purchase Orders, Expenses admin policies (Employees can read inventory/material requests)
DROP POLICY IF EXISTS "inventory_staff_read" ON public.inventory;
CREATE POLICY "inventory_staff_read" ON public.inventory FOR SELECT USING (
    public.is_admin_role() OR public.current_app_role() = 'Employee'
);
DROP POLICY IF EXISTS "material_requests_own" ON public.material_requests;
CREATE POLICY "material_requests_own" ON public.material_requests FOR ALL USING (
    public.is_admin_role() OR employee_id = public.current_employee_id()
) WITH CHECK (
    public.is_admin_role() OR employee_id = public.current_employee_id()
);

-- Admin all-access helper policies across ERP tables
DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'work_locations', 'employee_shifts', 'employee_documents', 'employee_performance',
        'salary_structures', 'payroll', 'payslips', 'expenses',
        'customer_enquiries', 'installations', 'installation_progress',
        'service_assignments', 'service_reports', 'amc_contracts', 'maintenance_schedules',
        'suppliers', 'inventory', 'purchase_orders', 'stock_transactions',
        'invoice_items', 'feedback', 'announcements'
    ]
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS "erp_admin_%I" ON public.%I;', tbl, tbl);
        EXECUTE format('CREATE POLICY "erp_admin_%I" ON public.%I FOR ALL USING (public.is_admin_role()) WITH CHECK (public.is_admin_role());', tbl, tbl);
    END LOOP;
END $$;

-- ============================================================================
-- STORAGE BUCKETS FOR ALL PRIVATE ERP MEDIA & PUBLIC BRAND ASSETS
-- ============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES
    ('employee-profile-images', 'employee-profile-images', false),
    ('attendance-photos', 'attendance-photos', false),
    ('installation-images', 'installation-images', false),
    ('complaint-images', 'complaint-images', false),
    ('salary-slips', 'salary-slips', false),
    ('quotation-documents', 'quotation-documents', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "authenticated_erp_own_storage" ON storage.objects;
CREATE POLICY "authenticated_erp_own_storage" ON storage.objects
    FOR ALL USING (
        auth.uid() IS NOT NULL
        AND bucket_id IN (
            'employee-profile-images', 'attendance-photos', 'installation-images',
            'complaint-images', 'salary-slips', 'quotation-documents'
        )
        AND (storage.foldername(name))[1] = auth.uid()::text
    )
    WITH CHECK (
        auth.uid() IS NOT NULL
        AND bucket_id IN (
            'employee-profile-images', 'attendance-photos', 'installation-images',
            'complaint-images', 'salary-slips', 'quotation-documents'
        )
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

-- ============================================================================
-- SUPABASE REALTIME PUBLICATION FOR LIVE ERP WORKFLOWS
-- ============================================================================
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
            EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I;', rt_tbl);
        EXCEPTION WHEN duplicate_object THEN NULL;
        END;
    END LOOP;
END $$;
