# LAVISH — Customized Elevator Solutions (LiftPro)

Full-stack architectural elevator showcase, interactive Three.js 3D showroom & cabin configurator, customer/technician/administrator enterprise portals, and automated cloud deployment architecture built for **Vercel + Supabase**.

---

## Project Architecture

```text
LiftPro/
├── api/
│   └── index.js                # Vercel serverless Express entry point
├── app.js                      # Main Express 5 application (routes, security, static fallback)
├── server.js                   # Local Node development server entry
├── vercel.json                 # Vercel Functions, Rewrites & Edge CDN Cache headers
├── package.json                # Dependencies & scripts
├── .env.example                # Safe environment variable template
├── config/
│   ├── publicSite.js           # Production domain & origin resolver (zero localhost fallback in prod)
│   ├── supabase.js             # Supabase Auth, PostgREST & Signed Storage helper
│   ├── email.js                # Branded template mailer & Custom SMTP (Resend/Brevo/SES/Google)
│   ├── multer.js               # Upload size & MIME guard (4 MB serverless proxy limit)
│   └── logger.js               # Request logger
├── controllers/                # Auth, Registration/OTP, Customer, Employee, Admin, Public, Payments
├── middleware/                 # JWT verification, RBAC role guards, Rate Limiter, Error Handler
├── routes/                     # Modular Express routers (/api/*)
├── emails/                     # Branded responsive HTML email templates (Supabase + Transactional)
├── database/                   # PostgreSQL schema, functions, RLS policies, seed & migrations
├── public/                     # Static frontend served directly from Vercel Edge CDN
│   ├── index.html              # Continuous 3D Skyscraper & Elevator Experience
│   ├── pages/                  # login.html, verify.html (OTP), forgot.html, brochure.html, dashboards
│   ├── css/                    # Design tokens & responsive UI styles
│   ├── js/                     # Showroom WebGL modules, Auth, Realtime & Direct Storage uploads
│   ├── models/                 # Draco/Meshopt compressed GLB 3D elevator & lobby models
│   └── textures/               # KTX2 PBR material sets & architectural HDRI environment
├── scripts/
│   └── migrate.js              # Database schema/seed runner
└── tests/
    └── verify_production.mjs   # Route, URL safety, asset path & security test suite
```

---

## Quick Local Development

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment variables:**
   Copy `.env.example` to `.env` (or keep existing `backend/.env` for local use) and fill in your Supabase & SMTP credentials. Never commit `.env`.
3. **Run local server:**
   ```bash
   npm start
   ```
4. **Verify production readiness & routes:**
   ```bash
   npm run verify
   ```

---

## Cloud Deployment & Configuration Guides

- **Full Vercel Deployment Checklist (15 Steps):** [DEPLOYMENT.md](./DEPLOYMENT.md)
- **Supabase Database, Auth Redirects, Google OAuth & Storage:** [SUPABASE_SETUP.md](./SUPABASE_SETUP.md)
- **Custom SMTP & Branded Email Templates (SPF / DKIM / DMARC):** [EMAIL_SETUP.md](./EMAIL_SETUP.md)
