-- ============================================================================
-- LAVISH — Enterprise ERP Database Functions & Atomic RPCs Migration 003
-- ============================================================================

-- 1. Asia/Kolkata (or company timezone) business date helper
CREATE OR REPLACE FUNCTION public.erp_business_date(p_ts TIMESTAMPTZ DEFAULT now(), p_tz TEXT DEFAULT 'Asia/Kolkata')
RETURNS DATE
LANGUAGE sql
STABLE
AS $$
    SELECT (p_ts AT TIME ZONE COALESCE(NULLIF(p_tz, ''), 'Asia/Kolkata'))::date;
$$;

-- 2. Concurrency-safe zero-padded ID generators (LAV-EMP-0001, etc.)
CREATE OR REPLACE FUNCTION public.erp_next_formatted_code(p_seq_name TEXT, p_prefix TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_val BIGINT;
BEGIN
    EXECUTE format('SELECT nextval(%L)', 'public.' || p_seq_name) INTO v_val;
    RETURN p_prefix || lpad(v_val::text, 4, '0');
END;
$$;

-- Update current_app_role helper remains clean; add convenience helper for any Admin role
CREATE OR REPLACE FUNCTION public.is_admin_role()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT public.current_app_role() IN ('Super Administrator', 'Administrator');
$$;

-- 3. Auto-assign structured code numbers on insert if NULL
CREATE OR REPLACE FUNCTION public.erp_assign_structured_codes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF TG_TABLE_NAME = 'lifts' AND NEW.lift_code IS NULL THEN
        NEW.lift_code := public.erp_next_formatted_code('seq_lavish_lift_code', 'LAV-LIFT-');
    ELSIF TG_TABLE_NAME = 'amc_contracts' AND (NEW.amc_number IS NULL OR NEW.amc_number = '') THEN
        NEW.amc_number := public.erp_next_formatted_code('seq_lavish_amc_code', 'LAV-AMC-');
    ELSIF TG_TABLE_NAME = 'purchase_orders' AND (NEW.po_number IS NULL OR NEW.po_number = '') THEN
        NEW.po_number := public.erp_next_formatted_code('seq_lavish_po_code', 'LAV-PO-');
    ELSIF TG_TABLE_NAME = 'material_requests' AND (NEW.mr_number IS NULL OR NEW.mr_number = '') THEN
        NEW.mr_number := public.erp_next_formatted_code('seq_lavish_mr_code', 'LAV-MR-');
    ELSIF TG_TABLE_NAME = 'expenses' AND (NEW.expense_number IS NULL OR NEW.expense_number = '') THEN
        NEW.expense_number := public.erp_next_formatted_code('seq_lavish_exp_code', 'LAV-EXP-');
    ELSIF TG_TABLE_NAME = 'complaints' AND NEW.complaint_number IS NULL THEN
        NEW.complaint_number := public.erp_next_formatted_code('seq_lavish_complaint_code', 'LAV-CMP-');
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_lifts_code ON public.lifts;
CREATE TRIGGER trg_lifts_code BEFORE INSERT ON public.lifts FOR EACH ROW EXECUTE FUNCTION public.erp_assign_structured_codes();

DROP TRIGGER IF EXISTS trg_amc_code ON public.amc_contracts;
CREATE TRIGGER trg_amc_code BEFORE INSERT ON public.amc_contracts FOR EACH ROW EXECUTE FUNCTION public.erp_assign_structured_codes();

DROP TRIGGER IF EXISTS trg_po_code ON public.purchase_orders;
CREATE TRIGGER trg_po_code BEFORE INSERT ON public.purchase_orders FOR EACH ROW EXECUTE FUNCTION public.erp_assign_structured_codes();

DROP TRIGGER IF EXISTS trg_mr_code ON public.material_requests;
CREATE TRIGGER trg_mr_code BEFORE INSERT ON public.material_requests FOR EACH ROW EXECUTE FUNCTION public.erp_assign_structured_codes();

DROP TRIGGER IF EXISTS trg_exp_code ON public.expenses;
CREATE TRIGGER trg_exp_code BEFORE INSERT ON public.expenses FOR EACH ROW EXECUTE FUNCTION public.erp_assign_structured_codes();

-- Update notify_admins so both Super Administrators & Administrators receive live alerts
CREATE OR REPLACE FUNCTION public.notify_admins(p_title TEXT, p_message TEXT, p_type TEXT, p_meta JSONB DEFAULT '{}'::jsonb)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_admin RECORD;
BEGIN
    FOR v_admin IN
        SELECT user_id FROM public.users
        WHERE role IN ('Super Administrator', 'Administrator')
          AND account_status = 'Active'
    LOOP
        INSERT INTO public.notifications (user_id, title, message, notification_type, metadata)
        VALUES (v_admin.user_id, p_title, p_message, p_type, p_meta);
    END LOOP;
END;
$$;

-- 4. Atomic Stock Transaction RPC (Prevents negative stock & concurrent drift)
CREATE OR REPLACE FUNCTION public.erp_apply_stock_transaction(
    p_part_id UUID,
    p_txn_type TEXT,
    p_quantity INT,
    p_ref_type TEXT DEFAULT NULL,
    p_ref_id TEXT DEFAULT NULL,
    p_notes TEXT DEFAULT NULL,
    p_actor_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_part public.inventory%ROWTYPE;
    v_new_qty INT;
BEGIN
    IF p_quantity <= 0 THEN
        RAISE EXCEPTION 'Quantity must be positive.';
    END IF;

    SELECT * INTO v_part FROM public.inventory WHERE part_id = p_part_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Inventory part not found.';
    END IF;

    IF p_txn_type = 'Inward' THEN
        v_new_qty := v_part.available_quantity + p_quantity;
    ELSIF p_txn_type = 'Outward' THEN
        IF v_part.available_quantity < p_quantity THEN
            RAISE EXCEPTION 'Insufficient stock for % (available: %, requested: %).', v_part.part_name, v_part.available_quantity, p_quantity;
        END IF;
        v_new_qty := v_part.available_quantity - p_quantity;
    ELSIF p_txn_type = 'Adjustment' THEN
        v_new_qty := p_quantity;
    ELSE
        RAISE EXCEPTION 'Invalid transaction type: %', p_txn_type;
    END IF;

    UPDATE public.inventory
    SET available_quantity = v_new_qty, updated_at = now()
    WHERE part_id = p_part_id;

    INSERT INTO public.stock_transactions (part_id, txn_type, quantity, prev_qty, new_qty, ref_type, ref_id, notes, actor_id)
    VALUES (p_part_id, p_txn_type, p_quantity, v_part.available_quantity, v_new_qty, p_ref_type, p_ref_id, p_notes, p_actor_id);

    IF v_new_qty <= v_part.minimum_stock THEN
        PERFORM public.notify_admins(
            'Low Stock Alert',
            v_part.part_name || ' (' || v_part.part_code || ') stock is ' || v_new_qty || ' ' || v_part.unit || '.',
            'low_stock',
            jsonb_build_object('part_id', p_part_id, 'qty', v_new_qty)
        );
    END IF;

    RETURN jsonb_build_object('part_id', p_part_id, 'prev_qty', v_part.available_quantity, 'new_qty', v_new_qty);
END;
$$;

-- 5. Atomic Leave Decision RPC (Prevents duplicate balance deductions under concurrent clicks)
CREATE OR REPLACE FUNCTION public.erp_decide_leave_request(
    p_leave_id UUID,
    p_reviewer_id UUID,
    p_decision TEXT,
    p_remarks TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_leave public.leave_requests%ROWTYPE;
    v_type  public.leave_types%ROWTYPE;
    v_bal   public.leave_balances%ROWTYPE;
    v_year  INT;
    v_emp_user_id UUID;
    v_day DATE;
BEGIN
    SELECT * INTO v_leave FROM public.leave_requests WHERE leave_id = p_leave_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Leave request not found.';
    END IF;
    IF v_leave.status <> 'Pending' THEN
        RAISE EXCEPTION 'Leave request already processed (%).', v_leave.status;
    END IF;
    IF p_decision NOT IN ('Approved', 'Rejected') THEN
        RAISE EXCEPTION 'Decision must be Approved or Rejected.';
    END IF;

    SELECT * INTO v_type FROM public.leave_types WHERE leave_type_id = v_leave.leave_type_id;
    v_year := EXTRACT(YEAR FROM v_leave.start_date)::INT;

    IF p_decision = 'Approved' THEN
        INSERT INTO public.leave_balances (employee_id, leave_type_id, leave_year, allocated, used)
        VALUES (v_leave.employee_id, v_leave.leave_type_id, v_year, COALESCE(v_type.annual_quota, 12), 0)
        ON CONFLICT (employee_id, leave_type_id, leave_year) DO NOTHING;

        SELECT * INTO v_bal FROM public.leave_balances
        WHERE employee_id = v_leave.employee_id AND leave_type_id = v_leave.leave_type_id AND leave_year = v_year
        FOR UPDATE;

        IF (v_bal.allocated - v_bal.used) < v_leave.days_count THEN
            RAISE EXCEPTION 'Insufficient leave balance (remaining: %, requested: %).', (v_bal.allocated - v_bal.used), v_leave.days_count;
        END IF;

        UPDATE public.leave_balances
        SET used = used + v_leave.days_count
        WHERE balance_id = v_bal.balance_id;

        -- Sync daily attendance rows cleanly for approved leave span
        v_day := v_leave.start_date;
        WHILE v_day <= v_leave.end_date LOOP
            INSERT INTO public.attendance (employee_id, attendance_date, attendance_status, approval_status, approved_by, notes)
            VALUES (
                v_leave.employee_id,
                v_day,
                CASE WHEN v_leave.is_half_day THEN 'Half Day' ELSE 'On Leave' END,
                'Approved',
                p_reviewer_id,
                'Approved Leave: ' || COALESCE(v_type.name, 'Leave')
            )
            ON CONFLICT (employee_id, attendance_date) DO UPDATE
            SET attendance_status = CASE WHEN v_leave.is_half_day THEN 'Half Day' ELSE 'On Leave' END,
                approval_status = 'Approved',
                approved_by = p_reviewer_id;
            v_day := v_day + 1;
        END LOOP;
    END IF;

    UPDATE public.leave_requests
    SET status = p_decision,
        reviewed_by = p_reviewer_id,
        reviewer_remarks = p_remarks,
        reviewed_at = now()
    WHERE leave_id = p_leave_id;

    SELECT user_id INTO v_emp_user_id FROM public.employees WHERE employee_id = v_leave.employee_id;
    IF v_emp_user_id IS NOT NULL THEN
        INSERT INTO public.notifications (user_id, title, message, notification_type, metadata)
        VALUES (
            v_emp_user_id,
            'Leave Request ' || p_decision,
            'Your ' || COALESCE(v_type.name, 'leave') || ' request (' || v_leave.start_date || ' to ' || v_leave.end_date || ') was ' || lower(p_decision) || '.',
            'leave_decision',
            jsonb_build_object('leave_id', p_leave_id, 'status', p_decision)
        );
    END IF;

    RETURN jsonb_build_object('leave_id', p_leave_id, 'status', p_decision);
END;
$$;
