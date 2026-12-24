-- >>> database/schema.sql
-- ============================================================================
-- LAVISH â€” Customized Elevator Solutions
-- Supabase PostgreSQL Schema Migration (schema.sql)
-- Safe to execute idempotently on Supabase PostgreSQL 15+
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. USERS (Application profile linked 1:1 with auth.users; NO passwords stored)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.users (
    user_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    auth_user_id   UUID UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name      TEXT NOT NULL,
    email          TEXT UNIQUE NOT NULL,
    phone          TEXT,
    role           TEXT NOT NULL DEFAULT 'Customer'
                   CHECK (role IN ('Administrator', 'Employee', 'Customer')),
    profile_image  TEXT,
    account_status TEXT NOT NULL DEFAULT 'Active'
                   CHECK (account_status IN ('Active', 'Inactive', 'Pending', 'Suspended')),
    last_login     TIMESTAMPTZ,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_users_auth_user_id ON public.users(auth_user_id);
CREATE INDEX IF NOT EXISTS idx_users_email ON public.users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON public.users(role);

-- ============================================================================
-- 2. CUSTOMERS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.customers (
    customer_id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id              UUID UNIQUE NOT NULL REFERENCES public.users(user_id) ON DELETE CASCADE,
    customer_code        TEXT UNIQUE,
    company_name         TEXT,
    building_name        TEXT,
    contact_person       TEXT,
    gst_number           TEXT,
    address              TEXT,
    city                 TEXT,
    state                TEXT,
    pincode              TEXT,
    installation_address TEXT,
    customer_type        TEXT NOT NULL DEFAULT 'Residential'
                         CHECK (customer_type IN ('Residential', 'Commercial', 'Industrial', 'Hospitality', 'Healthcare')),
    amc_plan             TEXT NOT NULL DEFAULT 'None',
    amc_status           TEXT NOT NULL DEFAULT 'None'
                         CHECK (amc_status IN ('Active', 'Expired', 'Pending Renewal', 'None')),
    amc_expiry           DATE,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_customers_user_id ON public.customers(user_id);

-- ============================================================================
-- 3. EMPLOYEES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.employees (
    employee_id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID UNIQUE NOT NULL REFERENCES public.users(user_id) ON DELETE CASCADE,
    employee_code   TEXT UNIQUE NOT NULL,
    department      TEXT NOT NULL DEFAULT 'Field Engineering',
    designation     TEXT NOT NULL DEFAULT 'Elevator Technician',
    joining_date    DATE NOT NULL DEFAULT CURRENT_DATE,
    salary          NUMERIC(12, 2),
    employee_status TEXT NOT NULL DEFAULT 'Active'
                    CHECK (employee_status IN ('Active', 'On Leave', 'Inactive', 'Pending Approval')),
    rating          NUMERIC(3, 2) DEFAULT 5.00,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_employees_user_id ON public.employees(user_id);
CREATE INDEX IF NOT EXISTS idx_employees_status ON public.employees(employee_status);

-- ============================================================================
-- 4. LIFT MODELS (Product Catalogue & Customization Pricing Config)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.lift_models (
    model_id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    model_slug          TEXT UNIQUE NOT NULL,
    model_name          TEXT NOT NULL,
    category            TEXT NOT NULL,
    description         TEXT NOT NULL,
    capacity            TEXT NOT NULL,
    speed               TEXT NOT NULL,
    floors_supported    TEXT NOT NULL DEFAULT 'G+1 to G+20',
    door_configuration  TEXT NOT NULL DEFAULT 'Automatic Centre Opening',
    available_finishes  JSONB NOT NULL DEFAULT '[]'::jsonb,
    model_image         TEXT,
    model_3d_url        TEXT,
    base_price          NUMERIC(14, 2),
    pricing_rules       JSONB NOT NULL DEFAULT '{}'::jsonb,
    specifications      JSONB NOT NULL DEFAULT '{}'::jsonb,
    availability_status TEXT NOT NULL DEFAULT 'Available'
                        CHECK (availability_status IN ('Available', 'Custom Order', 'Discontinued')),
    sort_order          INT NOT NULL DEFAULT 0,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lift_models_slug ON public.lift_models(model_slug);
CREATE INDEX IF NOT EXISTS idx_lift_models_status ON public.lift_models(availability_status);

-- ============================================================================
-- 5. LIFTS (Installed / Active Customer Elevators)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.lifts (
    lift_id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id       UUID NOT NULL REFERENCES public.customers(customer_id) ON DELETE CASCADE,
    model_id          UUID REFERENCES public.lift_models(model_id) ON DELETE SET NULL,
    assigned_employee UUID REFERENCES public.employees(employee_id) ON DELETE SET NULL,
    lift_name         TEXT NOT NULL,
    lift_model        TEXT NOT NULL,
    lift_type         TEXT NOT NULL,
    capacity          TEXT NOT NULL,
    speed             TEXT NOT NULL,
    floors            INT NOT NULL DEFAULT 4 CHECK (floors > 0),
    installation_date DATE,
    warranty_expiry   DATE,
    lift_status       TEXT NOT NULL DEFAULT 'Active'
                      CHECK (lift_status IN ('Active', 'Under Maintenance', 'Fault Reported', 'Installing', 'Decommissioned')),
    location          TEXT,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lifts_customer_id ON public.lifts(customer_id);
CREATE INDEX IF NOT EXISTS idx_lifts_assigned_employee ON public.lifts(assigned_employee);
CREATE INDEX IF NOT EXISTS idx_lifts_status ON public.lifts(lift_status);

-- ============================================================================
-- 6. LIFT CUSTOMIZATIONS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.lift_customizations (
    customization_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id      UUID NOT NULL REFERENCES public.customers(customer_id) ON DELETE CASCADE,
    model_id         UUID NOT NULL REFERENCES public.lift_models(model_id) ON DELETE CASCADE,
    configuration    JSONB NOT NULL,
    estimated_price  NUMERIC(14, 2),
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_customizations_customer_id ON public.lift_customizations(customer_id);

-- ============================================================================
-- 7. QUOTATION REQUESTS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.quotation_requests (
    quotation_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    quotation_number  TEXT UNIQUE,
    customer_id       UUID REFERENCES public.customers(customer_id) ON DELETE SET NULL,
    model_id          UUID REFERENCES public.lift_models(model_id) ON DELETE SET NULL,
    customization_id  UUID REFERENCES public.lift_customizations(customization_id) ON DELETE SET NULL,
    requester_name    TEXT,
    requester_email   TEXT,
    requester_phone   TEXT,
    requirements      JSONB NOT NULL DEFAULT '{}'::jsonb,
    quoted_amount     NUMERIC(14, 2),
    quotation_status  TEXT NOT NULL DEFAULT 'Pending'
                      CHECK (quotation_status IN ('Pending', 'Under Review', 'Quoted', 'Approved', 'Rejected', 'Converted')),
    assigned_employee UUID REFERENCES public.employees(employee_id) ON DELETE SET NULL,
    admin_notes       TEXT,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_quotations_customer_id ON public.quotation_requests(customer_id);
CREATE INDEX IF NOT EXISTS idx_quotations_status ON public.quotation_requests(quotation_status);

-- ============================================================================
-- 8. COMPLAINTS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.complaints (
    complaint_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    complaint_number  TEXT UNIQUE,
    customer_id       UUID NOT NULL REFERENCES public.customers(customer_id) ON DELETE CASCADE,
    lift_id           UUID REFERENCES public.lifts(lift_id) ON DELETE SET NULL,
    complaint_title   TEXT NOT NULL,
    description       TEXT NOT NULL,
    priority          TEXT NOT NULL DEFAULT 'Medium'
                      CHECK (priority IN ('Low', 'Medium', 'High', 'Emergency')),
    complaint_status  TEXT NOT NULL DEFAULT 'Pending'
                      CHECK (complaint_status IN ('Pending', 'Assigned', 'In Progress', 'Resolved', 'Closed')),
    assigned_employee UUID REFERENCES public.employees(employee_id) ON DELETE SET NULL,
    resolution_notes  TEXT,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    resolved_at       TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_complaints_customer_id ON public.complaints(customer_id);
CREATE INDEX IF NOT EXISTS idx_complaints_assigned_employee ON public.complaints(assigned_employee);
CREATE INDEX IF NOT EXISTS idx_complaints_status ON public.complaints(complaint_status);

-- ============================================================================
-- 9. SERVICES (Installations, Maintenance, Modernization, Inspections, Repairs)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.services (
    service_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    service_number    TEXT UNIQUE,
    lift_id           UUID REFERENCES public.lifts(lift_id) ON DELETE SET NULL,
    customer_id       UUID REFERENCES public.customers(customer_id) ON DELETE CASCADE,
    employee_id       UUID REFERENCES public.employees(employee_id) ON DELETE SET NULL,
    service_type      TEXT NOT NULL,
    scheduled_date    TIMESTAMPTZ,
    completed_date    TIMESTAMPTZ,
    service_status    TEXT NOT NULL DEFAULT 'Requested'
                      CHECK (service_status IN ('Requested', 'Scheduled', 'In Progress', 'Completed', 'Cancelled')),
    service_notes     TEXT,
    before_image_url  TEXT,
    after_image_url   TEXT,
    proof_image_url   TEXT,
    report_url        TEXT,
    requester_name    TEXT,
    requester_email   TEXT,
    requester_phone   TEXT,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_services_customer_id ON public.services(customer_id);
CREATE INDEX IF NOT EXISTS idx_services_employee_id ON public.services(employee_id);
CREATE INDEX IF NOT EXISTS idx_services_status ON public.services(service_status);

-- ============================================================================
-- 10. ATTENDANCE
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.attendance (
    attendance_id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id       UUID NOT NULL REFERENCES public.employees(employee_id) ON DELETE CASCADE,
    attendance_date   DATE NOT NULL DEFAULT CURRENT_DATE,
    check_in          TIMESTAMPTZ,
    check_out         TIMESTAMPTZ,
    working_hours     NUMERIC(5, 2),
    attendance_status TEXT NOT NULL DEFAULT 'Present'
                      CHECK (attendance_status IN ('Present', 'Absent', 'Half Day', 'On Leave')),
    notes             TEXT,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (employee_id, attendance_date)
);

CREATE INDEX IF NOT EXISTS idx_attendance_employee_id ON public.attendance(employee_id);
CREATE INDEX IF NOT EXISTS idx_attendance_date ON public.attendance(attendance_date);

-- ============================================================================
-- 11. INVOICES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.invoices (
    invoice_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id     UUID NOT NULL REFERENCES public.customers(customer_id) ON DELETE CASCADE,
    lift_id         UUID REFERENCES public.lifts(lift_id) ON DELETE SET NULL,
    invoice_number  TEXT UNIQUE NOT NULL,
    invoice_type    TEXT NOT NULL DEFAULT 'Service'
                    CHECK (invoice_type IN ('Installation', 'AMC', 'Service', 'Repair', 'Modernization')),
    description     TEXT,
    amount          NUMERIC(14, 2) NOT NULL CHECK (amount >= 0),
    tax_amount      NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
    total_amount    NUMERIC(14, 2) NOT NULL CHECK (total_amount >= 0),
    due_date        DATE NOT NULL,
    payment_status  TEXT NOT NULL DEFAULT 'Unpaid'
                    CHECK (payment_status IN ('Unpaid', 'Pending', 'Paid', 'Overdue', 'Cancelled')),
    invoice_pdf_url TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_invoices_customer_id ON public.invoices(customer_id);
CREATE INDEX IF NOT EXISTS idx_invoices_status ON public.invoices(payment_status);

-- ============================================================================
-- 12. PAYMENTS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.payments (
    payment_id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_id            UUID NOT NULL REFERENCES public.invoices(invoice_id) ON DELETE CASCADE,
    customer_id           UUID NOT NULL REFERENCES public.customers(customer_id) ON DELETE CASCADE,
    amount                NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
    currency              TEXT NOT NULL DEFAULT 'INR',
    payment_method        TEXT NOT NULL DEFAULT 'Razorpay',
    razorpay_order_id     TEXT,
    razorpay_payment_id   TEXT,
    transaction_reference TEXT UNIQUE,
    payment_status        TEXT NOT NULL DEFAULT 'Created'
                          CHECK (payment_status IN ('Created', 'Pending', 'Verified', 'Failed', 'Refunded')),
    verified_at           TIMESTAMPTZ,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payments_invoice_id ON public.payments(invoice_id);
CREATE INDEX IF NOT EXISTS idx_payments_customer_id ON public.payments(customer_id);

-- ============================================================================
-- 13. NOTIFICATIONS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.notifications (
    notification_id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id           UUID NOT NULL REFERENCES public.users(user_id) ON DELETE CASCADE,
    title             TEXT NOT NULL,
    message           TEXT NOT NULL,
    notification_type TEXT NOT NULL DEFAULT 'info',
    metadata          JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_read           BOOLEAN NOT NULL DEFAULT false,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON public.notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_unread ON public.notifications(user_id, is_read);

-- ============================================================================
-- 14. DOCUMENTS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.documents (
    document_id    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id        UUID NOT NULL REFERENCES public.users(user_id) ON DELETE CASCADE,
    lift_id        UUID REFERENCES public.lifts(lift_id) ON DELETE SET NULL,
    document_name  TEXT NOT NULL,
    document_url   TEXT NOT NULL,
    storage_bucket TEXT NOT NULL,
    storage_path   TEXT NOT NULL,
    document_type  TEXT NOT NULL,
    uploaded_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_documents_user_id ON public.documents(user_id);

-- ============================================================================
-- 15. CONTACT MESSAGES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.contact_messages (
    message_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name       TEXT NOT NULL,
    email      TEXT NOT NULL,
    phone      TEXT,
    subject    TEXT NOT NULL,
    message    TEXT NOT NULL,
    status     TEXT NOT NULL DEFAULT 'New'
               CHECK (status IN ('New', 'In Review', 'Replied', 'Closed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 16. SUPPORT MESSAGES & COMPANY SETTINGS & ACTIVITY LOGS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.support_messages (
    chat_id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id UUID NOT NULL REFERENCES public.customers(customer_id) ON DELETE CASCADE,
    sender_id   UUID NOT NULL REFERENCES public.users(user_id) ON DELETE CASCADE,
    sender_role TEXT NOT NULL CHECK (sender_role IN ('Administrator', 'Employee', 'Customer')),
    message     TEXT NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_support_messages_customer_id ON public.support_messages(customer_id);

CREATE TABLE IF NOT EXISTS public.company_settings (
    setting_id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_name        TEXT NOT NULL DEFAULT 'LAVISH â€” Customized Elevator Solutions',
    support_email       TEXT NOT NULL DEFAULT '',
    support_phone       TEXT NOT NULL DEFAULT '',
    office_address      TEXT NOT NULL DEFAULT '',
    gst_number          TEXT DEFAULT '',
    email_notifications BOOLEAN NOT NULL DEFAULT true,
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.activity_logs (
    log_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id    UUID REFERENCES public.users(user_id) ON DELETE SET NULL,
    action      TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id   TEXT,
    details     JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at ON public.activity_logs(created_at DESC);


-- >>> database/functions.sql
-- ============================================================================
-- LAVISH â€” Customized Elevator Solutions
-- Database Functions & Triggers (functions.sql)
-- ============================================================================

-- ============================================================================
-- 1. GENERIC UPDATED_AT TRIGGER
-- ============================================================================
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

DO $$
DECLARE
    t TEXT;
BEGIN
    FOREACH t IN ARRAY ARRAY[
        'users', 'customers', 'employees', 'lift_models',
        'lifts', 'quotation_requests', 'services', 'invoices', 'company_settings'
    ]
    LOOP
        EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;', t, t);
        EXECUTE format(
            'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();',
            t, t
        );
    END LOOP;
END $$;

-- ============================================================================
-- 2. SECURITY DEFINER ROLE & IDENTITY HELPERS FOR RLS
-- ============================================================================
CREATE OR REPLACE FUNCTION public.current_app_user_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT user_id
    FROM public.users
    WHERE auth_user_id = auth.uid()
      AND account_status = 'Active'
    LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_app_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT role
    FROM public.users
    WHERE auth_user_id = auth.uid()
      AND account_status = 'Active'
    LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_customer_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT c.customer_id
    FROM public.customers c
    JOIN public.users u ON u.user_id = c.user_id
    WHERE u.auth_user_id = auth.uid()
      AND u.account_status = 'Active'
    LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_employee_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT e.employee_id
    FROM public.employees e
    JOIN public.users u ON u.user_id = e.user_id
    WHERE u.auth_user_id = auth.uid()
      AND u.account_status = 'Active'
    LIMIT 1;
$$;

-- ============================================================================
-- 3. AUTO-CREATE CUSTOMER PROFILE ON PUBLIC SIGNUP / GOOGLE OAUTH
--    SECURITY RULE: Never trusts client-supplied role metadata.
--    Always enforces role = 'Customer'. Admins/Employees are provisioned only
--    by authorized server-side admin operations.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id       UUID;
    v_full_name     TEXT;
    v_phone         TEXT;
    v_cust_code     TEXT;
    v_admin         RECORD;
    v_existing_role TEXT;
BEGIN
    v_full_name := COALESCE(
        NEW.raw_user_meta_data ->> 'full_name',
        NEW.raw_user_meta_data ->> 'name',
        split_part(COALESCE(NEW.email, 'Customer'), '@', 1)
    );
    v_phone := NEW.raw_user_meta_data ->> 'phone';

    -- If an app user already exists for this email (e.g. admin-provisioned), link auth_user_id safely
    SELECT user_id, role INTO v_user_id, v_existing_role
    FROM public.users
    WHERE lower(email) = lower(NEW.email)
    LIMIT 1;

    IF v_user_id IS NOT NULL THEN
        UPDATE public.users
        SET auth_user_id = NEW.id,
            full_name = COALESCE(NULLIF(full_name, ''), v_full_name),
            phone = COALESCE(phone, v_phone),
            updated_at = now()
        WHERE user_id = v_user_id;
    ELSE
        INSERT INTO public.users (
            auth_user_id, full_name, email, phone, role, account_status
        )
        VALUES (
            NEW.id, v_full_name, lower(NEW.email), v_phone, 'Customer', 'Active'
        )
        RETURNING user_id INTO v_user_id;

        v_cust_code := 'CUST-' || upper(substr(replace(v_user_id::text, '-', ''), 1, 6));

        INSERT INTO public.customers (
            user_id, customer_code, contact_person
        )
        VALUES (
            v_user_id, v_cust_code, v_full_name
        )
        ON CONFLICT (user_id) DO NOTHING;

        -- Welcome notification for the new customer
        INSERT INTO public.notifications (user_id, title, message, notification_type)
        VALUES (
            v_user_id,
            'Welcome to LAVISH',
            'Your LAVISH Customer Portal account is active. Explore our 3D brochure or manage your elevators.',
            'welcome'
        );

        -- Notify Administrators about new customer registration
        FOR v_admin IN SELECT user_id FROM public.users WHERE role = 'Administrator' AND account_status = 'Active'
        LOOP
            INSERT INTO public.notifications (user_id, title, message, notification_type, metadata)
            VALUES (
                v_admin.user_id,
                'New Customer Registered',
                v_full_name || ' (' || lower(NEW.email) || ') joined LAVISH.',
                'customer_registration',
                jsonb_build_object('customer_user_id', v_user_id)
            );
        END LOOP;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_new_auth_user();

-- ============================================================================
-- 4. AUTO-CALCULATE ATTENDANCE WORKING HOURS
-- ============================================================================
CREATE OR REPLACE FUNCTION public.calculate_working_hours()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.check_in IS NOT NULL AND NEW.check_out IS NOT NULL AND NEW.check_out >= NEW.check_in THEN
        NEW.working_hours := round((EXTRACT(EPOCH FROM (NEW.check_out - NEW.check_in)) / 3600.0)::numeric, 2);
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_attendance_working_hours ON public.attendance;
CREATE TRIGGER trg_attendance_working_hours
    BEFORE INSERT OR UPDATE ON public.attendance
    FOR EACH ROW
    EXECUTE FUNCTION public.calculate_working_hours();

-- ============================================================================
-- 5. AUTO-NUMBERING & NOTIFICATION TRIGGERS
-- ============================================================================
CREATE OR REPLACE FUNCTION public.assign_reference_numbers()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_suffix TEXT;
BEGIN
    v_suffix := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    IF TG_TABLE_NAME = 'quotation_requests' AND NEW.quotation_number IS NULL THEN
        NEW.quotation_number := 'QT-' || to_char(now(), 'YYMM') || '-' || v_suffix;
    ELSIF TG_TABLE_NAME = 'complaints' AND NEW.complaint_number IS NULL THEN
        NEW.complaint_number := 'CMP-' || to_char(now(), 'YYMM') || '-' || v_suffix;
    ELSIF TG_TABLE_NAME = 'services' AND NEW.service_number IS NULL THEN
        NEW.service_number := 'SRV-' || to_char(now(), 'YYMM') || '-' || v_suffix;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_quotation_number ON public.quotation_requests;
CREATE TRIGGER trg_quotation_number BEFORE INSERT ON public.quotation_requests FOR EACH ROW EXECUTE FUNCTION public.assign_reference_numbers();

DROP TRIGGER IF EXISTS trg_complaint_number ON public.complaints;
CREATE TRIGGER trg_complaint_number BEFORE INSERT ON public.complaints FOR EACH ROW EXECUTE FUNCTION public.assign_reference_numbers();

DROP TRIGGER IF EXISTS trg_service_number ON public.services;
CREATE TRIGGER trg_service_number BEFORE INSERT ON public.services FOR EACH ROW EXECUTE FUNCTION public.assign_reference_numbers();

-- Helper to notify all active administrators
CREATE OR REPLACE FUNCTION public.notify_admins(p_title TEXT, p_message TEXT, p_type TEXT, p_meta JSONB DEFAULT '{}'::jsonb)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_admin RECORD;
BEGIN
    FOR v_admin IN SELECT user_id FROM public.users WHERE role = 'Administrator' AND account_status = 'Active'
    LOOP
        INSERT INTO public.notifications (user_id, title, message, notification_type, metadata)
        VALUES (v_admin.user_id, p_title, p_message, p_type, p_meta);
    END LOOP;
END;
$$;

-- Quotation notifications
CREATE OR REPLACE FUNCTION public.handle_quotation_notifications()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_cust_user_id UUID;
BEGIN
    IF TG_OP = 'INSERT' THEN
        PERFORM public.notify_admins(
            'New Quotation Request',
            'Quotation ' || COALESCE(NEW.quotation_number, '') || ' submitted by ' || COALESCE(NEW.requester_name, 'Customer') || '.',
            'quotation_request',
            jsonb_build_object('quotation_id', NEW.quotation_id)
        );
    ELSIF TG_OP = 'UPDATE' AND NEW.quotation_status IS DISTINCT FROM OLD.quotation_status THEN
        IF NEW.customer_id IS NOT NULL THEN
            SELECT user_id INTO v_cust_user_id FROM public.customers WHERE customer_id = NEW.customer_id;
            IF v_cust_user_id IS NOT NULL THEN
                INSERT INTO public.notifications (user_id, title, message, notification_type, metadata)
                VALUES (
                    v_cust_user_id,
                    'Quotation Status Updated',
                    'Your quotation ' || COALESCE(NEW.quotation_number, '') || ' is now ' || NEW.quotation_status || '.',
                    'quotation_status',
                    jsonb_build_object('quotation_id', NEW.quotation_id, 'status', NEW.quotation_status)
                );
            END IF;
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_quotation_notifications ON public.quotation_requests;
CREATE TRIGGER trg_quotation_notifications
    AFTER INSERT OR UPDATE ON public.quotation_requests
    FOR EACH ROW EXECUTE FUNCTION public.handle_quotation_notifications();

-- Complaint notifications
CREATE OR REPLACE FUNCTION public.handle_complaint_notifications()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_cust_user_id UUID;
    v_emp_user_id  UUID;
BEGIN
    SELECT user_id INTO v_cust_user_id FROM public.customers WHERE customer_id = NEW.customer_id;

    IF TG_OP = 'INSERT' THEN
        PERFORM public.notify_admins(
            'New Complaint Registered',
            '[' || NEW.priority || '] ' || NEW.complaint_title || ' (' || COALESCE(NEW.complaint_number, '') || ')',
            'complaint',
            jsonb_build_object('complaint_id', NEW.complaint_id, 'priority', NEW.priority)
        );
    ELSIF TG_OP = 'UPDATE' THEN
        IF NEW.assigned_employee IS DISTINCT FROM OLD.assigned_employee AND NEW.assigned_employee IS NOT NULL THEN
            SELECT user_id INTO v_emp_user_id FROM public.employees WHERE employee_id = NEW.assigned_employee;
            IF v_emp_user_id IS NOT NULL THEN
                INSERT INTO public.notifications (user_id, title, message, notification_type, metadata)
                VALUES (
                    v_emp_user_id,
                    'New Complaint Assigned',
                    'You were assigned complaint ' || COALESCE(NEW.complaint_number, '') || ': ' || NEW.complaint_title,
                    'task_assignment',
                    jsonb_build_object('complaint_id', NEW.complaint_id)
                );
            END IF;
        END IF;

        IF NEW.complaint_status IS DISTINCT FROM OLD.complaint_status AND v_cust_user_id IS NOT NULL THEN
            INSERT INTO public.notifications (user_id, title, message, notification_type, metadata)
            VALUES (
                v_cust_user_id,
                'Complaint Status Updated',
                'Complaint ' || COALESCE(NEW.complaint_number, '') || ' is now ' || NEW.complaint_status || '.',
                'complaint_status',
                jsonb_build_object('complaint_id', NEW.complaint_id, 'status', NEW.complaint_status)
            );
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_complaint_notifications ON public.complaints;
CREATE TRIGGER trg_complaint_notifications
    AFTER INSERT OR UPDATE ON public.complaints
    FOR EACH ROW EXECUTE FUNCTION public.handle_complaint_notifications();

-- Service notifications
CREATE OR REPLACE FUNCTION public.handle_service_notifications()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_cust_user_id UUID;
    v_emp_user_id  UUID;
BEGIN
    IF NEW.customer_id IS NOT NULL THEN
        SELECT user_id INTO v_cust_user_id FROM public.customers WHERE customer_id = NEW.customer_id;
    END IF;

    IF TG_OP = 'INSERT' THEN
        PERFORM public.notify_admins(
            'New Service Request',
            NEW.service_type || ' requested (' || COALESCE(NEW.service_number, '') || ').',
            'service_request',
            jsonb_build_object('service_id', NEW.service_id)
        );
    ELSIF TG_OP = 'UPDATE' THEN
        IF NEW.employee_id IS DISTINCT FROM OLD.employee_id AND NEW.employee_id IS NOT NULL THEN
            SELECT user_id INTO v_emp_user_id FROM public.employees WHERE employee_id = NEW.employee_id;
            IF v_emp_user_id IS NOT NULL THEN
                INSERT INTO public.notifications (user_id, title, message, notification_type, metadata)
                VALUES (
                    v_emp_user_id,
                    'Service Task Assigned',
                    'Assigned ' || NEW.service_type || ' (' || COALESCE(NEW.service_number, '') || ').',
                    'task_assignment',
                    jsonb_build_object('service_id', NEW.service_id)
                );
            END IF;
        END IF;

        IF NEW.service_status IS DISTINCT FROM OLD.service_status AND v_cust_user_id IS NOT NULL THEN
            INSERT INTO public.notifications (user_id, title, message, notification_type, metadata)
            VALUES (
                v_cust_user_id,
                'Service ' || NEW.service_status,
                NEW.service_type || ' (' || COALESCE(NEW.service_number, '') || ') status: ' || NEW.service_status || '.',
                'service_status',
                jsonb_build_object('service_id', NEW.service_id, 'status', NEW.service_status)
            );
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_service_notifications ON public.services;
CREATE TRIGGER trg_service_notifications
    AFTER INSERT OR UPDATE ON public.services
    FOR EACH ROW EXECUTE FUNCTION public.handle_service_notifications();

-- Invoice notifications
CREATE OR REPLACE FUNCTION public.handle_invoice_notifications()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_cust_user_id UUID;
BEGIN
    SELECT user_id INTO v_cust_user_id FROM public.customers WHERE customer_id = NEW.customer_id;
    IF v_cust_user_id IS NOT NULL THEN
        INSERT INTO public.notifications (user_id, title, message, notification_type, metadata)
        VALUES (
            v_cust_user_id,
            'New Invoice Generated',
            'Invoice ' || NEW.invoice_number || ' for INR ' || NEW.total_amount || ' is due on ' || NEW.due_date || '.',
            'invoice',
            jsonb_build_object('invoice_id', NEW.invoice_id)
        );
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_invoice_notifications ON public.invoices;
CREATE TRIGGER trg_invoice_notifications
    AFTER INSERT ON public.invoices
    FOR EACH ROW EXECUTE FUNCTION public.handle_invoice_notifications();

-- Payment verification syncs invoice & notifies customer + admins
CREATE OR REPLACE FUNCTION public.handle_payment_verified()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_cust_user_id UUID;
BEGIN
    IF NEW.payment_status = 'Verified' AND (TG_OP = 'INSERT' OR OLD.payment_status IS DISTINCT FROM 'Verified') THEN
        UPDATE public.invoices
        SET payment_status = 'Paid', updated_at = now()
        WHERE invoice_id = NEW.invoice_id;

        SELECT user_id INTO v_cust_user_id FROM public.customers WHERE customer_id = NEW.customer_id;
        IF v_cust_user_id IS NOT NULL THEN
            INSERT INTO public.notifications (user_id, title, message, notification_type, metadata)
            VALUES (
                v_cust_user_id,
                'Payment Confirmed',
                'Payment of ' || NEW.currency || ' ' || NEW.amount || ' has been verified.',
                'payment',
                jsonb_build_object('payment_id', NEW.payment_id, 'invoice_id', NEW.invoice_id)
            );
        END IF;

        PERFORM public.notify_admins(
            'Payment Received',
            'Verified payment of ' || NEW.currency || ' ' || NEW.amount || ' (Ref: ' || COALESCE(NEW.transaction_reference, NEW.payment_id::text) || ').',
            'payment',
            jsonb_build_object('payment_id', NEW.payment_id)
        );
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_payment_verified ON public.payments;
CREATE TRIGGER trg_payment_verified
    AFTER INSERT OR UPDATE ON public.payments
    FOR EACH ROW EXECUTE FUNCTION public.handle_payment_verified();


-- >>> database/policies.sql
-- ============================================================================
-- LAVISH â€” Customized Elevator Solutions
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


-- >>> database/seed.sql
-- ============================================================================
-- LAVISH â€” Customized Elevator Solutions
-- Initial Seed Data (seed.sql)
-- Note: base_price is intentionally NULL until configured by an Administrator
--       so no fabricated pricing is displayed.
-- ============================================================================

INSERT INTO public.company_settings (
    company_name,
    support_email,
    support_phone,
    office_address,
    email_notifications
)
SELECT
    'LAVISH â€” Customized Elevator Solutions',
    'support@lavishlifts.com',
    '',
    '',
    true
WHERE NOT EXISTS (SELECT 1 FROM public.company_settings);

INSERT INTO public.lift_models (
    model_slug,
    model_name,
    category,
    description,
    capacity,
    speed,
    floors_supported,
    door_configuration,
    available_finishes,
    base_price,
    pricing_rules,
    specifications,
    availability_status,
    sort_order
)
VALUES
(
    'luxury-residential',
    'Luxury Residential Elevator',
    'Residential',
    'Whisper-quiet architectural home elevator crafted with bespoke cabin veneers, warm recessed LED lighting, and smooth variable-frequency drive leveling.',
    '4 â€“ 6 Passengers (320 â€“ 480 kg)',
    '0.4 â€“ 1.0 m/s',
    'G+1 to G+6',
    'Automatic Centre Opening / Swing',
    '["Champagne Gold", "Stainless Steel", "Matte Black", "Wood Finish", "Warm Stone"]'::jsonb,
    NULL,
    '{"price_per_floor": null, "currency": "INR", "pricing_note": "Administrator configuration required"}'::jsonb,
    '{"drive": "Gearless PMSM / Home Traction", "pit_depth": "250 mm - 450 mm", "headroom": "2800 mm", "power_supply": "Single / Three Phase", "noise_level": "< 48 dBA"}'::jsonb,
    'Available',
    1
),
(
    'commercial-passenger',
    'Commercial Passenger Elevator',
    'Commercial',
    'High-efficiency passenger elevator engineered for corporate towers, retail complexes, and high-traffic commercial lobbies with destination dispatch support.',
    '8 â€“ 16 Passengers (630 â€“ 1200 kg)',
    '1.0 â€“ 2.5 m/s',
    'G+4 to G+35',
    'Automatic Centre Opening',
    '["Brushed Silver", "Stainless Steel", "Matte Black", "Mirror Finish"]'::jsonb,
    NULL,
    '{"price_per_floor": null, "currency": "INR", "pricing_note": "Administrator configuration required"}'::jsonb,
    '{"drive": "High-Efficiency Gearless VVVF", "pit_depth": "1400 mm", "headroom": "4200 mm", "safety": "ARD & Overload Sensor", "control": "Group Duplex / Triplex"}'::jsonb,
    'Available',
    2
),
(
    'glass-panoramic',
    'Glass Panoramic Elevator',
    'Architectural',
    'Laminated structural glass observation cabin delivering unobstructed 270-degree atrium views with precision-machined stainless steel frames.',
    '6 â€“ 13 Passengers (480 â€“ 1000 kg)',
    '1.0 â€“ 1.75 m/s',
    'G+2 to G+20',
    'Automatic Glass Centre Opening',
    '["Glass Finish", "Champagne Gold", "Brushed Silver", "Matte Black"]'::jsonb,
    NULL,
    '{"price_per_floor": null, "currency": "INR", "pricing_note": "Administrator configuration required"}'::jsonb,
    '{"glass": "10+10mm Laminated Safety Glass", "drive": "Gearless Traction", "lighting": "Perimeter Ambient LED", "shaft": "Exposed Structural Steel"}'::jsonb,
    'Available',
    3
),
(
    'hospital-elevator',
    'Hospital Elevator',
    'Healthcare',
    'Deep-cabin stretcher elevator featuring ultra-smooth jerk-free acceleration, antibacterial stainless steel walls, and priority emergency floor bypass.',
    '13 â€“ 26 Passengers / Stretcher (1000 â€“ 2000 kg)',
    '1.0 â€“ 1.75 m/s',
    'G+2 to G+24',
    'Wide Two-Speed Side / Centre Opening',
    '["Antibacterial Stainless Steel", "Brushed Silver", "Warm LED Ceiling"]'::jsonb,
    NULL,
    '{"price_per_floor": null, "currency": "INR", "pricing_note": "Administrator configuration required"}'::jsonb,
    '{"cabin_depth": "2400 mm Stretcher Ready", "leveling_accuracy": "+/- 2 mm", "emergency": "Hospital Priority Key & ARD", "flooring": "Seamless Anti-Skid Vinyl"}'::jsonb,
    'Available',
    4
),
(
    'industrial-freight',
    'Industrial Freight Elevator',
    'Industrial',
    'Heavy-duty goods and freight lift built with reinforced checker-plate flooring, collision bumpers, and high-torque traction for factories and warehouses.',
    '1500 â€“ 5000 kg',
    '0.5 â€“ 1.0 m/s',
    'G+1 to G+12',
    'Heavy-Duty Vertical Bi-Parting / Side Opening',
    '["Reinforced Painted Steel", "Stainless Steel", "Matte Black"]'::jsonb,
    NULL,
    '{"price_per_floor": null, "currency": "INR", "pricing_note": "Administrator configuration required"}'::jsonb,
    '{"cabin": "Reinforced Steel Plate", "floor": "Anti-Slip Checker Plate", "load_protection": "Dual Load Cell Sensor", "doors": "Heavy Duty Collapsible / Bi-Parting"}'::jsonb,
    'Available',
    5
),
(
    'capsule-elevator',
    'Capsule Elevator',
    'Architectural',
    'Curved architectural capsule elevator designed for luxury hotels, shopping malls, and iconic facades with sculpted panoramic glazing.',
    '8 â€“ 13 Passengers (630 â€“ 1000 kg)',
    '1.0 â€“ 2.0 m/s',
    'G+2 to G+25',
    'Automatic Curved / Centre Opening',
    '["Champagne Gold", "Glass Finish", "Mirror Finish", "Matte Black"]'::jsonb,
    NULL,
    '{"price_per_floor": null, "currency": "INR", "pricing_note": "Administrator configuration required"}'::jsonb,
    '{"shape": "3-Side / 5-Side Curved Capsule", "lighting": "Architectural RGBW / Warm LED", "drive": "Gearless PMSM", "facade": "Indoor & Weatherproof Exterior"}'::jsonb,
    'Available',
    6
),
(
    'hydraulic-elevator',
    'Hydraulic Elevator',
    'Low-Rise',
    'Dependable hydraulic lift engineered for low-rise villas, showrooms, and heritage retrofits requiring minimal overhead clearance and smooth soft-start valves.',
    '4 â€“ 10 Passengers (320 â€“ 800 kg)',
    '0.3 â€“ 0.63 m/s',
    'G+1 to G+5',
    'Automatic Side / Centre Opening',
    '["Wood Finish", "Stainless Steel", "Champagne Gold", "Marble Flooring"]'::jsonb,
    NULL,
    '{"price_per_floor": null, "currency": "INR", "pricing_note": "Administrator configuration required"}'::jsonb,
    '{"drive": "Low-Noise Submersible Hydraulic", "headroom": "Compact Low-Headroom", "safety": "Rupture Valve & Manual Lowering", "machine_space": "Remote Compact Cabinet"}'::jsonb,
    'Available',
    7
),
(
    'machine-room-less',
    'Machine Room Less Elevator',
    'MRL',
    'Space-saving MRL traction system integrating a compact permanent-magnet gearless machine directly inside the hoistway for maximum usable rooftop space.',
    '6 â€“ 16 Passengers (480 â€“ 1200 kg)',
    '1.0 â€“ 2.0 m/s',
    'G+2 to G+28',
    'Automatic Centre Opening',
    '["Brushed Silver", "Matte Black", "Stainless Steel", "Granite Flooring"]'::jsonb,
    NULL,
    '{"price_per_floor": null, "currency": "INR", "pricing_note": "Administrator configuration required"}'::jsonb,
    '{"drive": "Hoistway-Mounted Gearless PMSM", "energy_saving": "Regenerative VVVF Drive", "machine_room": "Not Required (MRL)", "safety": "Full EN81 / IS14665 Compliance"}'::jsonb,
    'Available',
    8
)
ON CONFLICT (model_slug) DO UPDATE SET
    model_name = EXCLUDED.model_name,
    category = EXCLUDED.category,
    description = EXCLUDED.description,
    capacity = EXCLUDED.capacity,
    speed = EXCLUDED.speed,
    floors_supported = EXCLUDED.floors_supported,
    door_configuration = EXCLUDED.door_configuration,
    available_finishes = EXCLUDED.available_finishes,
    specifications = EXCLUDED.specifications,
    availability_status = EXCLUDED.availability_status,
    sort_order = EXCLUDED.sort_order;
