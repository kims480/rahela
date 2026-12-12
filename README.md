# Wasl Freight

Managed B2B freight marketplace for Oman, built from the strategy report. Shippers request trucks, dispatchers quote and assign verified carriers, drivers record milestones and proof of delivery, and the platform invoices shippers and pays carriers.

| Part | Folder | Stack | Users |
|---|---|---|---|
| Mobile app | `mobile/` | Flutter (Android, iOS) | Shippers and drivers (role chosen at sign-in) |
| Web platform | `web/` | Next.js 15 | Public website, shipper portal, carrier portal, operations console |
| API | `api/` | NestJS 10, Prisma, PostgreSQL | All apps |

## What each user can do

**Public website** (`/`): how it works, shipper and carrier benefits, coverage, contact form (goes to the ops team as a notification), English and Arabic.

**Shippers** (web `/app` and mobile): sign up, request a truck with photos, approve or decline the fixed-price quote, follow milestones on a live map, see signed proof of delivery and photos, rate the delivery, pay invoices by card or bank transfer, cancel before loading, notifications.

**Carriers** (web `/carrier`): sign up, upload CR, Naql card, insurance, vehicle and driver documents for verification, manage trucks and drivers, assign drivers to booked jobs, see payouts.

**Drivers** (mobile): accept job offers, step through arrival, loading (photo required), departure, arrival and receiver signature. The app shares the truck's position every minute while the driver is online with an active job.

**Operations** (web `/ops`): dispatch board with KPIs and quote builder (price = carrier cost ÷ (1 − take rate) + 5% VAT, flags under OMR 20 contribution), manual RFQ for phone or WhatsApp orders, live map, carrier and document verification, shippers, invoices and payouts with mark-paid, six-month reports and top lanes, staff and audit log.

## Run it locally

With Docker:

```bash
docker compose up -d --build
docker compose exec api npm run seed:demo   # sample data, local only (wipes the database)
# API http://localhost:3000/api/v1 · Web http://localhost:3001
```

Without Docker (Node 22, PostgreSQL 16, Flutter stable):

```bash
cd api && cp .env.example .env      # set DATABASE_URL
npm install && npx prisma migrate deploy && npm run seed:demo   # sample data, local only
npm run dev

cd ../web && npm install && npm run dev            # http://localhost:3001

cd ../mobile && flutter pub get
flutter run --dart-define=API_URL=http://10.0.2.2:3000/api/v1   # Android emulator
```

## Live data and the demo accounts

Production runs on live data only. The deploy runs `prisma db seed` (`api/prisma/seed.ts`), which never deletes
anything: on an empty database it creates the first admin from `BOOTSTRAP_ADMIN_PHONE` (plus optional
`BOOTSTRAP_ADMIN_USERNAME` / `BOOTSTRAP_ADMIN_PASSWORD`) in `deploy/.env`. To remove the old sample rows from a live
database, run the Deploy workflow by hand with **demo_data = check** (dry run), then **remove** (takes a `pg_dump`
backup to `/opt/rahela` first and refuses to run if no real admin would remain).

The mobile app has no offline demo: it always talks to the API.

For local development and CI only, `npm run seed:demo` (`api/prisma/demo-seed.ts`) wipes the database and loads
sample data. Sign-in is by mobile number and one-time code; with `OTP_DEV_MODE=true` the code is always **123456**.

| Role | Number | Where |
|---|---|---|
| Dispatcher | +968 9000 0001 | Web `/ops` |
| Admin | +968 9000 0002 | Web `/ops` (can add staff) |
| Shipper (Al Noor Building Materials) | +968 9000 0010 | Web `/app` or mobile |
| Carrier admin (Al Hajar Transport) | +968 9000 0030 | Web `/carrier` |
| Driver (Saif, Al Hajar Transport) | +968 9000 0020 | Mobile |

All companies, people and figures in the demo seed are fictional.

## Booking workflow

`REQUESTED → QUOTED → BOOKED → ASSIGNED → AT_PICKUP → LOADED → IN_TRANSIT → AT_DROPOFF → DELIVERED` (or `CANCELLED` before loading)

The API enforces the order, quotes only approved carriers, checks the truck type, hides the customer price from carriers and drivers, notifies the right people at each step, and on delivery creates the invoice (7-day terms) and schedules the carrier payout (7 days after POD). Every change is written to the audit log.

