# LAVISH Database Migration Plan & Setup

## Inspection Findings
- Previous `database/database.sql` and `database/sample_data.sql` were empty (`0 bytes`).
- No local PostgreSQL instance was active, and existing backend models (`backend/models/*.js`) referenced:
  - `users`, `customers`, `employees`, `lifts`, `complaints`, `services`, `attendance`, `payments`, `notifications`.
- The legacy `users` table stored a plain-text/bcrypt `password` column; in the Supabase architecture, passwords are managed exclusively by `auth.users` (Supabase Auth), linked 1:1 via `public.users.auth_user_id`.

## Migration Execution Order
Run these files in the **Supabase SQL Editor** (or via `psql`) in exact order:

1. [`schema.sql`](./schema.sql) — Creates all 18 application tables (`users`, `customers`, `employees`, `lift_models`, `lifts`, `lift_customizations`, `quotation_requests`, `complaints`, `services`, `attendance`, `invoices`, `payments`, `notifications`, `documents`, `contact_messages`, `support_messages`, `company_settings`, `activity_logs`), foreign keys, constraints, and indexes.
2. [`functions.sql`](./functions.sql) — Creates `updated_at` triggers, RLS helper functions (`current_app_user_id`, `current_app_role`, `current_customer_id`, `current_employee_id`), `handle_new_auth_user()` trigger on `auth.users`, working-hours calculation trigger, auto-numbering triggers, and automated notification/payment triggers.
3. [`policies.sql`](./policies.sql) — Enables RLS across all tables, configures role-based policies (`Administrator`, `Employee`, `Customer`), creates the 8 Supabase Storage buckets (`profile-images`, `employee-documents`, `customer-documents`, `lift-images`, `lift-models`, `invoices`, `service-reports`, `company-assets`), and enables Supabase Realtime publications.
4. [`seed.sql`](./seed.sql) — Seeds default company settings and the 8 LAVISH elevator models with `base_price = NULL` until configured by an Administrator.

## Creating the First Administrator Account
1. Sign up or create a user in Supabase Auth (Authentication -> Users).
2. Promote that user in SQL Editor:
   ```sql
   UPDATE public.users
   SET role = 'Administrator', account_status = 'Active'
   WHERE email = 'admin@yourcompany.com';
   ```
   Public registration and Google OAuth always assign `Customer` and never allow `Administrator` or `Employee` self-registration.
