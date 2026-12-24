# LAVISH Elevator Systems (LiftPro) — Vercel Production Deployment Guide

Target Production URL: `https://lift-pro-ecru.vercel.app`

---

## 1. Prerequisites
- Node.js `>= 20.0.0`
- Vercel CLI or GitHub integration linked to `https://github.com/Sravan9116/LiftPro`
- Supabase Project (`https://xtkhptzyijlbnlmzvwtp.supabase.co` or your production project)
- Custom SMTP credentials (Resend / Brevo / SES / Google Workspace) and Razorpay live keys (optional until accepting live online payments)

---

## 2. Database Setup & Incremental Migrations (Never Wipe Production Data)
Before deploying, ensure Supabase PostgreSQL has executed schemas in order inside **Supabase SQL Editor** (or via `npm run migrate` against `DATABASE_URL`):
1. `database/schema.sql` (base tables)
2. `database/functions.sql` (base functions)
3. `database/policies.sql` (base RLS & storage buckets)
4. `database/migrations/001_showroom_3d_enhancements.sql`
5. `database/migrations/002_enterprise_erp_schema.sql`
6. `database/migrations/003_enterprise_erp_functions.sql`
7. `database/migrations/004_enterprise_erp_policies.sql`

> [!WARNING]
> Only use `database/migrations/005_enterprise_erp_rollback.sql` if intentionally reverting ERP extensions in staging. Never run rollback blindly on live production data.

---

## 3. Configure Vercel Environment Variables

In **Vercel Project -> Settings -> Environment Variables** (Production & Preview), configure:

| Variable | Description | Example / Notes |
|---|---|---|
| `NODE_ENV` | Runtime mode | `production` |
| `FRONTEND_URL` | Primary HTTPS origin | `https://lift-pro-ecru.vercel.app` |
| `SUPABASE_URL` | Supabase API URL (also accepts `NEXT_PUBLIC_SUPABASE_URL`) | `https://xtkhptzyijlbnlmzvwtp.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | Supabase anon/publishable key (also accepts `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`) | `sb_publishable_...` |
| `SUPABASE_SECRET_KEY` | Supabase service role / secret key (also accepts `SUPABASE_SERVICE_ROLE_KEY`) | `sb_secret_...` (Never expose in `public/`) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE` | Transactional SMTP server | e.g., `smtp.resend.com`, `465`, `true` |
| `EMAIL`, `EMAIL_PASSWORD`, `EMAIL_FROM` | SMTP auth & display sender | `"LAVISH Elevator Systems" <no-reply@yourdomain.com>` |
| `CRON_SECRET` | Protects `/api/cron/reminders` daily trigger | Random 32+ char hex secret |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Razorpay checkout & HMAC verification (optional) | Live keys |
| `RAZORPAY_WEBHOOK_SECRET` | Razorpay webhook validation secret | Webhook secret from Razorpay Dashboard |

> [!IMPORTANT]
> Do NOT deploy `backend/.env` or any `.env` file. Both `.gitignore` and `.vercelignore` exclude them automatically.

---

## 4. Configure Vercel Cron & Routing (`vercel.json`)
`vercel.json` is preconfigured with:
- `/api/(.*) -> /api/index.js` serverless Express router
- Static CDN delivery for `public/` (`.glb`, `.hdr`, `.ktx2` cached `immutable`)
- Daily AMC expiry & maintenance schedule reminder job: `GET /api/cron/reminders` (`30 2 * * *` UTC = `08:00 AM IST` daily)

Verify Vercel automatically sets `Authorization: Bearer <CRON_SECRET>` when invoking scheduled cron routes.

---

## 5. Pre-Deploy Local Verification
Run the automated verification suite locally before pushing to Vercel:
```bash
npm install
npm run verify
node tests/verify_erp.js
```

---

## 6. Post-Deploy Production Smoke Checks
1. `GET https://lift-pro-ecru.vercel.app/api/health` -> verify `supabaseConfigured: true` and `siteUrl` matches production domain.
2. `GET https://lift-pro-ecru.vercel.app/api/public/config` -> confirm NO secrets (`SUPABASE_SECRET_KEY` / `sb_secret_*`) are returned.
3. Open `https://lift-pro-ecru.vercel.app/` -> confirm Three.js 3D showroom loads cleanly without broken paths.
4. Test Customer registration, OTP email verification from a mobile device, Unified Password Login across roles, Google OAuth Login, Smart Attendance check-in, and Customer/Employee/Admin dashboards.
