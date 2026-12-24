# LAVISH Elevator Systems — Employee Portal & Field Engineering Guide

Welcome to the LAVISH Field & Engineering Portal (`https://lift-pro-ecru.vercel.app/pages/employee/employee-dashboard.html`).

---

## 1. First-Time Login & Password Setup

1. Wait for your official **LAVISH Portal Invitation** email dispatched when HR adds your employee profile (`LAV-EMP-XXXX`).
2. Click the **Set Password / Login** link in the email to establish your private password on `/pages/forgot.html`.
3. Sign in at `https://lift-pro-ecru.vercel.app/pages/login.html` using your work email and password. Your Employee Dashboard loads automatically based on your database role.

---

## 2. Smart Daily Attendance (`Asia/Kolkata`)

All check-ins, breaks, overtime, and calendar entries use Indian Standard Time (`IST`):
1. **Check In (Smart)**:
   - Open **Dashboard** or **My Attendance** and click **Check In (Smart)**.
   - Grant browser GPS location consent when prompted so geofence distance against your assigned work site or HQ is verified.
   - Optionally attach a check-in field photo (stored in private `attendance-photos` storage).
   - If you are outside the configured geofence radius (`OUT_OF_GEOFENCE_REASON_REQUIRED`), enter a valid site visit reason — your check-in will still record cleanly as `Pending` supervisor approval.
   - Duplicate check-ins on an already open shift are automatically prevented.
2. **Breaks**:
   - Click **Start Break** and **End Break** — break minutes are automatically deducted from total shift span to calculate accurate `net_working_hours`.
3. **Check Out**:
   - Click **Check Out**, enter a concise **Daily Work Summary** (e.g., completed installations, complaints serviced), and confirm. Overnight shifts automatically pair check-outs cleanly against your opening shift date.
4. **Attendance Calendar & Corrections**:
   - View **Attendance Calendar** for color-coded daily statuses (`Present`, `Late`, `Half Day`, `Overtime`, `On Leave`, `Holiday`, `Weekly Off`, `Absent`).
   - Submit an **Attendance Correction Request** whenever a missed punch or field outage occurred.

---

## 3. Installations (14-Stage Progress) & Safety Compliance

Open **Installation Tasks**:
1. View your assigned elevator installation projects (`LAV-LIFT-XXXX`) with current stage (`1` to `14`).
2. Select a project, choose the completed stage, enter technical progress notes, and attach site photos or commissioning documents.
3. **Mandatory Safety Gate**: Advancing an elevator to **Stage 12 — Authorized Safety Inspection** or higher (`13 — Customer Handover`, `14 — Maintenance Activation`) is **strictly blocked** unless an authorized inspection certificate document is uploaded and attached.

---

## 4. Complaints, Service Visits & Technical Reports

1. **Service Requests (`sec-services`)**: Advance assigned complaints along the 10-stage workflow (`Assigned -> Technician En Route -> Reached Site -> Inspection Started -> Parts Requested -> Repair In Progress -> Resolved`).
2. **Documents & Reports (`sec-reports`)**:
   - Upload Before/After site photographs or inspection PDFs directly to private Supabase Storage (`service-reports`).
   - Save official technical **Service Reports** (`findings`) — when tied to a service visit, customers receive an automated service-completed summary email.

---

## 5. Leave, Payslips, Expenses & Spare Parts

- **Leave Management (`sec-leave`)**: Review annual balances by leave type and apply for leave; overlapping requests are blocked automatically.
- **Salary Slips (`sec-payslips`)**: Access finalized (`Locked` / `Paid`) monthly payslips inside the authenticated portal and print formatted PDF copies anytime (salary numbers are never sent over plaintext emails).
- **Expense Claims (`sec-expenses`)**: Submit travel, site hardware, or emergency conveyance bills for Accounts approval.
- **Request Materials (`sec-materials`)**: Request spare parts directly from central warehouse inventory (`LAV-MR-XXXX`). Stock is atomically deducted only when Warehouse/Admin issues your request.
