# LAVISH Elevator Systems — Administrator & Super Administrator Setup Guide

Use this operational guide to commission a production instance of the LAVISH ERP at `https://lift-pro-ecru.vercel.app`.

---

## 1. Provisioning the First Super Administrator Account

Public signup routes (`/api/auth/register`) and Google OAuth self-signups always create `Customer` accounts for security. Provision the first `Super Administrator` safely via Supabase:

1. Open **Supabase Dashboard -> Authentication -> Users -> Add user -> Create new user**.
2. Enter your primary company email and a strong password, check **Auto Confirm User**, and create the user. Copy the generated **User UID** (`auth.users.id`).
3. Open **Supabase Dashboard -> SQL Editor** and execute:
   ```sql
   INSERT INTO public.users (auth_user_id, full_name, email, role, account_status)
   VALUES ('<AUTH_USER_UUID>', 'LAVISH Super Admin', 'admin@yourcompany.com', 'Super Administrator', 'Active')
   ON CONFLICT (email) DO UPDATE
   SET auth_user_id = EXCLUDED.auth_user_id,
       role = 'Super Administrator',
       account_status = 'Active';
   ```
4. Sign in at `https://lift-pro-ecru.vercel.app/pages/login.html` using email + password (or link Google OAuth afterward using the same verified email address).

---

## 2. Initial Company Settings & Attendance Policies

Navigate to **Administration -> Company Settings** (`sec-settings`):
1. Confirm **Company Legal Name**, **Company Email**, **Support Phone**, **GST Number**, and **Timezone** (`Asia/Kolkata`).
2. Configure **Attendance & Payroll Policy** settings dynamically (never hardcode rates in code):
   - Grace window (`grace_minutes`), Half-day / Full-day hours
   - Geofence enforcement flag (`geofence_strict`)
   - Statutory payroll rules (PF %, ESI %, TDS / Professional Tax amounts as configured by finance)

---

## 3. Shifts, Branches, Geofence Sites & Holidays

Navigate to **Workforce Management**:
1. **Shift Management (`sec-shifts`)**:
   - Create standard day shifts (`09:00–18:00`) and emergency overnight shifts (`22:00–06:00`, `is_overnight = true`).
   - Add **Work Locations** (`latitude`, `longitude`, `allowed_radius` in meters) for headquarters, manufacturing plants, or major project sites.
2. **Departments & Designations (`sec-departments`, `sec-designations`)**:
   - Verify all 12 core elevator engineering/corporate designations exist (`HR Manager`, `Operations Manager`, `Installation Engineer`, `Maintenance Technician`, `Service Engineer`, `Sales Executive`, `Accounts Manager`, `Electrical Engineer`, `Mechanical Engineer`, `Supervisor`, `Customer Support Executive`, `Warehouse Manager`).
3. **Holidays (`sec-holidays`)**:
   - Populate regional and national company holidays so the monthly Attendance Calendar computes accurate eligible working days.

---

## 4. Provisioning Employees & Departmental Administrators

Navigate to **Workforce Management -> Employees**:
1. Click **Add Employee / Staff** and complete **Personal**, **Employment** (Shift, Location, Department, Designation), and **Salary Structure** details (`Basic`, `HRA`, `TA`, `MA`, `Overtime Rate/hr`, `Deductions JSON`).
2. Submit cleanly — the backend:
   - Generates a sequential `LAV-EMP-XXXX` employee code,
   - Provisions a Supabase Auth identity without emailing plaintext passwords,
   - Initializes current-year **Leave Balances**,
   - Dispatches an `employee-invitation` or `admin-invitation` email containing a secure password-setup link to `/pages/forgot.html`.

---

## 5. Security, RBAC Permissions & Reporting

- **User Permissions (`sec-permissions`)**: Super Administrators can toggle `View`, `Create`, `Edit`, `Approve`, `Assign`, `Export`, `Archive`, and `Manage` permissions per role across ERP modules.
- **Safety Gate Rule**: In **Elevator Management -> Installation Progress**, advancing any project to **Stage 12 (Authorized safety inspection)** or higher requires attaching an uploaded inspection certificate URL — enforced strictly by `operationsController.updateInstallationStage`.
- **18 Enterprise Reports (`sec-reports`)**: Select any report module (Attendance Summary, Late & Absent, Overtime, Leave Utilization, Payroll Register, AMC Expiring, Invoice & Tax, Spare Parts Stock, etc.), apply date range or category filters, and click **Export Excel (CSV)** or **Download Branded PDF**.
