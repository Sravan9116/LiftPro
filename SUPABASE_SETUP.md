# LAVISH — Supabase Production Configuration Guide

Complete backend, authentication, Google OAuth, Realtime, and Storage setup for Supabase.

---

## 1. Database Schema & Migrations
If initializing a fresh Supabase project (skip if already populated, or inspect scripts before re-running):

Run the SQL scripts inside **Supabase Dashboard -> SQL Editor** in exact order:
1. `database/schema.sql` — Core tables (`users`, `customers`, `employees`, `lifts`, `lift_models`, `lift_customizations`, `quotation_requests`, `complaints`, `services`, `attendance`, `invoices`, `payments`, `documents`, `support_messages`, `notifications`, `contact_messages`, `company_settings`, `activity_logs`).
2. `database/functions.sql` — `handle_new_auth_user()` trigger (automatically assigns `role = 'Customer'`), sequence triggers, `update_updated_at_column`.
3. `database/policies.sql` — Row Level Security (RLS) policies, Storage buckets (`profile-images`, `customer-documents`, `employee-documents`, `service-reports`), and `supabase_realtime` publication.
4. `database/seed.sql` — Initial 8 architectural elevator models.
5. `database/migrations/001_showroom_3d_enhancements.sql` — 3D Studio columns & model metadata (`vercel.json` + Express rewrite `/frontend/models/*` cleanly to `/models/*`, so both `/frontend/models/*.glb` and `/models/*.glb` resolve seamlessly).

Or run via CLI once `DATABASE_URL` is configured:
```bash
npm run migrate
```

---

## 2. Production URL & Redirect Allowlist
In **Supabase Dashboard -> Authentication -> URL Configuration**:
- **Site URL:** `https://your-domain.vercel.app`
- **Redirect URLs:**
  - `https://your-domain.vercel.app/**`
  - `https://your-domain.vercel.app/pages/verify.html`
  - `https://your-domain.vercel.app/pages/login.html`
  - `https://your-domain.vercel.app/pages/forgot.html`

> [!IMPORTANT]
> Make sure **Enable Email Confirmations** is toggled **ON** in Authentication -> Providers -> Email. LAVISH supports both confirmation button clicks (`{{ .ConfirmationURL }}`) and 6-digit OTP entry (`{{ .Token }}`) via `/pages/verify.html`.

---

## 3. Google OAuth Setup (Google Cloud Console + Supabase)

### A. Google Cloud Console (`console.cloud.google.com`)
1. Select or create your project and open **APIs & Services -> OAuth consent screen**.
2. Set User Type to **External**, Application Name **LAVISH Elevator Systems**, and save.
3. Open **APIs & Services -> Credentials -> Create Credentials -> OAuth 2.0 Client ID -> Web application**.
4. Under **Authorized JavaScript origins**, add:
   - `https://your-domain.vercel.app`
   - Your custom domain (if applicable)
   - `https://your-project-ref.supabase.co`
5. Under **Authorized redirect URIs**, add Supabase's callback URI (find the exact string inside Supabase Google Provider):
   - `https://your-project-ref.supabase.co/auth/v1/callback`
6. Copy the generated **Client ID** and **Client Secret**.

### B. Supabase Dashboard
1. Open **Authentication -> Providers -> Google**.
2. Toggle **Google enabled** ON.
3. Paste the **Client ID** and **Client Secret** and click **Save**.
4. Verify: Frontend clicks **Continue with Google** -> Supabase OAuth -> `/pages/login.html` -> `POST /api/auth/oauth/sync` verifies JWT server-side -> locks new OAuth sign-ins to `Customer` role -> redirects cleanly into Customer Portal.

---

## 4. Storage Buckets & Signed Direct Uploads
- Private storage buckets used: `customer-documents`, `employee-documents`, `service-reports`, and `profile-images`.
- **Direct Upload Flow (Vercel Serverless Safe):**
  1. Authenticated frontend calls `POST /api/customer/upload/sign` (or `/api/employee/upload/sign`) with metadata (`fileName`, `mimeType`, `sizeBytes`).
  2. Server validates role ownership & MIME/size rules (`<= 10 MB`), generates a Supabase signed upload URL via `SUPABASE_SECRET_KEY`, and returns `{ signedUrl, path, bucket }`.
  3. Browser uploads directly to Supabase Storage over HTTPS (`PUT`), bypassing Vercel's 4.5 MB API body limit.
  4. Frontend calls `/upload/complete` to record metadata and obtain a time-limited signed read URL.

---

## 5. Supabase Realtime Dashboards
`database/policies.sql` publishes changes on `notifications`, `complaints`, `services`, `quotation_requests`, and `support_messages` into `supabase_realtime`.
- Customers receive real-time support messages, quotation updates, service status, and notifications.
- Employees receive real-time dispatch assignments and complaints.
- Administrators receive live fleet operational updates.
- All channels clean up cleanly on `logout()` and `beforeunload`.
