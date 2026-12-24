# LAVISH — Customized Elevator Solutions & Enterprise ERP (LiftPro)

Full-stack architectural elevator showcase, interactive Three.js 3D showroom & cabin configurator, and complete real-time Enterprise Resource Planning (ERP) platform engineered for **Vercel + Supabase PostgreSQL / Auth / Storage / Realtime**.

**Production Target Domain:** `https://lift-pro-ecru.vercel.app`

---

## Project Architecture

```text
LiftPro/
├── api/
│   └── index.js                # Vercel serverless Express entry point
├── app.js                      # Main Express 5 application (APIs, CORS, Helmet, Rate Limiter, Static fallback)
├── server.js                   # Local Node development server entry
├── vercel.json                 # Vercel Functions, Cron (/api/cron/reminders), Rewrites & CDN Cache headers
├── package.json                # Dependencies & verification scripts
├── .env.example                # Non-secret environment variable template
├── config/
│   ├── publicSite.js           # Production domain & origin resolver (zero localhost fallback in prod)
│   ├── supabase.js             # Supabase Auth, PostgREST, Storage & sb_* opaque key header handler
│   ├── email.js                # Nodemailer SMTP & HTML template renderer
│   └── multer.js               # Upload size (4 MB) & MIME guard
├── controllers/                # Auth, Registration/OTP, Customer, Employee, Admin, Attendance, HR/Payroll, Operations, Payments
├── middleware/                 # JWT verification, RBAC role & module permission guards, Rate Limiter, Error Handler
├── routes/                     # Modular Express routers (/api/*)
├── utils/
│   └── istTime.js              # Asia/Kolkata business date, Haversine geofencing & overnight shift math
├── emails/                     # 22 branded HTML templates (Supabase Auth + Transactional ERP alerts)
├── database/
│   ├── schema.sql              # Core relational tables
│   ├── functions.sql           # Core database functions & triggers
│   ├── policies.sql            # Core RLS policies & storage buckets
│   ├── seed.sql                # Lift models catalog seed
│   └── migrations/             # Incremental ERP migrations (001–004) + Rollback (005)
├── public/                     # Static frontend served directly from Vercel Edge CDN
│   ├── index.html              # Continuous 3D Skyscraper & Elevator Experience
│   ├── pages/                  # login.html, verify.html, forgot.html, brochure.html, admin/, employee/, user/
│   ├── css/                    # Public styles & .dash-body Enterprise Portal design tokens
│   ├── js/                     # Three.js showroom modules, erp-shell.js, Auth, Realtime, Admin/Employee/Customer SPAs
│   ├── models/                 # Draco/Meshopt compressed GLB 3D elevator & lobby models
│   └── textures/               # KTX2 PBR material sets & architectural HDRI environment
├── scripts/
│   └── migrate.js              # Incremental PostgreSQL migration & seed runner
└── tests/
    ├── verify_production.js    # Production readiness, assets, security & HTTP endpoint tests
    └── verify_erp.js           # ERP workflow, RBAC, IST/geofence/payroll/installations & negative tests
```

---

## Quick Start & Testing

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Verify production readiness & ERP suite:**
   ```bash
   npm run verify
   node tests/verify_erp.js
   ```
3. **Run locally (optional development):**
   Copy `.env.example` to `.env` (or use local non-tracked `.env`) and start:
   ```bash
   npm start
   ```

---

## Enterprise Documentation & Guides

- **System Architecture & Security Model:** [SYSTEM_ARCHITECTURE.md](./SYSTEM_ARCHITECTURE.md)
- **REST API Reference:** [API_DOCUMENTATION.md](./API_DOCUMENTATION.md)
- **PostgreSQL Schema & ER Diagram:** [DATABASE_ER_DIAGRAM.md](./DATABASE_ER_DIAGRAM.md)
- **Vercel Deployment Checklist:** [DEPLOYMENT.md](./DEPLOYMENT.md)
- **Supabase Auth, Google OAuth & Storage:** [SUPABASE_SETUP.md](./SUPABASE_SETUP.md)
- **Email Templates & Custom SMTP (SPF/DKIM/DMARC):** [EMAIL_SETUP.md](./EMAIL_SETUP.md)
- **Administrator & Super Admin Setup Guide:** [ADMIN_SETUP_GUIDE.md](./ADMIN_SETUP_GUIDE.md)
- **Employee Onboarding & Field Portal Guide:** [EMPLOYEE_ONBOARDING_GUIDE.md](./EMPLOYEE_ONBOARDING_GUIDE.md)
- **Automated Test & Verification Report:** [TESTING_REPORT.md](./TESTING_REPORT.md)
