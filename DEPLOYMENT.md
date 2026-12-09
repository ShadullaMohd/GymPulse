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

## 3. Deploy with Docker Compose

```bash
docker compose build
docker compose up -d
```

The `server` container automatically runs `npx prisma migrate deploy --schema server/prisma/schema.prisma` on boot before listening on port `5000`, and starts the **BullMQ + Redis** scheduler (`REDIS_URL=redis://redis:6379`).

Verify health:
```bash
curl -fsS https://app.yourgymdomain.in/api/v1/health
```

## 4. WhatsApp Business Cloud API Setup
1. Create a Meta Developer App with the **WhatsApp** product enabled.
2. Generate a **Permanent System User Access Token** with `whatsapp_business_messaging` permission.
3. Approve two message templates in Meta WhatsApp Manager:
   - `membership_expiry_reminder` (`en`): body parameters `{{1}}` (Member Name), `{{2}}` (Gym Name), `{{3}}` (DD/MM/YYYY Expiry Date).
   - `daily_gym_report` (`en`): body parameters `{{1}}` (Gym Name), `{{2}}` (Date), `{{3}}` (Active Members), `{{4}}` (New Registrations), `{{5}}` (Expiring Soon), `{{6}}` (Collected Today), `{{7}}` (Pending Dues).
4. Enter **Phone Number ID**, **WABA ID**, and **Access Token** in GymPulse → **WhatsApp** → **API & Reminder Settings**. Tokens are encrypted at rest with AES-256-GCM.

## 5. Backup & Disaster Recovery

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
