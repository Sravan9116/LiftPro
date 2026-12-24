# LAVISH — Step-by-Step Vercel Production Deployment Guide

Follow these 15 steps to deploy **LiftPro / LAVISH Elevator Systems** to a live public HTTPS domain on Vercel so customers, engineers, and administrators can access the entire platform from any laptop or mobile device without your computer running.

---

## 1. Prepare and Push Repository to GitHub
1. Ensure no secrets exist in tracked files (never commit `.env`, `backend/.env`, `node_modules/`, or ZIP backups).
2. Confirm `.gitignore`, `.vercelignore`, `.env.example`, `vercel.json`, `api/index.js`, and root `package.json` are committed cleanly.
3. Push your repository to your GitHub account (`git push origin main`).

## 2. Create a Vercel Account & Import Project
1. Sign in to [vercel.com](https://vercel.com) (using GitHub SSO recommended).
2. Click **Add New... -> Project**.
3. Locate your `LiftPro` GitHub repository and click **Import**.

## 3. Set Framework Preset
- Under **Build and Output Settings -> Framework Preset**, select **Other**.

## 4. Set Root Directory
- Confirm **Root Directory** is set to `.` (repository root).

## 5. Build Command & Output Directory
- Leave **Build Command** empty (or disabled override) so Vercel simply installs root `package.json` dependencies.
- Leave **Output Directory** empty — Vercel automatically detects and serves `public/**` via its global Edge CDN while running `/api/*` through `api/index.js`.

## 6. Configure Node.js Runtime Version
- In Vercel **Project Settings -> General -> Node.js Version**, select **22.x** (or **20.x**), matching `"engines": { "node": ">=20.0.0" }` in `package.json`.

## 7. Add Environment Variables
In Vercel **Project Settings -> Environment Variables** (select **Production**, and optionally **Preview**), add every required key from `.env.example`:

| Variable Name | Value / Notes | Expose to Client? |
|---|---|---|
| `NODE_ENV` | `production` | Server only |
| `FRONTEND_URL` | Your production HTTPS origin once assigned (e.g. `https://lavish-elevators.vercel.app`) — **never** `localhost`, **no** trailing slash | Server only |
| `SUPABASE_URL` | `https://your-project-ref.supabase.co` | Public (via `/api/public/config`) |
| `SUPABASE_PUBLISHABLE_KEY` | Your Supabase `anon` / publishable key | Public (via `/api/public/config`) |
| `SUPABASE_SECRET_KEY` | Your Supabase `service_role` / secret key | **NEVER expose to browser** |
| `JWT_SECRET` | Random 32+ character cryptographic secret | **NEVER expose to browser** |
| `RAZORPAY_KEY_ID` | Your live/test Razorpay Key ID (if payments active) | Public Key ID only |
| `RAZORPAY_KEY_SECRET` | Your Razorpay Key Secret | **NEVER expose to browser** |
| `SMTP_HOST` | e.g. `smtp.resend.com`, `smtp-relay.brevo.com`, `smtp.gmail.com` | Server only |
| `SMTP_PORT` | `465` (SSL) or `587` (STARTTLS) | Server only |
| `SMTP_SECURE` | `true` (port `465`) or `false` (port `587`) | Server only |
| `EMAIL` | Verified SMTP username / sender address | Server only |
| `EMAIL_PASSWORD` | SMTP password / App Password / API key | **NEVER expose to browser** |
| `EMAIL_FROM` | `"LAVISH Elevator Systems <no-reply@yourdomain.com>"` | Server only |

## 8. Deploy to Production
1. Click **Deploy**.
2. Wait 30–60 seconds for Vercel to bundle `api/index.js` and deploy `public/`.
3. Copy your assigned production HTTPS URL (for example, `https://lavish-elevators.vercel.app`).

## 9. Lock Production Domain (`FRONTEND_URL`) & Verify Endpoints
1. Go to Vercel **Project Settings -> Environment Variables**.
2. Update `FRONTEND_URL` to your exact HTTPS URL (no trailing slash).
3. Trigger a quick **Redeploy** so server routes resolve `FRONTEND_URL` first.
4. Test these URLs in your browser:
   - `https://your-domain.vercel.app/` (3D Elevator Experience)
   - `https://your-domain.vercel.app/api/health` (JSON health check showing `environment: "production"` and `supabaseConfigured: true`)
   - `https://your-domain.vercel.app/api/public/config` (verifies `siteUrl`, `supabaseUrl`, and `supabasePublishableKey` without exposing secrets)
   - `https://your-domain.vercel.app/pages/login.html`

## 10. Configure Supabase URL Configuration
In **Supabase Dashboard -> Authentication -> URL Configuration**:
- Set **Site URL** to:
  ```text
  https://your-domain.vercel.app
  ```
- Under **Redirect URLs**, add ALL of these:
  ```text
  https://your-domain.vercel.app/**
  https://your-domain.vercel.app/pages/verify.html
  https://your-domain.vercel.app/pages/login.html
  https://your-domain.vercel.app/pages/forgot.html
  ```
- Also add your Vercel Preview wildcard if you test branches:
  ```text
  https://*-your-vercel-scope.vercel.app/**
  ```
- Remove any `http://localhost` Site URL when deploying publicly.

## 11. Upload Branded Email Templates into Supabase Auth
See [EMAIL_SETUP.md](./EMAIL_SETUP.md) and paste:
- `emails/confirm.html` into **Confirm signup**
- `emails/reset.html` into **Reset password**
- `emails/email-change.html` into **Change email address**
- `emails/invitation.html` into **Invite user**

All templates load `MainLogo.png` from `{{ .SiteURL }}/images/MainLogo.png`, meaning once Supabase **Site URL** is HTTPS, Gmail, Outlook, and mobile mail apps render the logo properly.

## 12. Enable Custom SMTP for Real Customer Delivery
Follow [EMAIL_SETUP.md](./EMAIL_SETUP.md) to configure Resend / Brevo / Amazon SES / Google Workspace SMTP inside **both** Supabase Auth Settings and Vercel Environment Variables, and publish **SPF**, **DKIM**, and **DMARC** TXT records on your domain DNS.

## 13. Enable Continue with Google OAuth
Follow the Google Cloud Console + Supabase section in [SUPABASE_SETUP.md](./SUPABASE_SETUP.md) to whitelist your production domain and add Supabase's callback URL (`https://<project-ref>.supabase.co/auth/v1/callback`).

## 14. Test Complete Authentication & Dashboards Across Devices
1. **Register on Laptop, Verify on Mobile Phone:**
   - Open `https://your-domain.vercel.app/pages/login.html` -> **Customer Sign Up** -> register with a real inbox.
   - Confirm you land on `/pages/verify.html?email=...` with the 6-digit OTP boxes and 60s countdown.
   - Open the verification email on your **mobile phone**: tap **VERIFY MY EMAIL ADDRESS** (or type the 6-digit OTP code from the email). Confirm mobile lands directly on your domain and activates the Customer Portal — zero localhost errors!
2. **Test Google OAuth, Password Recovery, Quote Submission, 3D Studio (`/pages/brochure.html`), and Realtime Dashboards** (`Customer`, `Employee`, `Administrator`).
3. **Test Cloud File Upload** inside Customer Documents (`< 10 MB`) to verify direct signed upload to Supabase Storage without hitting Vercel's 4.5 MB API limit.

## 15. Optional Custom Domain & Automatic Deployments
- In Vercel **Project Settings -> Domains**, connect a custom domain (e.g. `portal.yourdomain.com`) with CNAME/A records.
- Once connected, update:
  1. `FRONTEND_URL` in Vercel Env Vars -> Redeploy
  2. Supabase **Site URL** + **Redirect URLs**
  3. Google Cloud Console **Authorized JavaScript Origins**
- Every subsequent `git push origin main` automatically builds and publishes zero-downtime updates on Vercel.
