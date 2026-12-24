-- ============================================================================
-- LAVISH — Enterprise ERP Incremental Schema Migration 002
-- Safe, idempotent, preserves ALL existing tables and production records.
-- Never drops existing customer, employee, lift, or billing tables.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Helper macro block to safely replace single-column CHECK constraints
DO $$
DECLARE
    c_name TEXT;
BEGIN
    -- Extend users.role to support Super Administrator alongside existing roles
    SELECT conname INTO c_name FROM pg_constraint
    WHERE conrelid = 'public.users'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%role%';
    IF c_name IS NOT NULL THEN
        EXECUTE format('ALTER TABLE public.users DROP CONSTRAINT %I', c_name);
    END IF;
    ALTER TABLE public.users
        ADD CONSTRAINT users_role_check
        CHECK (role IN ('Super Administrator', 'Administrator', 'Employee', 'Customer'));

    -- Extend employees.employee_status
    SELECT conname INTO c_name FROM pg_constraint
    WHERE conrelid = 'public.employees'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%employee_status%';
    IF c_name IS NOT NULL THEN
        EXECUTE format('ALTER TABLE public.employees DROP CONSTRAINT %I', c_name);
    END IF;
    ALTER TABLE public.employees
        ADD CONSTRAINT employees_status_check
        CHECK (employee_status IN ('Active', 'On Leave', 'Suspended', 'Inactive', 'Archived', 'Pending Approval'));

    -- Extend complaints.complaint_status for 10-stage workflow (keeps existing values valid)
    SELECT conname INTO c_name FROM pg_constraint
    WHERE conrelid = 'public.complaints'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%complaint_status%';
    IF c_name IS NOT NULL THEN
        EXECUTE format('ALTER TABLE public.complaints DROP CONSTRAINT %I', c_name);
    END IF;
    ALTER TABLE public.complaints
        ADD CONSTRAINT complaints_status_check
        CHECK (complaint_status IN (
            'Registered', 'Pending', 'Assigned', 'Accepted',
            'Technician Dispatched', 'Technician Arrived',
            'Work In Progress', 'In Progress', 'Awaiting Materials',
            'Resolved', 'Customer Confirmation', 'Closed'
        ));

    -- Extend attendance.attendance_status for all configurable statuses
    SELECT conname INTO c_name FROM pg_constraint
    WHERE conrelid = 'public.attendance'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%attendance_status%';
    IF c_name IS NOT NULL THEN
        EXECUTE format('ALTER TABLE public.attendance DROP CONSTRAINT %I', c_name);
    END IF;
    ALTER TABLE public.attendance
        ADD CONSTRAINT attendance_status_check
        CHECK (attendance_status IN (
            'Present', 'Absent', 'Late', 'Half Day', 'On Leave',
            'Work From Home', 'Field Duty', 'Weekly Off', 'Holiday',
            'Overtime', 'Early Checkout', 'Missing Checkout', 'Pending Approval'
        ));
END $$;

-- ============================================================================
-- 1. CONCURRENCY-SAFE BUSINESS SEQUENCES (LAV-EMP-0001, LAV-CUST-0001, etc.)
-- ============================================================================
CREATE SEQUENCE IF NOT EXISTS public.seq_lavish_employee_code START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE IF NOT EXISTS public.seq_lavish_customer_code START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE IF NOT EXISTS public.seq_lavish_lift_code START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE IF NOT EXISTS public.seq_lavish_complaint_code START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE IF NOT EXISTS public.seq_lavish_amc_code START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE IF NOT EXISTS public.seq_lavish_po_code START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE IF NOT EXISTS public.seq_lavish_mr_code START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE IF NOT EXISTS public.seq_lavish_inv_code START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE IF NOT EXISTS public.seq_lavish_exp_code START WITH 1 INCREMENT BY 1;

