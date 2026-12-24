# LAVISH Elevator Systems (LiftPro) — Verification & Testing Report

**Verification Scope:** Local automated checks (`tests/verify_production.js` and `tests/verify_erp.js`) executed against the current codebase in `d:\LiftPro` using an ephemeral local Express 5 HTTP server, real middleware/controllers/utilities, static asset inspection, and deterministic mocked Supabase responses (so no production Supabase database records or external payment/email endpoints were mutated).

---

## 1. Production Readiness Suite (`npm run verify` -> `tests/verify_production.js`)

**Observed Result:** `14 passed, 0 failed.`

| # | Check | Outcome |
|---|---|---|
| 1 | Required root Vercel & Supabase architecture files exist (`app.js`, `api/index.js`, `vercel.json`, `.env.example`, `tests/verify_erp.js`, docs) | PASS |
| 2 | Node `--check` syntax validation across all CJS backend modules, client scripts & ESM 3D showroom modules (`--input-type=module`) | PASS |
| 3 | `vercel.json` valid JSON, `/api/(.*)` -> `/api/index.js`, `/frontend/(.*)` -> `/$1`, and function config | PASS |
| 4 | `config/publicSite.js` prioritizes `FRONTEND_URL` / `VERCEL_PROJECT_PRODUCTION_URL` and rejects localhost in production | PASS |
| 5 | `config/supabase.js` supports `NEXT_PUBLIC_SUPABASE_*` env names and omits `Authorization` bearer on opaque `sb_*` keys | PASS |
| 6 | Zero hardcoded `localhost` / `127.0.0.1` URLs inside `public/` HTML, CSS, or JS | PASS |
| 7 | Zero private secrets (`SUPABASE_SECRET_KEY`, `SERVICE_ROLE_KEY`, `RAZORPAY_KEY_SECRET`, `EMAIL_PASSWORD`, `sb_secret_`) in `public/` or `.env.example` defaults | PASS |
| 8 | Case-exact internal `src`/`href` link & 3D `.glb`/`.hdr`/brand asset resolution across 12 main public & ERP portal HTML pages | PASS |
| 9 | All 22 branded HTML email templates (`confirm`, `reset`, `email-change`, `invitation`, plus 18 transactional templates) exist & render with HTML escaping | PASS |
| 10 | `GET /` returns `index.html` HTTP `200` with zero legacy `/frontend/` reference leaks | PASS |
| 11 | `GET /api`, `GET /api/health`, `GET /api/public/config` return HTTP `200` with zero secret exposure | PASS |
| 12 | Static public pages and 3D assets (`/models/glass-panoramic.glb`, `/frontend/models/glass-panoramic.glb`) serve HTTP `200` | PASS |
| 13 | Protected routes (`/api/auth/me`, `/api/customer/dashboard`, `/api/employee/dashboard`, `/api/admin/dashboard`, `/api/notifications`) reject unauthenticated requests (`401`) | PASS |
| 14 | Auth validation (`verify-otp`, `resend-verification`, `forgot-password`) returns clean `400` on missing payloads without `500` crashes | PASS |

---

## 2. Enterprise ERP Functional, Security & Logic Suite (`node tests/verify_erp.js`)

**Observed Result:** `12 passed, 0 failed.`

| # | Check | Verification Mode | Outcome |
|---|---|---|---|
| 1 | `Asia/Kolkata` pre-midnight (`23:55 IST`) & post-midnight (`00:05 IST`) business date conversion | Unit (`utils/istTime.js`) | PASS |
| 2 | Late check-in grace period evaluation in IST, Haversine geofence meter distance, and `en-IN` INR currency formatting | Unit (`utils/istTime.js`) | PASS |
| 3 | Granular `requirePermission("security", "Manage")` blocks standard `Administrator` (`403`) while allowing `Super Administrator` | Unit (`middleware/rbac.js`) | PASS |
| 4 | Incremental migrations `002`–`005` verify `uniq_attendance_open_session`, `erp_apply_stock_transaction`, `erp_decide_leave_request`, RLS policies, 11 private buckets & rollback script | Static SQL inspection | PASS |
| 5 | Admin, Employee, and Customer ERP HTML dashboards load `Chart.js`, `erp-shell.js`, and unified `.dash-body` styles without legacy deprecated neon accent colors | Static HTML inspection | PASS |
| 6 | Cross-role API isolation denies `Customer` from `/api/admin/*` & `/api/employee/*` (`403`), denies `Employee` from `/api/admin/*` & `/api/customer/*` (`403`), blocks `Administrator` from `PUT /api/admin/permissions` (`403`), allows `Super Administrator` (`200`), and rejects `Suspended` accounts (`403`) | Local Express HTTP + Mocked Supabase | PASS |
| 7 | Smart attendance blocks duplicate open-session check-in (`409`), blocks strict out-of-geofence without explanation (`400 OUT_OF_GEOFENCE_REASON_REQUIRED`), and accepts check-in with reason (`Pending` approval, `201`) | Local Express HTTP + Mocked Supabase | PASS |
| 8 | Administrative attendance edit rejects missing reason (`400`) and persists `activity_logs` audit snapshot when reason provided (`200`) | Local Express HTTP + Mocked Supabase | PASS |
| 9 | Installation Stage `12+` blocks strictly without `safety_inspection_doc` (`400 SAFETY_CERTIFICATE_REQUIRED`) and succeeds when certificate attached (`200`) | Local Express HTTP + Mocked Supabase | PASS |
| 10 | Leave application rejects overlapping leave dates (`409`) and stock RPC error handling prevents negative inventory (`400`) | Local Express HTTP + Mocked Supabase | PASS |
| 11 | Configurable payroll calculates allowances, OT & policy deductions dynamically without hardcoded percentages, and skips overwriting `Locked` payroll records | Local Express HTTP + Mocked Supabase | PASS |
| 12 | Razorpay signature verification rejects invalid HMAC (`400`), settles valid HMAC (`200`), enforces idempotent `alreadyVerified: true` on replay (`200`), and `/api/cron/reminders` enforces `CRON_SECRET` (`401` / `200`) | Local Express HTTP + Mocked Supabase | PASS |

---

## 3. Checks Requiring Live Cloud Credentials & Owner Action (Not Executed Here)

Because Supabase database credentials (`DATABASE_URL`), Vercel deployment tokens, Google Cloud OAuth client secrets, live SMTP credentials, and Razorpay live keys are managed by the project owner outside automated sandbox execution, the following must be verified directly in production after running migrations:

1. **Incremental SQL Execution:** Run `002_enterprise_erp_schema.sql`, `003_enterprise_erp_functions.sql`, and `004_enterprise_erp_policies.sql` in Supabase SQL Editor and confirm zero constraint conflicts against existing records.
2. **Live Google OAuth & Mobile Email OTP:** Confirm `Site URL` and `Redirect URLs` in Supabase point to `https://lift-pro-ecru.vercel.app`, test `Continue with Google` across Customer, Employee, and Admin accounts, and confirm OTP registration verification from a separate mobile device.
3. **Live Realtime & Private Storage:** Test signed direct uploads (`PUT`) across all 11 private buckets and observe live `supabase_realtime` updates between Admin, Employee, and Customer browser sessions.
4. **Live Vercel Cron & Razorpay Webhook:** Confirm `CRON_SECRET` is configured in Vercel Environment Variables and trigger a manual or Razorpay test-mode payment + webhook callback.
