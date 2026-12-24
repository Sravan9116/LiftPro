# LAVISH Elevator Systems — PostgreSQL Schema & ER Architecture

This document describes the relational schema spanning core tables (`database/schema.sql`, `database/migrations/001_showroom_3d_enhancements.sql`) and Enterprise ERP tables (`database/migrations/002_enterprise_erp_schema.sql` through `004_enterprise_erp_policies.sql`).

---

## 1. Entity Relationship Diagram

```mermaid
erDiagram
    users ||--o| customers : "customer_profile"
    users ||--o| employees : "employee_profile"
    users ||--o{ notifications : "receives"
    users ||--o| notification_preferences : "configures"
    users ||--o{ activity_logs : "performs"

    roles ||--o{ role_permissions : "grants"
    permissions ||--o{ role_permissions : "defines"

    departments ||--o{ employees : "contains"
    designations ||--o{ employees : "ranks"
    branches ||--o{ work_locations : "hosts"
    shifts ||--o{ employees : "default_shift"
    shifts ||--o{ employee_shifts : "history"

    employees ||--o{ employee_documents : "stores"
    employees ||--o{ employee_performance : "evaluated_by"
    employees ||--o{ attendance : "punches"
    attendance ||--o{ attendance_breaks : "tracks"
    attendance ||--o{ attendance_locations : "logs_gps"
    employees ||--o{ attendance_corrections : "requests"

    leave_types ||--o{ leave_balances : "allocates"
    leave_types ||--o{ leave_requests : "categorizes"
    employees ||--o{ leave_balances : "holds"
    employees ||--o{ leave_requests : "applies"

    employees ||--o| salary_structures : "compensation"
    employees ||--o{ payroll : "earns"
    payroll ||--o| payslips : "generates"
    employees ||--o{ expenses : "claims"

    customers ||--o{ lifts : "owns"
    customers ||--o{ lift_customizations : "saves_3d"
    lift_models ||--o{ lift_customizations : "base_model"
    customers ||--o{ quotation_requests : "requests"
    lift_models ||--o{ quotation_requests : "quotes"
    lift_customizations ||--o{ quotation_requests : "references"

    lifts ||--o{ installations : "tracks_14_stages"
    installations ||--o{ installation_progress : "milestones"

    lifts ||--o{ complaints : "raises"
    customers ||--o{ complaints : "files"
    lifts ||--o{ services : "scheduled"
    services ||--o{ service_reports : "documents"
    lifts ||--o{ amc_contracts : "covered_by"
    amc_contracts ||--o{ maintenance_schedules : "generates"

    suppliers ||--o{ inventory : "supplies"
    suppliers ||--o{ purchase_orders : "fulfills"
    inventory ||--o{ stock_transactions : "adjusts"
    inventory ||--o{ material_requests : "requests"
    employees ||--o{ material_requests : "submits"

    customers ||--o{ invoices : "billed"
    invoices ||--o{ invoice_items : "itemizes"
    invoices ||--o{ payments : "settles"
    customers ||--o{ feedback : "rates"
    customers ||--o{ support_messages : "chats"
```

---

## 2. Database Sequences & Business Code Formats

Generated atomically inside PostgreSQL via `erp_next_formatted_code(...)` and `erp_assign_structured_codes()` (`database/migrations/003_enterprise_erp_functions.sql`):

| Prefix | Table | Example |
|---|---|---|
| `LAV-EMP-` | `employees.employee_code` | `LAV-EMP-0001` |
| `LAV-CUST-` | `customers.customer_code` | `LAV-CUST-0001` |
| `LAV-LIFT-` | `lifts.lift_code` | `LAV-LIFT-0001` |
| `LAV-CMP-` | `complaints.complaint_number` | `LAV-CMP-0001` |
| `LAV-AMC-` | `amc_contracts.amc_number` | `LAV-AMC-0001` |
| `LAV-PO-` | `purchase_orders.po_number` | `LAV-PO-0001` |
| `LAV-MR-` | `material_requests.mr_number` | `LAV-MR-0001` |
| `LAV-INV-` | `invoices.invoice_number` | `LAV-INV-0001` |
| `LAV-EXP-` | `expenses.expense_number` | `LAV-EXP-0001` |

---

## 3. Critical Constraints, RPC Functions & RLS Isolation

1. **`uniq_attendance_open_session` (`002_enterprise_erp_schema.sql`)**: Partial unique index ensuring an employee cannot have two open (`check_out IS NULL`) check-in sessions on the same IST date, preventing race-condition duplicate check-ins (`23505`).
2. **`erp_business_date(p_ts, p_tz, p_shift_start, p_is_overnight)` (`003_enterprise_erp_functions.sql`)**: Maps timestamps accurately to `Asia/Kolkata` business dates and shifts overnight check-outs cleanly back to their opening business shift date.
3. **`erp_apply_stock_transaction(...)` (`003_enterprise_erp_functions.sql`)**: Uses `SELECT ... FOR UPDATE` row locking on `inventory` to guarantee non-negative stock during outward issues and purchase order receipts.
4. **`erp_decide_leave_request(...)` (`003_enterprise_erp_functions.sql`)**: Atomically transitions `Pending` leave requests (`Approved`/`Rejected`), prevents duplicate leave balance deductions, updates `leave_balances.used`, and populates `attendance` with `On Leave` markers.
5. **Private Storage Buckets & RLS (`004_enterprise_erp_policies.sql`)**:
   - Core + ERP private buckets: `profile-images`, `customer-documents`, `employee-documents`, `service-reports`, `lift-drawings`, `employee-profile-images`, `attendance-photos`, `installation-images`, `complaint-images`, `salary-slips`, `quotation-documents`.
   - Employees can read ONLY their own `salary_structures`, `payroll`, `payslips`, and `employee_documents`. Customers can never read employee or company financial tables.