## Tests

```bash
cd api && npm run test:e2e     # pricing, booking workflow, sign-up, carrier portal, notifications, location, payments, reports
cd mobile && flutter test
```

## Before going live

| Item | Where |
|---|---|
| Twilio account, approved WhatsApp templates and registered SMS sender name | See **Notifications** below |
| Push notifications (Firebase Cloud Messaging) | `api/src/notifications/notifications.service.ts` (`push()`) and register device tokens via `POST /notifications/devices` |
| Card payments with a licensed provider (for example Thawani) and its webhook | `api/src/payments/payments.ts` (`PaymentProvider`) |
| Encrypted object storage with signed URLs for photos and documents | `api/src/files` |
| Commercially licensed map tiles | `web/components/RouteMap.tsx`, `mobile/lib/widgets/route_map.dart` |
| MTCIT smart-application licence and written confirmation of the contracting structure | Required by the strategy report before taking paid jobs |

## Notifications (WhatsApp and SMS)

`api/src/notifications/messaging.service.ts` sends sign-in codes and the key shipment updates (quote ready, job offer, truck confirmed, at pickup, on the way, delivered, cancelled). It tries WhatsApp first and falls back to SMS. Every attempt is stored in the `MessageLog` table. Users can opt out of updates with `POST /auth/me/messaging {"enabled": false}`. Sign-in codes are always sent.

Set these in `/opt/rahela/deploy/.env` on the server, then redeploy:

| Variable | Value |
|---|---|
| `MESSAGING_PROVIDER` | Legacy: one provider for both channels (`twilio`; default `log` only writes to the log) |
| `WHATSAPP_PROVIDER` / `SMS_PROVIDER` | Per channel. WhatsApp: `twilio`, `meta`, `infobip`, `vonage`. SMS: `twilio`, `unifonic`, `infobip`, `vonage`, `http` (local gateway). Usually set in Ops > Settings > WhatsApp and SMS, where each provider's keys appear |
| `MESSAGING_CHANNELS` | `whatsapp,sms` (order of attempts) |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` | From the Twilio console |
| `TWILIO_SMS_FROM` or `TWILIO_MESSAGING_SERVICE_SID` | Registered sender name `Rahelah` (Oman needs pre-registration, about 18 days) |
| `TWILIO_WHATSAPP_FROM` | The WhatsApp sender, e.g. `+968...` (sandbox: `+14155238886`) |
| `TWILIO_WA_OTP_SID`, `TWILIO_WA_OTP_SID_AR` | Content SIDs of the approved *authentication* templates (variable `{{1}}` = code) |
| `TWILIO_WA_UPDATE_SID`, `TWILIO_WA_UPDATE_SID_AR` | Content SIDs of the approved *utility* templates, e.g. "Rahelah update for {{1}}: {{2}}" |
| `OTP_DEV_MODE` | `false` once messages are confirmed working, so real random codes are sent |

Without template SIDs, WhatsApp sends free text, which only works in the Twilio sandbox or within 24 hours of the user messaging you.

## Deployment: rahela.dandywaves.com

Every push to `main` runs **CI** (API tests, web build, Flutter analyze and tests). When CI passes, **Deploy** copies the code to the Hostinger VPS over SSH and runs `docker compose` there (`deploy/docker-compose.prod.yml`): PostgreSQL, API and web. HTTPS comes from the VPS's shared Caddy in `/opt/proxy`, which also serves the other sites on the VPS; the deploy installs `deploy/rahela.caddy` there and reloads it, and Caddy issues the certificate automatically.

| Path | Goes to |
|---|---|
| `https://rahela.dandywaves.com/` | Web: public site, shipper, carrier and ops portals |
| `https://rahela.dandywaves.com/api/v1` | API (also used by the mobile app: build with `--dart-define=API_URL=https://rahela.dandywaves.com/api/v1`) |

