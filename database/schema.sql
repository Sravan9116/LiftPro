-- ============================================================================
-- LAVISH — Customized Elevator Solutions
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
    company_name        TEXT NOT NULL DEFAULT 'LAVISH — Customized Elevator Solutions',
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
