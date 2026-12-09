# GymPulse Production Deployment & Operations Guide

## 1. Prerequisites
- Docker Engine & Docker Compose v2 (or Node.js 22+, PostgreSQL 16+, Redis 7+ for bare-metal)
- A reverse proxy / load balancer terminating TLS (`HTTPS`) in front of Nginx (e.g., Caddy, Nginx + Certbot, AWS ALB, or Cloudflare)

## 2. Generate Production Secrets
Never reuse development secrets. Generate cryptographically random keys:

```bash
# JWT secrets (32+ bytes hex)
openssl rand -hex 32
openssl rand -hex 32

# AES-256-GCM master encryption key for WhatsApp access tokens (64 hex chars = 32 bytes)
openssl rand -hex 32
```

Set these in a secure `.env` (never committed to Git):
- `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`
- `CLIENT_URL=https://app.yourgymdomain.in`
- `CORS_ORIGIN=https://app.yourgymdomain.in`
- `COOKIE_SECURE=true` (required over HTTPS)
- `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `ENCRYPTION_KEY`

## 3. Option A — Free Cloud Deployment (Render + Vercel + Supabase)

GymPulse includes [render.yaml](./render.yaml) and [vercel.json](./vercel.json) so you can run the backend on **Render Free**, the PWA frontend on **Vercel Free**, and PostgreSQL on **Supabase Free**.

### Step 1: Deploy Backend on Render (Free Web Service)
1. Go to Render Dashboard → **New +** → **Blueprint** (or **Web Service**) and connect `ShadullaMohd/GymPulse`.
2. If creating manually instead of Blueprint:
   - **Root Directory:** leave empty (`.`)
   - **Build Command:** `npm install --include=dev --workspace=@fitledger/shared --workspace=@fitledger/server --include-workspace-root && npm run build -w shared && npx prisma generate --schema server/prisma/schema.prisma && npm run build -w server`
   - **Start Command:** `npx prisma migrate deploy --schema server/prisma/schema.prisma && node server/dist/server.js`
   - **Health Check Path:** `/api/v1/health`
3. Set these **Environment Variables** in Render:
   - `NODE_ENV=production`, `PORT=5000`, `APP_NAME=GymPulse`, `COOKIE_SECURE=true`, `SCHEDULER_ENABLED=true`
   - `DATABASE_URL` = Supabase Session Pooler URI (port `5432`, `%40` URL-encoded in password, `?sslmode=require`)
   - `DIRECT_URL` = Supabase Direct Connect URI (port `5432`, `%40` URL-encoded in password, `?sslmode=require`)
   - `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `ENCRYPTION_KEY` (64-hex random secrets)
   - `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PHONE`, `SUPER_ADMIN_PASSWORD` (rotate from dev defaults!)
   - `CLIENT_URL` & `CORS_ORIGIN` = your Vercel URL (e.g., `https://gympulse.vercel.app`)

### Step 2: Deploy Frontend + PWA on Vercel (Free Hobby)
1. Update the destination hostname in [vercel.json](./vercel.json) if Render gave your backend a different URL than `https://gympulse-api.onrender.com`, then push to GitHub.
2. Vercel → **Add New Project** → import `ShadullaMohd/GymPulse`, keep **Root Directory** as `.` (repo root). Vercel automatically detects [vercel.json](./vercel.json), builds `shared` + `client`, serves `client/dist`, and proxies `/api/*` and `/uploads/*` same-origin to Render (keeping `httpOnly` + `SameSite=Lax` auth cookies working across iOS Safari & Android Chrome).

> [!NOTE]
> **Render Free Tier Behavior:** Free web services sleep after 15 minutes of inactivity (~30–50s cold wake-up) and have an ephemeral local disk (files saved under `server/uploads` reset on redeploy). To keep background expiry/WhatsApp jobs running reliably without sleep delays, configure a free monitor (e.g. UptimeRobot) to ping `https://<your-render-url>/api/v1/health` every 10–14 minutes.

---

## 4. Option B — Deploy with Docker Compose (VPS)

```bash
docker compose build
docker compose up -d
```

The `server` container automatically runs `npx prisma migrate deploy --schema server/prisma/schema.prisma` on boot before listening on port `5000`, and starts the **BullMQ + Redis** scheduler (`REDIS_URL=redis://redis:6379`).

Verify health:
```bash
curl -fsS https://app.yourgymdomain.in/api/v1/health
```

## 5. WhatsApp Business Cloud API Setup
1. Create a Meta Developer App with the **WhatsApp** product enabled.
2. Generate a **Permanent System User Access Token** with `whatsapp_business_messaging` permission.
3. Approve two message templates in Meta WhatsApp Manager:
   - `membership_expiry_reminder` (`en`): body parameters `{{1}}` (Member Name), `{{2}}` (Gym Name), `{{3}}` (DD/MM/YYYY Expiry Date).
   - `daily_gym_report` (`en`): body parameters `{{1}}` (Gym Name), `{{2}}` (Date), `{{3}}` (Active Members), `{{4}}` (New Registrations), `{{5}}` (Expiring Soon), `{{6}}` (Collected Today), `{{7}}` (Pending Dues).
4. Enter **Phone Number ID**, **WABA ID**, and **Access Token** in GymPulse → **WhatsApp** → **API & Reminder Settings**. Tokens are encrypted at rest with AES-256-GCM.

## 6. Backup & Disaster Recovery

### Automated Daily PostgreSQL Backup
Run daily via cron on the host:
```bash
docker compose exec -T postgres pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB" > "/backups/fitledger_$(date +%F).dump"
```
Also back up the `fitledger_uploads` volume (`/app/server/uploads`) for member photos and gym logos.

### Restore Procedure
```bash
docker compose stop server
cat /backups/fitledger_2026-12-09.dump | docker compose exec -T postgres pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists
docker compose start server
```
