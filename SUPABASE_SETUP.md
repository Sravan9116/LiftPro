# LAVISH Elevator Systems — Supabase Auth, Google OAuth, Database & Storage Setup

Target Production Site URL: `https://lift-pro-ecru.vercel.app`

---

## 1. Supabase Authentication URLs (Fix Localhost Redirects)
Open **Supabase Dashboard -> Authentication -> URL Configuration**:
1. **Site URL:** Set to exact production HTTPS origin:
   `https://lift-pro-ecru.vercel.app`
2. **Redirect URLs:** Add every allowed callback URL:
   - `https://lift-pro-ecru.vercel.app/pages/login.html`
   - `https://lift-pro-ecru.vercel.app/pages/verify.html`
   - `https://lift-pro-ecru.vercel.app/pages/forgot.html`
   - `https://lift-pro-ecru.vercel.app/pages/user/user-dashboard.html`
   - `https://lift-pro-ecru.vercel.app/pages/employee/employee-dashboard.html`
   - `https://lift-pro-ecru.vercel.app/pages/admin/admin-dashboard.html`
   - `https://lift-pro-ecru.vercel.app/**`
   *(For temporary local development only, you may add `http://localhost:5000/**`, and remove it before final security hardening.)*

---

## 2. Google Cloud Console & Supabase Google OAuth Configuration

To enable **Continue with Google** across Super Administrators, Administrators, Employees, and Customers on one unified `/pages/login.html`:

### Step A — Google Cloud Console
1. Open **Google Cloud Console -> APIs & Services -> OAuth consent screen**.
   - Select **External**, enter App Name **LAVISH Elevator Systems**, User Support Email, and Authorized Domain `lift-pro-ecru.vercel.app` (plus `supabase.co`).
   - Add scopes: `openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile`.
   - Set Publishing Status to **In Production** (otherwise uninvited customers will receive `Access blocked`).
2. Open **APIs & Services -> Credentials -> Create Credentials -> OAuth client ID -> Web application**:
   - **Authorized JavaScript origins**:
     - `https://lift-pro-ecru.vercel.app`
     - `https://xtkhptzyijlbnlmzvwtp.supabase.co`
   - **Authorized redirect URIs**:
     - Copy the exact **Callback URL** from **Supabase Dashboard -> Authentication -> Providers -> Google**, typically:
       `https://xtkhptzyijlbnlmzvwtp.supabase.co/auth/v1/callback`
3. Copy the generated **Client ID** and **Client Secret**.

### Step B — Supabase Provider Configuration
1. Open **Supabase Dashboard -> Authentication -> Providers -> Google**.
2. Enable **Google enabled**.
3. Paste Google **Client ID** and **Client Secret**, then click **Save**.
4. **Role Security Guarantee (`controllers/authController.js`)**:
   - Never assign elevated roles from Google metadata.
   - When an existing verified Administrator, Super Administrator, or Employee signs in with Google, LAVISH links/authenticates against their matching `public.users` record and redirects automatically to their authorized dashboard.
   - Unknown Google accounts always provision strictly as `Customer`.

---

## 3. Storage Buckets Setup
Execute `database/policies.sql` + `database/migrations/004_enterprise_erp_policies.sql` to create **11 private Storage buckets**:
- `profile-images`
- `customer-documents`
- `employee-documents`
- `service-reports`
- `lift-drawings`
- `employee-profile-images`
- `attendance-photos`
- `installation-images`
- `complaint-images`
- `salary-slips`
- `quotation-documents`

All buckets enforce `public = false` and authenticated RLS ownership policies so sensitive ID documents, selfies, salary slips, and drawings require signed URLs.

---

## 4. Database Realtime Verification
Confirm `004_enterprise_erp_policies.sql` added live tables to `supabase_realtime` publication (`attendance`, `attendance_corrections`, `leave_requests`, `installations`, `installation_progress`, `complaints`, `services`, `amc_contracts`, `material_requests`, `invoices`, `payments`, `notifications`, `support_messages`, `announcements`).
