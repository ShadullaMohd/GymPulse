# GymPulse — Run Your Gym. Not Your Register.

Production-grade multi-tenant Gym Management SaaS built for Indian gyms with the **PERN + TypeScript** stack (`PostgreSQL`, `Prisma`, `Express`, `React`, `Vite`, `Tailwind CSS`, `TanStack Query`, `React Hook Form`, `Zod`, `Recharts`).

## Core Capabilities
- **Super Admin Control Plane & Invite-Only Access:** Public self-registration is disabled. A platform Super Admin (`/super-admin`) creates gym workspaces, collects owner details, authorizes access strictly by email or Indian mobile number, manages account suspension/password resets, and dynamically enables or disables per-gym features (`members`, `expiries`, `plans`, `payments`, `reports`, `whatsapp`, `auditLogs`, `dataExport`).
- **Dark-First Dual Theme UI:** Launches in a dark slate-navy theme by default with instant Light/Dark theme switching across every screen, dialog, chart, and navigation surface.
- **Mobile-First & Installable PWA:** Play Store-style standalone PWA (`manifest.webmanifest`, service worker, app icons, **"Install Now"** flow) with frosted app bars, Material-style bottom navigation, bottom action sheets, and responsive mobile layouts across `320px`–`1440px+`.
- **Multi-Tenant Security:** HTTP-only access + revocable refresh sessions, Argon2id password hashing, double-submit CSRF protection, rate limiting, per-gym feature-flag guards, and strict gym-scoped tenant isolation.
- **Member Directory & Profiles:** Atomic `MEM-XXXX` IDs, search by name/phone/ID, profile photo upload, WhatsApp opt-in/opt-out tracking, soft archive preserving financial history, CSV export.
- **Plans & Timezone-Safe Memberships:** Custom + Indian preset plans (Monthly, Quarterly, Half-Yearly, Annual), server-authoritative calendar calculations (`Asia/Kolkata` default), overlap prevention, Renew, Extend, Upgrade, Cancel, and dedicated Expiry Management (`/expiries`).
- **Immutable Payment Ledger & Receipts:** Partial, full, pending, and refund entries with idempotency keys, printable receipts, and downloadable PDF receipts (`pdfkit`).
- **Live Dashboard & Daily Reports:** Real PostgreSQL KPIs, date presets (`Today`, `Last 7 Days`, `This Month`, `Last Month`, `Custom`), Recharts analytics, Daily/Weekly/Monthly reports with CSV & PDF export.
- **WhatsApp Automation & Background Scheduler:** AES-256-GCM encrypted Meta Cloud API credentials, deduplicated automated expiry reminders, transient failure retries with backoff, daily owner summary reports, and dual-mode scheduler (PostgreSQL persistent queue locally, BullMQ + Redis in production).

## Local Quickstart

1. **Configure Environment:**
   Copy `.env.example` to `.env` and set your PostgreSQL `DATABASE_URL`.
2. **Install Dependencies:**
   ```bash
   npm install
   ```
3. **Migrate & Seed Database:**
   ```bash
   npm run build -w shared
   npm run db:generate
   npm run db:migrate
   npm run db:seed
   ```
   Seeded credentials (login supports authorized **email or phone number**):
   - **Super Admin Console (`/super-admin`):** `admin@fitledger.in` or `9000000000` / `SuperAdmin@2026`
   - No fake demo gyms, members, or financial records are seeded by default so your Supabase/PostgreSQL database contains only **original production data** provisioned by Super Admin and gym owners (pass `SEED_DEMO_DATA=true` only if sample demo data is explicitly desired).
4. **Run Dev Servers:**
   ```bash
   npm run dev
   ```
   - Frontend: `http://localhost:5173`
   - Backend API: `http://127.0.0.1:5000/api/v1/health`

## Verification & Quality Scripts
- `npm run typecheck` — Type-check `shared`, `server`, and `client`
- `npm run lint` — ESLint across all packages
- `npm run build` — Compile `shared`, `server`, and production Vite bundle
- `npm test` — Vitest unit & Supertest PostgreSQL integration suites
- `npm run test:e2e` — Playwright end-to-end & responsive viewport suite (`375px`, `768px`, `1024px`, `1440px`)

See [DEPLOYMENT.md](./DEPLOYMENT.md) for Docker Compose production deployment, TLS, and backup/recovery instructions.
