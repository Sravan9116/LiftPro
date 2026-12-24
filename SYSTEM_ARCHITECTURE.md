# LAVISH Elevator Systems (LiftPro) — Enterprise Cloud System Architecture

## 1. End-to-End Platform Data & Authentication Flow

```mermaid
flowchart TD
    Web["LAVISH Website"] --> Login["Unified Login"]
    Login --> SupaAuth["Supabase Authentication"]
    SupaAuth --> RoleVer["Role Verification"]

    RoleVer --> AdminDash["Admin Dashboard"]
    RoleVer --> EmpDash["Employee Dashboard"]
    RoleVer --> CustDash["Customer Dashboard"]

    RT["Realtime Updates"] --> AdminDash
    RT --> EmpDash
    RT --> CustDash

    AdminDash --> Api["Express REST APIs"]
    EmpDash --> Api
    CustDash --> Api

    Api --> Storage["Private Cloud Storage"]
    Api --> MailPay["Email and Payments"]
    Api --> Pg["Supabase PostgreSQL"]

    Pg --> RT
```

---

## 2. Deployment & Security Stack

| Layer | Technology | Responsibility |
|---|---|---|
| **Edge CDN & Static Web** | Vercel Edge Network (`public/`) | Serves 3D Three.js Showroom (`index.html`, Draco `.glb` models, `.hdr`/`.ktx2` assets), public pages, and Admin / Employee / Customer portal SPAs with immutable caching headers (`vercel.json`). |
| **Serverless Compute** | Express 5 on Vercel (`api/index.js` -> `app.js`) | Runs all `/api/*` REST modules, Helmets security headers, strict origin CORS whitelist (`config/publicSite.js`), IP rate limiters (`middleware/rateLimiter.js`), and daily scheduled cron checks (`/api/cron/reminders`). |
| **Authentication** | Supabase Auth (Email/Password, 6-digit OTP, PKCE Google OAuth) | Zero-trust JWT verification on every request via `middleware/auth.js`. Public self-signup / first-time Google OAuth ALWAYS defaults strictly to `Customer`. |
| **Authorization (RBAC)** | Postgres `roles`, `permissions`, `role_permissions` + `middleware/rbac.js` | Enforces both coarse role guards (`Super Administrator`, `Administrator`, `Employee`, `Customer`) and per-module granular checks (`View`, `Create`, `Edit`, `Approve`, `Assign`, `Export`, `Archive`, `Manage`) server-side and in Supabase RLS. |
| **Database & Realtime** | Supabase PostgreSQL (`database/`) | Atomic RPC transactions (`erp_apply_stock_transaction`, `erp_decide_leave_request`), IST (`Asia/Kolkata`) temporal helpers, sequential `LAV-*` triggers, and Postgres Changes streaming (`supabase_realtime`). |
| **Private File Storage** | 11 Private Supabase Storage Buckets | Direct signed client upload URLs (`PUT`) bypass Vercel 4.5 MB payload limits safely while enforcing owner path prefix isolation (`<auth_user_id>/...`). |
| **Mail & Payments** | Nodemailer SMTP + 22 HTML Templates / Razorpay SDK | Branded emails across auth & ERP lifecycle triggers; server-verified Razorpay orders + HMAC webhook validation (`controllers/paymentController.js`). |
