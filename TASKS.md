# GymPulse Implementation Tracker (`TASKS.md`)

## Phase 1: Foundations, Database, Auth & Design System
- [x] Workspace monorepo setup (`shared`, `server`, `client`, ESLint, TypeScript)
- [x] PostgreSQL + Prisma schema (`Gym`, `User`, `GymUser`, `AuthSession`, `PasswordResetToken`, `GymCounter`, `Member`, `MembershipPlan`, `Membership`, `Payment`, `WhatsAppIntegration`, `WhatsAppMessageLog`, `NotificationPreference`, `AuditLog`, `BackgroundJob`, `JobExecutionLog`)
- [x] Initial PostgreSQL migration & idempotent seed script
- [x] Authentication & tenant-isolation middleware (Argon2/bcrypt, HTTP-only JWT + refresh sessions, CSRF double-submit, rate limiting, forgot/reset password)
- [x] GymPulse UI design system (Tailwind v3 + shadcn/ui tokens, AppSidebar, TopHeader, MobileBottomNav, shared UI primitives)
- [x] Auth & Onboarding pages (Login, Register + Gym Onboarding, Forgot Password, Reset Password)
- [x] Phase 1 verification (typecheck, lint, live server + frontend build)

## Phase 2: Member Management, Plans, Memberships & Expiry Tracking
- [x] Member CRUD, archive, atomic `MEM-XXXX` code, search/filter/sort/pagination, CSV export
- [x] Member Profile page (details, current membership, history, payments, balance, timeline)
- [x] Membership Plans CRUD + Indian gym defaults (Monthly, Quarterly, Half-Yearly, Annual)
- [x] Timezone-aware Membership engine (assign, renew, extend, upgrade, cancel, overlap guards)
- [x] Dedicated Membership Expiry Management page (`/expiries` tabs: Expiring Soon, Expired, Active)
- [x] Phase 2 verification

## Phase 3: Payment Management, Dashboard Analytics & Reports
- [x] Immutable Payment & Refund ledger (`PAYMENT` / `REFUND`, idempotency keys, partial/full/pending)
- [x] Branded printable & downloadable PDF Payment Receipts
- [x] Live Database-backed Dashboard KPIs, date range filters, Recharts charts, actionable lists
- [x] Daily / Weekly / Monthly Reports module + CSV & PDF exports
- [x] Phase 3 verification

## Phase 4: WhatsApp Integration & Background Scheduler
- [x] Encrypted WhatsApp Cloud API settings (`AES-256-GCM`) & modular provider interface
- [x] Opt-out controls, manual reminder button, delivery logs viewer
- [x] Dual-adapter Scheduler (`PostgresJobAdapter` + `BullMQJobAdapter`)
- [x] Scheduled jobs: status reconciliation, automated expiry reminders (deduplicated), retry backoff, daily owner summary report
- [x] Phase 4 verification

## Phase 5: Settings, Audit Logs & Data Export
- [x] Gym Profile, Logo upload, Address, Timezone, Currency (`INR`), Expiry Threshold settings
- [x] User Profile, Change Password, Notification Preferences
- [x] Audit Logs page with filters
- [x] Full Gym Data Export (JSON / CSV bundle)
- [x] Phase 5 verification

## Phase 6: Testing, Responsive QA, Security & Deployment
- [x] Backend Vitest + Supertest integration tests (auth, tenant isolation, expiry calc, renewal, payments, duplicate reminders, WhatsApp errors)
- [x] Frontend Vitest unit tests
- [x] Playwright E2E + responsive viewport verification (`375px`, `768px`, `1024px`, `1440px`)
- [x] Dockerfiles, `docker-compose.yml`, `DEPLOYMENT.md`, `README.md`, backup & recovery docs
- [x] Final security review & full verification pass

## Phase 7: Dark Mode Default, Invite-Only Access & Super Admin Control Plane
- [x] Dark-first semantic color token system + persistent Dark/Light theme switcher across UI and charts
- [x] Disable public self-registration (`/register` -> `/login`, `403 PUBLIC_REGISTRATION_DISABLED`) and enable login via authorized email or Indian mobile number
- [x] Super Admin console (`/super-admin`, `/super-admin/gyms`, `/super-admin/gyms/:id`, `/super-admin/users`) for gym onboarding, authorized email/phone provisioning, user password resets, and tenant/account suspension with instant session revocation
- [x] Per-gym feature flags (`members`, `expiries`, `plans`, `payments`, `reports`, `whatsapp`, `auditLogs`, `dataExport`) enforced across UI nav, contextual buttons, React Router (`RequireFeature`), Express API (`requireFeature` -> `403 FEATURE_DISABLED`), and background jobs
- [x] Strict cross-tenant log scoping (`listJobLogs` scoped exclusively by `gymId`) + automated integration & Playwright E2E coverage

## Phase 8: PWA Installability, Mobile App Polish & GymPulse Rebrand
- [x] Installable PWA manifest, service worker, Play Store app icons, and **"Install Now"** flow
- [x] Play Store / React Native mobile UI shell (frosted app bars, Material-style bottom nav pills, safe-area padding, bottom action sheets, mobile KPI bento grids)
- [x] Full product rebrand to **GymPulse** across UI, PWA, PDFs, exports, and documentation
