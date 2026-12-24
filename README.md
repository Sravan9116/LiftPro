# LAVISH — Customized Elevator Solutions (LiftPro)

Full-stack architectural elevator showroom, 15-point 3D customization studio, installation management, maintenance tracking, and role-based enterprise portal powered by **Three.js + WebGL 2 + Blender 5.3 GLB/KTX2**, **GSAP ScrollTrigger**, **Node.js / Express 5**, and **Supabase / PostgreSQL**.

---

## Brand & Visual Design System

The public website, brushed stainless elevator door preloader, asymmetric 28%/65%/7% layout, navigation, authentication screens, and enterprise dashboards follow the architectural contrast design system in `frontend/css/style.css`:

| Allocation | Role | Token | Value |
| :--- | :--- | :--- | :--- |
| 35% | Pure White & Pearl White Walls/Surfaces | `--pure-white` / `--pearl-white` | `#FFFFFF` / `#F3F4F6` |
| 20% | Concrete Grey Architectural Floor & Pilasters | `--concrete-grey` | `#C8CDD2` |
| 20% | Titanium Silver Doors (`#929DA8`) & Gunmetal Frames (`#343D46`) | `--titanium-silver` / `--gunmetal` | `#929DA8` / `#343D46` |
| 10% | Carbon Black Door Seam Edges & Display Headings | `--carbon-black` | `#121820` |
| 8% | Midnight Navy Primary CTAs & Nav Text | `--midnight-navy` | `#102A43` |
| 5% | Copper Bronze Interior Trim & Hover Accents | `--copper-bronze` | `#B87345` |
| 2% | Arctic Cyan & Warm 3200K Cabin LEDs | `--arctic-cyan` / `--warm-led` | `#00B8D9` / `#FFF0D5` |

- **Typography**: `Manrope` / `Plus Jakarta Sans` for headings, `Inter` for body copy, and `IBM Plex Mono` for digital floor indicators and technical specifications.
- **Asymmetric Unobstructed 3D Viewport Architecture**: Fixed full-opacity `#elevator-experience` WebGL 2 canvas (`ACESFilmicToneMapping`, calibrated exposure `0.9`, directional shadows, zero white fog overlays) framed with Left 28% copy, Center/Right 65% unobstructed elevator stage, and Far Right 7% compact brushed gunmetal COP (`#242D36`).

---

## Architecture & Directory Layout

```
LiftPro/
├── index.html                        # Floor-by-floor (G–06) interactive Three.js + GSAP ScrollTrigger elevator showroom
├── .env.example                      # Sanitized environment variable template
├── backend/
│   ├── app.js                        # Express 5 app, CORS, Helmet, REST APIs, static hosting
│   ├── server.js                     # Entry point (PORT=5000 by default)
│   ├── controllers/                  # public, auth, register, customer, employee, admin, payment
│   ├── routes/                       # Express REST route bindings with JWT & role guards
│   ├── middleware/                   # Auth & role verification middleware
│   └── scripts/migrate.js            # PostgreSQL schema, functions, policies, seed & migration runner
├── database/
│   ├── schema.sql                    # Tables: users, customers, employees, lift_models, lifts, etc.
│   ├── functions.sql                 # Database helper functions & triggers
│   ├── policies.sql                  # Row-Level Security policies
│   ├── seed.sql                      # Reference 8-model catalogue & seed defaults
│   └── migrations/
│       └── 001_showroom_3d_enhancements.sql
├── design/
│   ├── pbr_textures.py               # Generates 17 seamless 256×256 KTX2+PNG PBR texture sets & 4 HDRI maps
│   ├── build_showroom_assets.py      # Headless Blender generator for .blend sources & Draco .glb models
│   └── blends/                       # Editable Blender (.blend) source files
└── frontend/
    ├── css/                          # style.css, lavish-system.css, brochure.css, auth.css, dashboard.css, responsive.css
    ├── js/
    │   ├── main.js, api.js, auth.js, supabase.js, notifications.js
    │   ├── admin.js, employee.js, user.js, brochure.js
    │   └── showroom/                 # showroomApp.js, brochureStudioBridge.js, elevatorBuilder.js, glbLoader.js, pbrLibrary.js, audioEngine.js
    ├── models/                       # Draco-compressed .glb meshes (lobby + 8 distinct elevator classes)
    ├── textures/                     # pbr/*.ktx2 + *.png & hdri/*.hdr
    ├── vendor/                       # Local Three.js r174 and GSAP 3.12.7 + ScrollTrigger
    └── pages/
        ├── brochure.html             # 3-panel automotive-grade 3D customization studio (15 options)
        ├── about.html, services.html, contact.html, faq.html
        ├── login.html, forgot.html
        ├── admin/admin-dashboard.html
        ├── employee/employee-dashboard.html
        └── user/user-dashboard.html
```

