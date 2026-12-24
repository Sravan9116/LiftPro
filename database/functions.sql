-- ============================================================================
-- LAVISH — Customized Elevator Solutions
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
