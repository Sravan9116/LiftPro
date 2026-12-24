# LAVISH Elevator Systems (LiftPro) — Enterprise REST API Documentation

**Base Production URL:** `https://lift-pro-ecru.vercel.app`  
**API Prefix:** `/api`  
**Authentication:** `Authorization: Bearer <supabase_user_access_token>` (server validates session against Supabase Auth and resolves application role + effective RBAC permissions from PostgreSQL).

---

## 1. Health & Public Endpoints (`routes/publicRoutes.js`, `app.js`)

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api` | Public | Root service status & runtime environment badge (`production` / `development`). |
| `GET` | `/api/health` | Public | Backend health check, Supabase configuration flag, and resolved site URL. |
| `GET` | `/api/public/config` | Public | Returns non-secret Supabase URL, publishable key, Razorpay Key ID (never secret), and site URL. |
| `GET` | `/api/public/models` | Public | Active LAVISH 3D elevator catalogue models (`lift_models`). |
| `POST` | `/api/public/contact` | Public (Rate-limited) | Persists enquiry messages from public website into `contact_messages`. |
| `POST` | `/api/public/service-request` | Public (Rate-limited) | Submits public service enquiry to operations queue. |
| `POST` | `/api/public/quotations` | Public (Rate-limited) | Persists public website quotation requests with optional 3D customization linkage. |

---

## 2. Unified Authentication & Registration (`routes/authRoutes.js`, `routes/registerRoutes.js`)

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/api/auth/register` | Public (Rate-limited) | Creates **Customer** account via Supabase Auth (`email`, `password`, `full_name`, `phone`), triggers confirmation link + OTP, never creates elevated roles. |
| `POST` | `/api/auth/login` | Public (Rate-limited) | Authenticates email + password via Supabase, automatically identifies role (`Super Administrator`, `Administrator`, `Employee`, `Customer`), enforces `account_status === 'Active'`, returns tokens & resolved permissions. |
| `POST` | `/api/auth/verify-otp` | Public (Rate-limited) | Verifies Supabase 6-digit registration or recovery OTP and activates/syncs Customer profile + welcome email. |
| `POST` | `/api/auth/resend-verification` | Public (Rate-limited) | Requests fresh verification email/OTP without deleting existing account. |
| `POST` | `/api/auth/oauth/sync` | Public | Exchanges or syncs verified Google OAuth Supabase session, preserves existing elevated roles while defaulting new OAuth signups strictly to `Customer`. |
| `POST` | `/api/auth/forgot-password` | Public (Rate-limited) | Sends branded Supabase recovery email redirecting to configured production domain `/pages/forgot.html`. |
| `POST` | `/api/auth/reset-password` | Public | Updates user password with valid recovery access token and dispatches `password-changed` notification email. |
| `GET` | `/api/auth/me` | Authenticated | Returns active user record, linked `customer` or `employee` profile, and resolved `permissions` matrix. |

---

