# LAVISH — Branded Email Templates & Custom SMTP Setup Guide

This guide configures **real customer email delivery** without spam filtering across Gmail, Outlook, iOS Mail, and corporate inboxes.

---

## 1. Email Delivery Architecture
To prevent duplicate emails and protect sender reputation:
- **Supabase Auth (Native):** Sends all authentication emails (`confirm.html`, `reset.html`, `email-change.html`, `invitation.html`) via Custom SMTP using Supabase's token/link engine (`{{ .ConfirmationURL }}` and `{{ .Token }}`).
- **Node/Express Backend (Transactional via Nodemailer):** Sends post-verification welcome (`welcome.html`), employee/admin onboarding (`employee-invitation.html`, `admin-invitation.html`), quotation updates, and password-changed alerts (`password-changed.html`).

---

## 2. Upload Branded LAVISH Templates to Supabase Auth
1. Open **Supabase Dashboard -> Authentication -> Email Templates**.
2. Set **Confirm signup** subject to:
   `Welcome to LAVISH | Verify Your Email Address`
   and paste the contents of `emails/confirm.html`.
3. Set **Reset password** subject to:
   `LAVISH | Password Reset Request`
   and paste `emails/reset.html`.
4. Set **Change email address** subject to:
   `LAVISH | Confirm Email Address Update`
   and paste `emails/email-change.html`.
5. Set **Invite user** subject to:
   `You Are Invited to LAVISH Elevator Systems`
   and paste `emails/invitation.html`.
6. Click **Save** on each template.

> [!NOTE]
> All Supabase templates use `{{ .SiteURL }}/images/MainLogo.png` so the original LAVISH logo renders cleanly over HTTPS once **Site URL** is set to your Vercel production domain.

---

## 3. Recommended Custom SMTP Providers

Supabase's built-in mailer is strictly rate-limited and meant only for testing. Connect a dedicated SMTP provider in **both**:
1. **Supabase Dashboard -> Project Settings -> Authentication -> SMTP Settings**
2. **Vercel Project -> Environment Variables** (`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `EMAIL`, `EMAIL_PASSWORD`, `EMAIL_FROM`)

| Provider | SMTP Host | Port | Username | Sender Example |
|---|---|---|---|---|
| **Resend** | `smtp.resend.com` | `465` (SSL) / `587` | `resend` | `LAVISH Elevator Systems <no-reply@yourdomain.com>` |
| **Brevo** | `smtp-relay.brevo.com` | `587` (STARTTLS) | Brevo login email | `LAVISH Elevator Systems <no-reply@yourdomain.com>` |
| **Amazon SES** | `email-smtp.<region>.amazonaws.com` | `465` / `587` | SES SMTP Username | `LAVISH Elevator Systems <no-reply@yourdomain.com>` |
| **Google Workspace SMTP** | `smtp.gmail.com` | `465` (SSL) | Workspace email + App Password | `LAVISH Elevator Systems <support@yourdomain.com>` |

Set **Sender Name** in Supabase SMTP Settings to:
`LAVISH Elevator Systems`

---

## 4. DNS Verification Records (SPF, DKIM, DMARC)
Inside your domain DNS registrar (Cloudflare, Route 53, GoDaddy, Namecheap):
1. **SPF (`TXT` on `@` or subdomain):** Add the `include:` mechanism supplied by your SMTP provider (e.g., `v=spf1 include:_spf.resend.com ~all` or provider instructions). Do not publish multiple `v=spf1` records for the same hostname.
2. **DKIM (`CNAME` or `TXT`):** Publish the cryptographic DKIM public key records provided by Resend / Brevo / SES / Google Workspace so receiving servers verify LAVISH signatures.
3. **DMARC (`TXT` on `_dmarc`):** Start with monitoring alignment:
   `v=DMARC1; p=quarantine; rua=mailto:dmarc@yourdomain.com; adkim=s; aspf=s`
4. Wait until your provider dashboard shows **Verified**, then test signing up on `https://your-domain.vercel.app/pages/login.html` with a real Gmail and Outlook address.