---

## Core Experiences & Implemented Features

1. **High-Contrast 7-Floor Skyscraper Elevator Journey (`index.html`)**
   - Opening sequence displays the LAVISH emblem, `G`–`06` dark indicator track, thin Copper Bronze progress indicator, brushed stainless elevator doors with carbon-black seam, and a skip button (`sessionStorage` skips replay within the same session).
   - Fixed persistent Three.js WebGL 2 canvas (`#elevator-experience`) drives ONE continuous brushed-gunmetal/stainless panoramic elevator cabin (Copper Bronze `#B87345`, Dark Walnut, Grey Marble, and Warm `3200K` LED interior) along the `#242D36` steel & blue-tinted glass shaft (`G` Lobby `0 m` through `06` Rooftop Terrace `21.6 m`) synchronized by ONE native ScrollTrigger controller and ONE demand-driven RAF loop (`exp(-14*dt)` responsive damping, adaptive DPR, idle sleep, and `visibilitychange` pause).
   - Far-right compact physical COP (`98px`, `#242D36` outer body, `#929DA8` bezel, `#080F16` readout) displays `#00B8D9` Arctic Cyan floor numbers, directional arrows, circular `#343D46` metallic push buttons with press animation, and door/SFX toggles.
2. **3-Panel 3D Customization Studio (`frontend/pages/brochure.html`)**
   - Desktop 3-column layout: Left 15-point configurator, Center interactive WebGL 2 3D cabin viewport (orbit, zoom `+/-`, exterior, interior, first-person view, door toggle, real-time HDRI & lighting Kelvin preview, reset, fullscreen), Right live specification summary, PDF spec sheet export, configuration sharing, design comparison, save to Supabase (`POST /api/customer/customizations`), and quotation submission.
   - Real pricing shown only when configured in `lift_models`; otherwise displays `"Calculated upon admin rules / quote"`.
3. **Enterprise Portals (`admin`, `employee`, `user` dashboards)**
   - Collapsible sidebar, responsive mobile drawer, skeleton loaders, table search, status filtering, column sorting, pagination, and interactive Canvas 2D analytics charts fed strictly by live backend endpoints (`/api/admin/dashboard`, `/api/admin/reports`).
   - Razorpay checkout + server-side HMAC-SHA256 payment verification (`/api/payments/create-order`, `/api/payments/verify`).

---

## Installation & Setup

### Prerequisites
- **Node.js** 18+ and npm
- **Supabase project** (or PostgreSQL database)
- Optional (only to regenerate `.blend` / `.glb` / `.ktx2` 3D assets): **Blender 5.3+**

### 1. Environment Configuration
Copy `.env.example` to `backend/.env` and fill in your credentials:
```bash
cp .env.example backend/.env
```
Configure `PORT`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, SMTP settings, and `DATABASE_URL` / `SUPABASE_DB_URL` if running DB migrations directly.

### 2. Install Backend Dependencies
```bash
cd backend
npm install
```

### 3. Apply Database Schema & Migrations (when `DATABASE_URL` / `SUPABASE_DB_URL` is configured in `backend/.env`)
```bash
cd backend
node scripts/migrate.js
```
This runs `database/schema.sql`, `functions.sql`, `policies.sql`, `seed.sql`, and `migrations/001_showroom_3d_enhancements.sql`.

### 4. Start the Server
```bash
cd backend
npm start
# For development auto-reload:
npm run dev
```
Open `http://localhost:5000` in your browser.

### 5. Optional — Regenerate 3D PBR Textures & Blender GLB Models
```bash
python design/pbr_textures.py
blender --background --python design/build_showroom_assets.py
```

---

## API Overview

| Prefix | Highlights |
| :--- | :--- |
| `/api/public` | `GET /config`, `GET /models`, `POST /contact`, `POST /service-request`, `POST /quotations` |
| `/api/auth` | Login, registration, OAuth sync, forgot/reset password, `GET /me` |
| `/api/customer` | Dashboard, profile, `POST/GET/DELETE /customizations`, quotations, complaints, services, support chat, file uploads |
| `/api/employee` | Assigned lifts/complaints/services, attendance check-in/out, upload service proof & PDFs |
| `/api/admin` | KPI overview, CRUD for customers/employees/lifts/models, quotations, complaints, services, attendance, invoices, reports, contact messages, settings, activity logs |
| `/api/payments` | `POST /create-order`, `POST /verify` (Razorpay HMAC-SHA256), `GET /` |
| `/api/notifications` | Fetch & mark notifications read |