## 3. Notifications & Shared Resources (`routes/notificationRoutes.js`, `routes/complaintRoutes.js`, `routes/serviceRoutes.js`, `routes/attendanceRoutes.js`)

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/notifications` | Authenticated | Lists notifications scoped to `req.user.user_id`. |
| `PATCH` | `/api/notifications/read-all` | Authenticated | Marks all unread notifications read for current user. |
| `PATCH` | `/api/notifications/:id/read` | Authenticated | Marks single notification read. |
| `GET` | `/api/complaints` | Authenticated | Role-scoped list of complaints (Customer own, Employee assigned, Admin all). |
| `GET` | `/api/services` | Authenticated | Role-scoped list of maintenance visits. |
| `GET` | `/api/attendance` | Authenticated | Lists attendance records (`Employee` own vs `Admin` full). |
| `GET` | `/api/attendance/calendar` | Authenticated | Monthly IST calendar combining attendance, leave, weekly offs & company holidays. |

---

## 4. Customer Portal Endpoints (`routes/customerRoutes.js`) — Role: `Customer`

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/customer/dashboard` | Hydrates Customer overview: lifts, installations (with 14-stage timeline), complaints, services, customizations, quotations, AMC contracts, invoices, payments, documents, feedback & announcements. |
| `PUT` | `/api/customer/profile` | Updates contact phone, building name, GST number, installation address, city/state/pincode. |
| `POST` | `/api/customer/customizations` | Saves 3D showroom cabin configuration. |
| `GET` | `/api/customer/customizations/:id` | Loads a single saved 3D customization. |
| `DELETE` | `/api/customer/customizations/:id` | Removes saved 3D customization. |
| `POST` | `/api/customer/quotations` | Converts a 3D customization or specification into an official quotation request. |
| `POST` | `/api/customer/complaints` | Registers complaint across 8 categories (requires `emergency_advisory_ack: true` for Emergency / Entrapment tickets). |
| `POST` | `/api/customer/complaints/:id/confirm` | Customer confirms resolution of a `Resolved` ticket and moves status to `Closed`. |
| `POST` | `/api/customer/services` | Requests preventive maintenance, inspection, modernization, or AMC renewal enquiry. |
| `GET` | `/api/customer/installations` | Lists 14-stage installation trackers for customer lifts. |
| `GET` | `/api/customer/amc` | Lists AMC contracts and scheduled preventive visits. |
| `GET` | `/api/customer/feedback` | Lists submitted customer ratings & reviews. |
| `POST` | `/api/customer/feedback` | Submits 1–5 rating and remarks linked optionally to a service or complaint. |
| `GET` | `/api/customer/announcements` | Customer-visible service bulletins. |
| `GET` | `/api/customer/notification-preferences` | Reads email / realtime / AMC / invoice alert toggles. |
| `PUT` | `/api/customer/notification-preferences` | Updates notification channel preferences. |
| `GET` / `POST` | `/api/customer/support-messages` | Real-time customer support chat messages. |
| `POST` | `/api/customer/upload/sign` | Issues direct signed URL for Supabase Storage (`customer-documents`, `profile-images`, `complaint-images`, `quotation-documents`). |
| `POST` | `/api/customer/upload/complete` | Registers uploaded file metadata & signed download link in `documents`. |
| `POST` | `/api/customer/upload` | Multipart fallback upload (up to 4 MB; JPG/PNG/WEBP/PDF/DWG/DXF). |

---