### One-time setup
1. **VPS:** in hPanel, create a KVM VPS with the *Ubuntu 24.04 with Docker* template and note its IP.
2. **DNS:** in hPanel > Domains > dandywaves.com > DNS, add an `A` record: name `rahela`, value = VPS IP.
3. **SSH key:** on your PC run `ssh-keygen -t ed25519 -f rahela_deploy -N ""`, then add `rahela_deploy.pub` in hPanel > VPS > Settings > SSH keys (or append it to `/root/.ssh/authorized_keys`).
4. **GitHub secrets** (repo > Settings > Secrets and variables > Actions):
   - `VPS_HOST` = VPS IP
   - `VPS_SSH_KEY` = contents of the private key file `rahela_deploy`
   - optional `VPS_USER` (default `root`), `VPS_HOST_FINGERPRINT` (pins the host key, as in Gamma Dental)
5. Run **Actions > Deploy > Run workflow**, or push to `main`.

The first deploy generates the database password and JWT secret on the server (`/opt/rahela/deploy/.env`, never in Git) and loads the demo data. To wipe and reload demo data later, run Deploy manually with *Wipe the database and reload the demo data* ticked.

### Local copy on Windows
```
git clone https://github.com/kims480/rahela "D:\Web Developing\xamp\htdocs\Rahela"
cd "D:\Web Developing\xamp\htdocs\Rahela"
git pull   # whenever you want the latest
```

## High availability and backups

Everything runs in containers on the VPS (`deploy/docker-compose.prod.yml`):

| Service | Copies | Role | Backup / failover |
|---|---|---|---|
| caddy (shared, `/opt/proxy`) | 1 | HTTPS, load balancer (least connections, retries, benches failing copies); config in `deploy/rahela.caddy` | restarted by Docker |
| api | 2 | NestJS API | the balancer skips an unhealthy copy; autoheal restarts it |
| web | 2 | Next.js portals | same |
| db | 1 | PostgreSQL 16 primary | `db-replica` hot standby (streaming replication) |
| db-replica | 1 | read-only standby | promote: `docker compose -p rahela -f docker-compose.prod.yml exec db-replica su postgres -c "pg_ctl promote"`, then point `DATABASE_URL` at `db-replica` |
| redis | 1 | cache, message queue (BullMQ), pub/sub between API copies | `redis-replica`; the API falls back to direct sending if Redis is down |
| redis-replica | 1 | replica of redis | `redis-cli -a $REDIS_PASSWORD replicaof no one` to promote |
| db-backup | 1 | SQL dumps at 01:00 Muscat: 7 daily, 4 weekly, 6 monthly | volume `dbbackups` |
| files-backup | 1 | uploads + SQL dumps archived at 01:30, kept 14 days | volume `filebackups`; set `BACKUP_S3_BUCKET`, `BACKUP_S3_ENDPOINT`, `BACKUP_S3_KEY`, `BACKUP_S3_SECRET` in `deploy/.env` for an off-site copy (S3, Cloudflare R2, Wasabi) |
| autoheal | 1 | restarts any container whose health check fails | |

Restore a dump: `gunzip -c <dump>.sql.gz | docker compose -p rahela -f docker-compose.prod.yml exec -T db psql -U wasl -d wasl`.

Limits: this is high availability **within one server**. Losing the whole VPS needs (1) the off-site bucket above and (2) a second VPS running `db-replica` (and copies of api/web) with a floating IP or DNS failover. The standby is promoted by hand on purpose, so a network blip cannot create two primaries.

## Government API, MCP and bug reports

- Ministry and partner access: Ops > Integrations & API issues read-only keys (scopes, IP allow-list, rate limit, call log). Docs at `/developers`, OpenAPI at `/api/v1/docs`.
- MCP server for AI agents: `POST /api/v1/mcp` with `X-API-Key`.
- Every driver GPS point during a job is kept in `LocationPing` (tracking log).
- Feedback and bug reports from the portals go to Ops > Feedback; with Ops > Settings > Bug reports to GitHub switched on, problems become issues labelled `bug` + `from-app` (personal data removed). `.github/workflows/fix-reported-bugs.yml` lets the Claude GitHub Action propose a fix as a pull request (needs the Claude GitHub App and the `ANTHROPIC_API_KEY` secret). It never merges; merging to main deploys.

## Android release signing
Every Rahela APK must be signed with the same key, otherwise phones refuse the update ("App not installed").
The release workflow reads four repository secrets: `ANDROID_KEYSTORE_BASE64` (the `.jks` file, base64), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_PASSWORD` and `ANDROID_KEY_ALIAS`. Keep the original keystore backed up offline: it is also the key Google Play upload will need.