-- ============================================================================
-- 2. RBAC: ROLES, PERMISSIONS & ROLE PERMISSIONS MATRIX
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.roles (
    role_id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    role_name   TEXT UNIQUE NOT NULL,
    description TEXT,
    is_system   BOOLEAN NOT NULL DEFAULT false,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.permissions (
    permission_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    module_key    TEXT NOT NULL,
    action_key    TEXT NOT NULL CHECK (action_key IN ('View', 'Create', 'Edit', 'Approve', 'Assign', 'Export', 'Archive', 'Manage')),
    description   TEXT,
    UNIQUE (module_key, action_key)
);

CREATE TABLE IF NOT EXISTS public.role_permissions (
    role_permission_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    role_name          TEXT NOT NULL REFERENCES public.roles(role_name) ON DELETE CASCADE,
    module_key         TEXT NOT NULL,
    action_key         TEXT NOT NULL CHECK (action_key IN ('View', 'Create', 'Edit', 'Approve', 'Assign', 'Export', 'Archive', 'Manage')),
    allowed            BOOLEAN NOT NULL DEFAULT true,
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (role_name, module_key, action_key)
);

-- ============================================================================
-- 3. ORGANIZATIONAL STRUCTURE: DEPARTMENTS, DESIGNATIONS, BRANCHES, WORK LOCATIONS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.departments (
    department_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name          TEXT UNIQUE NOT NULL,
    code          TEXT UNIQUE,
    description   TEXT,
    is_active     BOOLEAN NOT NULL DEFAULT true,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.designations (
    designation_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    department_id  UUID REFERENCES public.departments(department_id) ON DELETE SET NULL,
    title          TEXT UNIQUE NOT NULL,
    level_rank     INT NOT NULL DEFAULT 1,
    is_active      BOOLEAN NOT NULL DEFAULT true,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.branches (
    branch_id  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name       TEXT UNIQUE NOT NULL,
    code       TEXT UNIQUE,
    address    TEXT,
    city       TEXT,
    state      TEXT,
    pincode    TEXT,
    phone      TEXT,
    is_active  BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.work_locations (
    location_id    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    location_name  TEXT NOT NULL,
    location_type  TEXT NOT NULL DEFAULT 'Head Office'
                   CHECK (location_type IN ('Head Office', 'Branch Office', 'Customer Installation Site', 'Maintenance Location', 'Emergency Service Location', 'Approved Remote')),
    address        TEXT,
    latitude       NUMERIC(10, 7) NOT NULL,
    longitude      NUMERIC(10, 7) NOT NULL,
    allowed_radius INT NOT NULL DEFAULT 250 CHECK (allowed_radius > 0),
    branch_id      UUID REFERENCES public.branches(branch_id) ON DELETE SET NULL,
    customer_id    UUID REFERENCES public.customers(customer_id) ON DELETE SET NULL,
    assigned_employees JSONB NOT NULL DEFAULT '[]'::jsonb,
    is_active      BOOLEAN NOT NULL DEFAULT true,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.shifts (
    shift_id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shift_name         TEXT UNIQUE NOT NULL,
    shift_type         TEXT NOT NULL DEFAULT 'Standard'
                       CHECK (shift_type IN ('Standard', 'Night', 'Flexible', 'Field Technician')),
    start_time         TIME NOT NULL DEFAULT '09:00:00',
    end_time           TIME NOT NULL DEFAULT '18:00:00',
    grace_minutes      INT NOT NULL DEFAULT 15,
    break_minutes      INT NOT NULL DEFAULT 60,
    min_full_day_hours NUMERIC(4, 2) NOT NULL DEFAULT 8.00,
    min_half_day_hours NUMERIC(4, 2) NOT NULL DEFAULT 4.00,
    overtime_eligible  BOOLEAN NOT NULL DEFAULT true,
    is_overnight       BOOLEAN NOT NULL DEFAULT false,
    weekly_offs        JSONB NOT NULL DEFAULT '["Sunday"]'::jsonb,
    is_active          BOOLEAN NOT NULL DEFAULT true,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 4. EXTEND EXISTING EMPLOYEES, CUSTOMERS, LIFTS, COMPANY SETTINGS SAFELY
-- ============================================================================
ALTER TABLE public.employees
    ADD COLUMN IF NOT EXISTS dob DATE,
    ADD COLUMN IF NOT EXISTS gender TEXT,
    ADD COLUMN IF NOT EXISTS alt_phone TEXT,
    ADD COLUMN IF NOT EXISTS residential_address TEXT,
    ADD COLUMN IF NOT EXISTS city TEXT,
    ADD COLUMN IF NOT EXISTS state TEXT,
    ADD COLUMN IF NOT EXISTS pincode TEXT,
    ADD COLUMN IF NOT EXISTS emergency_contact_name TEXT,
    ADD COLUMN IF NOT EXISTS emergency_contact_phone TEXT,
    ADD COLUMN IF NOT EXISTS blood_group TEXT,
    ADD COLUMN IF NOT EXISTS department_id UUID REFERENCES public.departments(department_id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS designation_id UUID REFERENCES public.designations(designation_id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS branch_id UUID REFERENCES public.branches(branch_id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS work_location_id UUID REFERENCES public.work_locations(location_id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS shift_id UUID REFERENCES public.shifts(shift_id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS reporting_manager_id UUID REFERENCES public.employees(employee_id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS employment_type TEXT NOT NULL DEFAULT 'Full-Time',
    ADD COLUMN IF NOT EXISTS work_location_text TEXT,
    ADD COLUMN IF NOT EXISTS experience_years NUMERIC(4, 1) DEFAULT 0,
    ADD COLUMN IF NOT EXISTS skills JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS probation_months INT DEFAULT 6,
    ADD COLUMN IF NOT EXISTS permissions_override JSONB NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS archived_by UUID REFERENCES public.users(user_id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.employee_shifts (
    assignment_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id   UUID NOT NULL REFERENCES public.employees(employee_id) ON DELETE CASCADE,
    shift_id      UUID NOT NULL REFERENCES public.shifts(shift_id) ON DELETE CASCADE,
    effective_from DATE NOT NULL DEFAULT CURRENT_DATE,
    effective_to   DATE,
    is_current    BOOLEAN NOT NULL DEFAULT true,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.employee_documents (
    emp_doc_id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id    UUID NOT NULL REFERENCES public.employees(employee_id) ON DELETE CASCADE,
    doc_category   TEXT NOT NULL CHECK (doc_category IN ('Photograph', 'Resume', 'Qualification', 'Experience', 'Appointment Letter', 'Identity', 'Training', 'Safety Certification', 'Other')),
    document_name  TEXT NOT NULL,
    storage_bucket TEXT NOT NULL DEFAULT 'employee-documents',
    storage_path   TEXT NOT NULL,
    uploaded_by    UUID REFERENCES public.users(user_id) ON DELETE SET NULL,
    verified       BOOLEAN NOT NULL DEFAULT false,
    uploaded_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.employee_performance (
    review_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id    UUID NOT NULL REFERENCES public.employees(employee_id) ON DELETE CASCADE,
    period_label   TEXT NOT NULL,
    tasks_completed INT NOT NULL DEFAULT 0,
    sla_score      NUMERIC(5, 2) NOT NULL DEFAULT 100,
    customer_rating NUMERIC(3, 2) DEFAULT 5.00,
    reviewer_id    UUID REFERENCES public.users(user_id) ON DELETE SET NULL,
    remarks        TEXT,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 5. EXTEND ATTENDANCE, ADD BREAKS, CORRECTIONS, LOCATION TELEMETRY, LEAVES & HOLIDAYS
-- ============================================================================
ALTER TABLE public.attendance
    ADD COLUMN IF NOT EXISTS shift_id UUID REFERENCES public.shifts(shift_id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS work_location_id UUID REFERENCES public.work_locations(location_id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS check_in_location_name TEXT,
    ADD COLUMN IF NOT EXISTS check_in_lat NUMERIC(10, 7),
    ADD COLUMN IF NOT EXISTS check_in_lng NUMERIC(10, 7),
    ADD COLUMN IF NOT EXISTS check_in_accuracy NUMERIC(8, 2),
    ADD COLUMN IF NOT EXISTS check_in_distance_m NUMERIC(10, 2),
    ADD COLUMN IF NOT EXISTS check_in_within_geofence BOOLEAN DEFAULT true,
    ADD COLUMN IF NOT EXISTS check_in_photo_url TEXT,
    ADD COLUMN IF NOT EXISTS check_in_photo_path TEXT,
    ADD COLUMN IF NOT EXISTS check_out_location_name TEXT,
    ADD COLUMN IF NOT EXISTS check_out_lat NUMERIC(10, 7),
    ADD COLUMN IF NOT EXISTS check_out_lng NUMERIC(10, 7),
    ADD COLUMN IF NOT EXISTS check_out_accuracy NUMERIC(8, 2),
    ADD COLUMN IF NOT EXISTS break_minutes INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS gross_hours NUMERIC(5, 2),
    ADD COLUMN IF NOT EXISTS net_working_hours NUMERIC(5, 2),
    ADD COLUMN IF NOT EXISTS overtime_hours NUMERIC(5, 2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS is_overnight BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS daily_summary TEXT,
    ADD COLUMN IF NOT EXISTS completed_tasks TEXT,
    ADD COLUMN IF NOT EXISTS pending_tasks TEXT,
    ADD COLUMN IF NOT EXISTS location_consent BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS out_of_geofence_reason TEXT,
    ADD COLUMN IF NOT EXISTS approval_status TEXT NOT NULL DEFAULT 'Approved'
                   CHECK (approval_status IN ('Approved', 'Pending', 'Rejected')),
    ADD COLUMN IF NOT EXISTS approved_by UUID REFERENCES public.users(user_id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- Prevent duplicate open attendance sessions per employee concurrently
CREATE UNIQUE INDEX IF NOT EXISTS uniq_attendance_open_session
    ON public.attendance(employee_id)
    WHERE check_in IS NOT NULL AND check_out IS NULL;

CREATE TABLE IF NOT EXISTS public.attendance_breaks (
    break_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    attendance_id UUID NOT NULL REFERENCES public.attendance(attendance_id) ON DELETE CASCADE,
    employee_id   UUID NOT NULL REFERENCES public.employees(employee_id) ON DELETE CASCADE,
    break_start   TIMESTAMPTZ NOT NULL DEFAULT now(),
    break_end     TIMESTAMPTZ,
    duration_min  INT NOT NULL DEFAULT 0,
    is_paid       BOOLEAN NOT NULL DEFAULT false,
    notes         TEXT
);

CREATE TABLE IF NOT EXISTS public.attendance_locations (
    loc_log_id    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    attendance_id UUID NOT NULL REFERENCES public.attendance(attendance_id) ON DELETE CASCADE,
    employee_id   UUID NOT NULL REFERENCES public.employees(employee_id) ON DELETE CASCADE,
    event_type    TEXT NOT NULL CHECK (event_type IN ('Check-In', 'Check-Out', 'Task Arrival', 'Task Complete')),
    latitude      NUMERIC(10, 7) NOT NULL,
    longitude     NUMERIC(10, 7) NOT NULL,
    accuracy_m    NUMERIC(8, 2),
    distance_m    NUMERIC(10, 2),
    consent_given BOOLEAN NOT NULL DEFAULT false,
    recorded_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.attendance_corrections (
    correction_id    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    attendance_id    UUID REFERENCES public.attendance(attendance_id) ON DELETE CASCADE,
    employee_id      UUID NOT NULL REFERENCES public.employees(employee_id) ON DELETE CASCADE,
    target_date      DATE NOT NULL,
    requested_in     TIMESTAMPTZ,
    requested_out    TIMESTAMPTZ,
    requested_status TEXT,
    reason           TEXT NOT NULL,
    previous_values  JSONB NOT NULL DEFAULT '{}'::jsonb,
    status           TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
    reviewed_by      UUID REFERENCES public.users(user_id) ON DELETE SET NULL,
    reviewer_remarks TEXT,
    reviewed_at      TIMESTAMPTZ,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.leave_types (
    leave_type_id  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name           TEXT UNIQUE NOT NULL,
    code           TEXT UNIQUE NOT NULL,
    annual_quota   NUMERIC(5, 1) NOT NULL DEFAULT 12,
    is_paid        BOOLEAN NOT NULL DEFAULT true,
    allow_half_day BOOLEAN NOT NULL DEFAULT true,
    requires_doc   BOOLEAN NOT NULL DEFAULT false,
    is_active      BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS public.leave_balances (
    balance_id    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id   UUID NOT NULL REFERENCES public.employees(employee_id) ON DELETE CASCADE,
    leave_type_id UUID NOT NULL REFERENCES public.leave_types(leave_type_id) ON DELETE CASCADE,
    leave_year    INT NOT NULL,
    allocated     NUMERIC(5, 1) NOT NULL DEFAULT 0,
    used          NUMERIC(5, 1) NOT NULL DEFAULT 0,
    remaining     NUMERIC(5, 1) GENERATED ALWAYS AS (allocated - used) STORED,
    UNIQUE (employee_id, leave_type_id, leave_year)
);

CREATE TABLE IF NOT EXISTS public.leave_requests (
    leave_id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id       UUID NOT NULL REFERENCES public.employees(employee_id) ON DELETE CASCADE,
    leave_type_id     UUID NOT NULL REFERENCES public.leave_types(leave_type_id) ON DELETE RESTRICT,
    start_date        DATE NOT NULL,
    end_date          DATE NOT NULL CHECK (end_date >= start_date),
    days_count        NUMERIC(4, 1) NOT NULL CHECK (days_count > 0),
    is_half_day       BOOLEAN NOT NULL DEFAULT false,
    reason            TEXT NOT NULL,
    supporting_doc_url TEXT,
    reporting_manager UUID REFERENCES public.employees(employee_id) ON DELETE SET NULL,
    alt_contact       TEXT,
    status            TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected', 'Cancelled')),
    reviewed_by       UUID REFERENCES public.users(user_id) ON DELETE SET NULL,
    reviewer_remarks  TEXT,
    reviewed_at       TIMESTAMPTZ,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.holidays (
    holiday_id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    holiday_date DATE UNIQUE NOT NULL,
    title        TEXT NOT NULL,
    holiday_type TEXT NOT NULL DEFAULT 'Public' CHECK (holiday_type IN ('Public', 'Company', 'Optional')),
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 6. PAYROLL, SALARY STRUCTURES, PAYSLIPS & EXPENSES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.salary_structures (
    structure_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id       UUID UNIQUE NOT NULL REFERENCES public.employees(employee_id) ON DELETE CASCADE,
    basic_salary      NUMERIC(12, 2) NOT NULL DEFAULT 0,
    hra               NUMERIC(12, 2) NOT NULL DEFAULT 0,
    travel_allowance  NUMERIC(12, 2) NOT NULL DEFAULT 0,
    medical_allowance NUMERIC(12, 2) NOT NULL DEFAULT 0,
    other_allowances  NUMERIC(12, 2) NOT NULL DEFAULT 0,
    overtime_rate_hr  NUMERIC(10, 2) NOT NULL DEFAULT 0,
    deductions_config JSONB NOT NULL DEFAULT '{}'::jsonb,
    payment_frequency TEXT NOT NULL DEFAULT 'Monthly',
    bank_name         TEXT,
    bank_account_last4 TEXT,
    ifsc_code         TEXT,
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.payroll (
    payroll_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id       UUID NOT NULL REFERENCES public.employees(employee_id) ON DELETE CASCADE,
    pay_month         INT NOT NULL CHECK (pay_month BETWEEN 1 AND 12),
    pay_year          INT NOT NULL CHECK (pay_year >= 2020),
    working_days      NUMERIC(5, 1) NOT NULL DEFAULT 0,
    present_days      NUMERIC(5, 1) NOT NULL DEFAULT 0,
    paid_leave_days   NUMERIC(5, 1) NOT NULL DEFAULT 0,
    unpaid_leave_days NUMERIC(5, 1) NOT NULL DEFAULT 0,
    overtime_hours    NUMERIC(6, 2) NOT NULL DEFAULT 0,
    basic_amount      NUMERIC(12, 2) NOT NULL DEFAULT 0,
    allowances_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    incentives_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    bonus_amount      NUMERIC(12, 2) NOT NULL DEFAULT 0,
    overtime_amount   NUMERIC(12, 2) NOT NULL DEFAULT 0,
    reimbursements    NUMERIC(12, 2) NOT NULL DEFAULT 0,
    unpaid_deduction  NUMERIC(12, 2) NOT NULL DEFAULT 0,
    statutory_deductions NUMERIC(12, 2) NOT NULL DEFAULT 0,
    advance_deduction NUMERIC(12, 2) NOT NULL DEFAULT 0,
    gross_pay         NUMERIC(12, 2) NOT NULL DEFAULT 0,
    net_pay           NUMERIC(12, 2) NOT NULL DEFAULT 0,
    breakdown         JSONB NOT NULL DEFAULT '{}'::jsonb,
    payroll_status    TEXT NOT NULL DEFAULT 'Draft' CHECK (payroll_status IN ('Draft', 'Approved', 'Locked', 'Paid')),
    approved_by       UUID REFERENCES public.users(user_id) ON DELETE SET NULL,
    approved_at       TIMESTAMPTZ,
    locked_at         TIMESTAMPTZ,
    paid_at           TIMESTAMPTZ,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (employee_id, pay_month, pay_year)
);

CREATE TABLE IF NOT EXISTS public.payslips (
    payslip_id  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    payroll_id  UUID UNIQUE NOT NULL REFERENCES public.payroll(payroll_id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES public.employees(employee_id) ON DELETE CASCADE,
    slip_number TEXT UNIQUE NOT NULL,
    pdf_url     TEXT,
    storage_path TEXT,
    emailed_at  TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.expenses (
    expense_id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    expense_number TEXT UNIQUE,
    employee_id    UUID REFERENCES public.employees(employee_id) ON DELETE SET NULL,
    category       TEXT NOT NULL,
    title          TEXT NOT NULL,
    amount         NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
    expense_date   DATE NOT NULL DEFAULT CURRENT_DATE,
    receipt_url    TEXT,
    status         TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected', 'Reimbursed')),
    reviewed_by    UUID REFERENCES public.users(user_id) ON DELETE SET NULL,
    notes          TEXT,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 7. INSTALLATIONS (14 STAGES), SERVICE ASSIGNMENTS, AMC & MAINTENANCE
-- ============================================================================
ALTER TABLE public.lifts
    ADD COLUMN IF NOT EXISTS lift_code TEXT UNIQUE,
    ADD COLUMN IF NOT EXISTS serial_number TEXT UNIQUE,
    ADD COLUMN IF NOT EXISTS building_name TEXT,
    ADD COLUMN IF NOT EXISTS passenger_capacity INT,
    ADD COLUMN IF NOT EXISTS rated_load_kg INT,
    ADD COLUMN IF NOT EXISTS motor_type TEXT,
    ADD COLUMN IF NOT EXISTS door_type TEXT,
    ADD COLUMN IF NOT EXISTS cabin_specs JSONB NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS warranty_months INT DEFAULT 12,
    ADD COLUMN IF NOT EXISTS safety_certified BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS inspection_certificate_url TEXT;

CREATE TABLE IF NOT EXISTS public.customer_enquiries (
    enquiry_id    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id   UUID REFERENCES public.customers(customer_id) ON DELETE SET NULL,
    name          TEXT NOT NULL,
    email         TEXT NOT NULL,
    phone         TEXT,
    building_type TEXT,
    floors        INT,
    lift_category TEXT,
    city          TEXT,
    requirements  TEXT,
    assigned_to   UUID REFERENCES public.employees(employee_id) ON DELETE SET NULL,
    status        TEXT NOT NULL DEFAULT 'New' CHECK (status IN ('New', 'Contacted', 'Site Visit Scheduled', 'Quoted', 'Converted', 'Closed')),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.installations (
    installation_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lift_id         UUID UNIQUE NOT NULL REFERENCES public.lifts(lift_id) ON DELETE CASCADE,
    customer_id     UUID NOT NULL REFERENCES public.customers(customer_id) ON DELETE CASCADE,
    lead_engineer_id UUID REFERENCES public.employees(employee_id) ON DELETE SET NULL,
    current_stage   INT NOT NULL DEFAULT 1 CHECK (current_stage BETWEEN 1 AND 14),
    stage_name      TEXT NOT NULL DEFAULT 'Customer enquiry',
    progress_pct    INT NOT NULL DEFAULT 5 CHECK (progress_pct BETWEEN 0 AND 100),
    target_handover DATE,
    safety_inspection_doc TEXT,
    safety_verified_by UUID REFERENCES public.users(user_id) ON DELETE SET NULL,
    safety_verified_at TIMESTAMPTZ,
    status          TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'On Hold', 'Completed')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.installation_progress (
    progress_id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    installation_id UUID NOT NULL REFERENCES public.installations(installation_id) ON DELETE CASCADE,
    stage_number    INT NOT NULL CHECK (stage_number BETWEEN 1 AND 14),
    stage_name      TEXT NOT NULL,
    notes           TEXT,
    photo_url       TEXT,
    document_url    TEXT,
    updated_by      UUID REFERENCES public.users(user_id) ON DELETE SET NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.complaints
    ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'Other problems',
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    ADD COLUMN IF NOT EXISTS customer_confirmed BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS emergency_advisory_ack BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.service_assignments (
    assignment_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    service_id    UUID REFERENCES public.services(service_id) ON DELETE CASCADE,
    complaint_id  UUID REFERENCES public.complaints(complaint_id) ON DELETE CASCADE,
    employee_id   UUID NOT NULL REFERENCES public.employees(employee_id) ON DELETE CASCADE,
    assigned_by   UUID REFERENCES public.users(user_id) ON DELETE SET NULL,
    status        TEXT NOT NULL DEFAULT 'Assigned' CHECK (status IN ('Assigned', 'Accepted', 'Dispatched', 'Arrived', 'In Progress', 'Completed', 'Reassigned')),
    accepted_at   TIMESTAMPTZ,
    arrived_at    TIMESTAMPTZ,
    completed_at  TIMESTAMPTZ,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.service_reports (
    report_id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    service_id        UUID REFERENCES public.services(service_id) ON DELETE SET NULL,
    complaint_id      UUID REFERENCES public.complaints(complaint_id) ON DELETE SET NULL,
    employee_id       UUID NOT NULL REFERENCES public.employees(employee_id) ON DELETE CASCADE,
    findings          TEXT NOT NULL,
    parts_used        JSONB NOT NULL DEFAULT '[]'::jsonb,
    before_photo_url  TEXT,
    after_photo_url   TEXT,
    report_pdf_url    TEXT,
    customer_signoff  BOOLEAN NOT NULL DEFAULT false,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.amc_contracts (
    amc_id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    amc_number           TEXT UNIQUE NOT NULL,
    customer_id          UUID NOT NULL REFERENCES public.customers(customer_id) ON DELETE CASCADE,
    lift_id              UUID REFERENCES public.lifts(lift_id) ON DELETE SET NULL,
    contract_type        TEXT NOT NULL DEFAULT 'Comprehensive',
    start_date           DATE NOT NULL,
    expiry_date          DATE NOT NULL CHECK (expiry_date >= start_date),
    contract_value       NUMERIC(14, 2) NOT NULL DEFAULT 0,
    payment_schedule     TEXT NOT NULL DEFAULT 'Annual',
    assigned_technician  UUID REFERENCES public.employees(employee_id) ON DELETE SET NULL,
    maintenance_frequency TEXT NOT NULL DEFAULT 'Monthly',
    included_services    JSONB NOT NULL DEFAULT '[]'::jsonb,
    contract_doc_url     TEXT,
    status               TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Pending Renewal', 'Expired', 'Cancelled')),
    last_reminder_stage  TEXT,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.maintenance_schedules (
    schedule_id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    amc_id        UUID REFERENCES public.amc_contracts(amc_id) ON DELETE CASCADE,
    lift_id       UUID NOT NULL REFERENCES public.lifts(lift_id) ON DELETE CASCADE,
    customer_id   UUID NOT NULL REFERENCES public.customers(customer_id) ON DELETE CASCADE,
    employee_id   UUID REFERENCES public.employees(employee_id) ON DELETE SET NULL,
    due_date      DATE NOT NULL,
    completed_at  TIMESTAMPTZ,
    status        TEXT NOT NULL DEFAULT 'Scheduled' CHECK (status IN ('Scheduled', 'In Progress', 'Completed', 'Overdue', 'Skipped')),
    notes         TEXT,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 8. INVENTORY, SUPPLIERS, PURCHASE ORDERS, MATERIAL REQUESTS & STOCK TXNS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.suppliers (
    supplier_id  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name         TEXT NOT NULL,
    contact_name TEXT,
    email        TEXT,
    phone        TEXT,
    gst_number   TEXT,
    address      TEXT,
    is_active    BOOLEAN NOT NULL DEFAULT true,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.inventory (
    part_id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    part_code          TEXT UNIQUE NOT NULL,
    part_name          TEXT NOT NULL,
    category           TEXT NOT NULL CHECK (category IN ('Motors', 'Controllers', 'Cables', 'Guide Rails', 'Sensors', 'Buttons', 'Door Components', 'Electrical', 'Safety', 'Display Units', 'Other')),
    supplier_id        UUID REFERENCES public.suppliers(supplier_id) ON DELETE SET NULL,
    available_quantity INT NOT NULL DEFAULT 0 CHECK (available_quantity >= 0),
    minimum_stock      INT NOT NULL DEFAULT 5 CHECK (minimum_stock >= 0),
    purchase_price     NUMERIC(12, 2) NOT NULL DEFAULT 0,
    selling_price      NUMERIC(12, 2) NOT NULL DEFAULT 0,
    warehouse_location TEXT,
    unit               TEXT NOT NULL DEFAULT 'pcs',
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.purchase_orders (
    po_id       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    po_number   TEXT UNIQUE NOT NULL,
    supplier_id UUID NOT NULL REFERENCES public.suppliers(supplier_id) ON DELETE RESTRICT,
    items       JSONB NOT NULL DEFAULT '[]'::jsonb,
    total_cost  NUMERIC(14, 2) NOT NULL DEFAULT 0,
    status      TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Ordered', 'Partially Received', 'Received', 'Cancelled')),
    ordered_by  UUID REFERENCES public.users(user_id) ON DELETE SET NULL,
    received_at TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.material_requests (
    request_id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    mr_number    TEXT UNIQUE NOT NULL,
    employee_id  UUID NOT NULL REFERENCES public.employees(employee_id) ON DELETE CASCADE,
    part_id      UUID NOT NULL REFERENCES public.inventory(part_id) ON DELETE RESTRICT,
    quantity     INT NOT NULL CHECK (quantity > 0),
    service_id   UUID REFERENCES public.services(service_id) ON DELETE SET NULL,
    complaint_id UUID REFERENCES public.complaints(complaint_id) ON DELETE SET NULL,
    reason       TEXT,
    status       TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Issued', 'Rejected')),
    reviewed_by  UUID REFERENCES public.users(user_id) ON DELETE SET NULL,
    reviewed_at  TIMESTAMPTZ,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.stock_transactions (
    txn_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    part_id     UUID NOT NULL REFERENCES public.inventory(part_id) ON DELETE RESTRICT,
    txn_type    TEXT NOT NULL CHECK (txn_type IN ('Inward', 'Outward', 'Adjustment')),
    quantity    INT NOT NULL CHECK (quantity > 0),
    prev_qty    INT NOT NULL,
    new_qty     INT NOT NULL CHECK (new_qty >= 0),
    ref_type    TEXT,
    ref_id      TEXT,
    notes       TEXT,
    actor_id    UUID REFERENCES public.users(user_id) ON DELETE SET NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 9. BILLING ITEMS, FEEDBACK, ANNOUNCEMENTS, NOTIFICATION PREFERENCES & POLICIES
-- ============================================================================
ALTER TABLE public.invoices
    ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS paid_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS gst_rate NUMERIC(5, 2) NOT NULL DEFAULT 18.00;

CREATE TABLE IF NOT EXISTS public.invoice_items (
    item_id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_id  UUID NOT NULL REFERENCES public.invoices(invoice_id) ON DELETE CASCADE,
    title       TEXT NOT NULL,
    quantity    NUMERIC(10, 2) NOT NULL DEFAULT 1,
    unit_price  NUMERIC(12, 2) NOT NULL DEFAULT 0,
    tax_rate    NUMERIC(5, 2) NOT NULL DEFAULT 18.00,
    line_total  NUMERIC(14, 2) NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.feedback (
    feedback_id  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id  UUID NOT NULL REFERENCES public.customers(customer_id) ON DELETE CASCADE,
    service_id   UUID REFERENCES public.services(service_id) ON DELETE SET NULL,
    complaint_id UUID REFERENCES public.complaints(complaint_id) ON DELETE SET NULL,
    rating       INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comments     TEXT,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.announcements (
    announcement_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title           TEXT NOT NULL,
    body            TEXT NOT NULL,
    target_audience TEXT NOT NULL DEFAULT 'All' CHECK (target_audience IN ('All', 'Employees', 'Customers', 'Administrators')),
    priority        TEXT NOT NULL DEFAULT 'Normal' CHECK (priority IN ('Normal', 'Important', 'Urgent')),
    published_by    UUID REFERENCES public.users(user_id) ON DELETE SET NULL,
    is_active       BOOLEAN NOT NULL DEFAULT true,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.notification_preferences (
    pref_id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id          UUID UNIQUE NOT NULL REFERENCES public.users(user_id) ON DELETE CASCADE,
    email_enabled    BOOLEAN NOT NULL DEFAULT true,
    realtime_enabled BOOLEAN NOT NULL DEFAULT true,
    amc_reminders    BOOLEAN NOT NULL DEFAULT true,
    invoice_alerts   BOOLEAN NOT NULL DEFAULT true,
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.company_settings
    ADD COLUMN IF NOT EXISTS timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    ADD COLUMN IF NOT EXISTS location_retention_days INT NOT NULL DEFAULT 90,
    ADD COLUMN IF NOT EXISTS attendance_policy JSONB NOT NULL DEFAULT '{
        "require_gps_for_field": false,
        "require_selfie": false,
        "track_breaks": true,
        "allow_manual_correction": true,
        "geofence_strict": false,
        "policy_summary": "Location is captured with your consent exclusively during Check-In / Check-Out. Browser tracking stops immediately when closed."
    }'::jsonb,
    ADD COLUMN IF NOT EXISTS payroll_policy JSONB NOT NULL DEFAULT '{
        "default_working_days": 26,
        "overtime_multiplier": 1.5,
        "statutory_rates": {}
    }'::jsonb,
    ADD COLUMN IF NOT EXISTS security_policy JSONB NOT NULL DEFAULT '{
        "require_verified_email": true,
        "session_timeout_hours": 24,
        "admin_mfa_recommended": true
    }'::jsonb;

-- Seed essential system roles & standard departments/designations/leave_types safely
INSERT INTO public.roles (role_name, description, is_system) VALUES
    ('Super Administrator', 'Unrestricted executive governance across security, payroll, and all modules', true),
    ('Administrator', 'Full operational management across workforce, fleet, finance, and inventory', true),
    ('Employee', 'Field engineering and departmental staff workspace', true),
    ('Customer', 'Client portal for lifts, installations, complaints, invoices, and AMC tracking', true)
ON CONFLICT (role_name) DO NOTHING;

INSERT INTO public.departments (name, code) VALUES
    ('Executive & Administration', 'ADM'),
    ('Human Resources', 'HR'),
    ('Operations', 'OPS'),
    ('Field Engineering', 'ENG'),
    ('Maintenance & Service', 'MNT'),
    ('Sales & Estimations', 'SLS'),
    ('Accounts & Finance', 'FIN'),
    ('Customer Support', 'SUP'),
    ('Warehouse & Inventory', 'WRH')
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.designations (title, level_rank) VALUES
    ('HR Manager', 3),
    ('Operations Manager', 3),
    ('Installation Engineer', 2),
    ('Maintenance Technician', 1),
    ('Service Engineer', 2),
    ('Sales Executive', 2),
    ('Accounts Manager', 3),
    ('Electrical Engineer', 2),
    ('Mechanical Engineer', 2),
    ('Supervisor', 2),
    ('Customer Support Executive', 1),
    ('Warehouse Manager', 2)
ON CONFLICT (title) DO NOTHING;

INSERT INTO public.leave_types (name, code, annual_quota, is_paid, allow_half_day, requires_doc) VALUES
    ('Casual Leave', 'CL', 12, true, true, false),
    ('Sick Leave', 'SL', 10, true, true, true),
    ('Earned Leave', 'EL', 15, true, false, false),
    ('Emergency Leave', 'EML', 5, true, false, false),
    ('Compensatory Leave', 'COMP', 6, true, true, false),
    ('Unpaid Leave', 'LWP', 365, false, true, false)
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.shifts (shift_name, shift_type, start_time, end_time, grace_minutes, break_minutes, min_full_day_hours, min_half_day_hours, overtime_eligible)
SELECT 'Standard Day Shift', 'Standard', '09:00:00', '18:00:00', 15, 60, 8.00, 4.00, true
WHERE NOT EXISTS (SELECT 1 FROM public.shifts);

-- Seed default configurable RBAC permissions matrix for all system roles
DO $$
DECLARE
    m TEXT;
    a TEXT;
BEGIN
    FOREACH m IN ARRAY ARRAY[
        'employees', 'attendance', 'leave', 'payroll', 'customers', 'elevators',
        'installations', 'complaints', 'services', 'amc', 'inventory',
        'invoices', 'payments', 'expenses', 'reports', 'settings', 'security'
    ]
    LOOP
        FOREACH a IN ARRAY ARRAY['View', 'Create', 'Edit', 'Approve', 'Assign', 'Export', 'Archive', 'Manage']
        LOOP
            INSERT INTO public.permissions (module_key, action_key) VALUES (m, a) ON CONFLICT DO NOTHING;
            INSERT INTO public.role_permissions (role_name, module_key, action_key, allowed)
            VALUES ('Super Administrator', m, a, true) ON CONFLICT DO NOTHING;

            INSERT INTO public.role_permissions (role_name, module_key, action_key, allowed)
            VALUES ('Administrator', m, a, (m <> 'security')) ON CONFLICT DO NOTHING;
        END LOOP;
    END LOOP;
END $$;