## 5. Employee Field Portal Endpoints (`routes/employeeRoutes.js`) — Role: `Employee`

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/employee/dashboard` | Hydrates employee profile, shift, today's IST attendance, active break, assigned lifts/complaints/services, leave balances & announcements. |
| `POST` | `/api/employee/attendance/checkin` | Smart IST check-in with consent-gated GPS, geofence distance calculation (`geofence_strict` guard), optional private selfie photo URL, and duplicate check-in block (`23505`). |
| `POST` | `/api/employee/attendance/checkout` | Checks out open session (supporting overnight shifts), subtracts break duration, computes `net_working_hours`, `overtime_hours`, `daily_summary`. |
| `POST` | `/api/employee/attendance/break/start` | Starts timed break inside open attendance session. |
| `POST` | `/api/employee/attendance/break/end` | Closes active break and updates `break_minutes`. |
| `POST` | `/api/employee/attendance/corrections` | Submits attendance correction request for supervisor review. |
| `GET` | `/api/employee/attendance/calendar` | Fetches monthly IST attendance calendar summary. |
| `GET` | `/api/employee/leave` | Returns employee leave balances by type and personal leave history. |
| `POST` | `/api/employee/leave` | Applies for leave; validates non-overlapping dates and emails supervisor notification. |
| `GET` | `/api/employee/payslips` | Lists only finalized (`Locked` / `Paid`) payslips belonging to the signed-in employee. |
| `GET` | `/api/employee/expenses` | Lists employee's own expense reimbursement claims. |
| `POST` | `/api/employee/expenses` | Submits travel/tool/site expense claim. |
| `GET` | `/api/employee/installations` | Lists installations where employee is assigned lead engineer. |
| `POST` | `/api/employee/installations/:id/progress` | Advances installation stage (strictly enforces safety certificate attachment at Stage 12+). |
| `PATCH` | `/api/employee/complaints/:id` | Updates 10-stage complaint progress & before/after/proof images or resolution notes. |
| `PATCH` | `/api/employee/services/:id` | Updates service status, notes, and completion evidence. |
| `GET` / `POST` | `/api/employee/service-reports` | Submits/reads technical inspection reports & triggers `service-completed` customer email when `service_id` is supplied. |
| `GET` / `POST` | `/api/employee/material-requests` | Requests spare parts from central warehouse (`LAV-MR-*`). |
| `GET` | `/api/employee/announcements` | Lists employee/all announcements. |
| `GET` / `PUT` | `/api/employee/notification-preferences` | Manages employee alert toggles. |
| `POST` | `/api/employee/upload/sign` / `/complete` / `/upload` | Uploads private site photos, selfies, service PDFs (`service-reports`, `attendance-photos`, `installation-images`, `complaint-images`, `employee-documents`). |
| `PUT` | `/api/employee/profile` | Updates employee display name and phone. |

---

## 6. Administrator & Super Administrator Endpoints (`routes/adminRoutes.js`)

Protected by `auth` + `admin` middleware (`Super Administrator` or `Administrator`) + module-level `requirePermission(module_key, action_key)`:

- **Dashboard & Org Metadata:** `GET /api/admin/dashboard`, `GET /api/admin/org/metadata`, `POST /api/admin/departments`, `POST /api/admin/designations`, `POST /api/admin/branches`, `POST /api/admin/holidays`, `DELETE /api/admin/holidays/:id`
- **Employee Lifecycle:** `GET /api/admin/employees`, `GET /api/admin/employees/:id/detail`, `POST /api/admin/employees`, `PATCH /api/admin/employees/:id`, `POST /api/admin/employees/:id/lifecycle`, `POST /api/admin/employees/performance`, `DELETE /api/admin/employees/:id`
- **Attendance & Shifts:** `GET /api/admin/attendance`, `GET /api/admin/attendance/live`, `GET /api/admin/attendance/calendar`, `POST /api/admin/attendance/manual`, `PATCH /api/admin/attendance/:id` (mandatory reason + full before/after audit log), `PATCH /api/admin/attendance/corrections/:id` (approved triggers `attendance-correction` email), `POST /api/admin/shifts`, `POST /api/admin/work-locations`
- **Leave, Payroll & Expenses:** `GET /api/admin/leaves`, `PATCH /api/admin/leaves/:id`, `PUT /api/admin/payroll/structures/:employee_id`, `GET /api/admin/payroll`, `POST /api/admin/payroll/generate`, `PATCH /api/admin/payroll/:id/status`, `GET /api/admin/expenses`, `POST /api/admin/expenses`, `PATCH /api/admin/expenses/:id`
- **Customers, Enquiries & Feedback:** `GET/POST/PATCH/DELETE /api/admin/customers`, `GET/POST/PATCH /api/admin/enquiries`, `GET /api/admin/feedback`, `GET/PATCH /api/admin/quotations` (sends `quotation-generated` email)
- **Elevators & Installations:** `GET/POST/PATCH/DELETE /api/admin/lifts`, `GET/POST/PATCH/DELETE /api/admin/models`, `GET/POST /api/admin/installations`, `PATCH /api/admin/installations/:id/stage`
- **Complaints, Services, Technician Matching & AMC:** `GET/PATCH /api/admin/complaints` (sends `task-assignment` & `technician-assigned` emails), `GET /api/admin/technicians/recommend`, `GET/POST/PATCH /api/admin/services`, `GET /api/admin/service-reports`, `GET/POST /api/admin/amc`, `POST /api/admin/amc/check-renewals`, `PATCH /api/admin/maintenance-schedules/:id`
- **Inventory & Procurement:** `GET /api/admin/inventory`, `POST /api/admin/inventory/parts`, `POST /api/admin/inventory/transactions`, `POST /api/admin/inventory/suppliers`, `POST /api/admin/inventory/purchase-orders`, `POST /api/admin/inventory/purchase-orders/:id/receive`, `PATCH /api/admin/inventory/material-requests/:id`
- **Finance, Communication, RBAC & Audit:** `GET/POST/PATCH /api/admin/invoices`, `GET /api/admin/reports`, `GET/PATCH /api/admin/contact-messages`, `GET/POST /api/admin/support-messages`, `GET/POST /api/admin/announcements`, `GET/PUT /api/admin/permissions`, `GET/PUT /api/admin/settings`, `GET /api/admin/activity-logs`

---

## 7. Payments & Scheduled Automation (`routes/paymentRoutes.js`, `routes/cronRoutes.js`)

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/payments` | Authenticated | Customer own payments vs Admin all ledger payments. |
| `POST` | `/api/payments/create-order` | Authenticated | Creates server-validated Razorpay order (`currency: INR`). |
| `POST` | `/api/payments/verify` | Authenticated | Verifies Razorpay HMAC-SHA256 signature with idempotent guard (prevents double-settlement), marks invoice `Paid`, and triggers `payment-confirmation` email. |
| `POST` | `/api/payments/webhook` | Razorpay HMAC Header | Verifies `x-razorpay-signature` against raw body before idempotent invoice settlement. |
| `GET` | `/api/cron/reminders` | Vercel Cron / Bearer `CRON_SECRET` | Evaluates 30/15/7-day and Expired AMC thresholds, marks overdue maintenance schedules, and triggers `amc-renewal` emails + notifications. |
