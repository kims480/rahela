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
docker compose exec api npx ts-node prisma/seed.ts   # demo data
# API http://localhost:3000/api/v1 · Web http://localhost:3001
```

Without Docker (Node 22, PostgreSQL 16, Flutter stable):

```bash
cd api && cp .env.example .env      # set DATABASE_URL
npm install && npx prisma migrate deploy && npm run db:seed
npm run dev

cd ../web && npm install && npm run dev            # http://localhost:3001

cd ../mobile && flutter pub get
flutter run --dart-define=API_URL=http://10.0.2.2:3000/api/v1   # Android emulator
```

## Demo accounts

Sign-in is by mobile number and one-time code. With `OTP_DEV_MODE=true` the code is always **123456**.

| Role | Number | Where |
|---|---|---|
| Dispatcher | +968 9000 0001 | Web `/ops` |
| Admin | +968 9000 0002 | Web `/ops` (can add staff) |
| Shipper (Al Noor Building Materials) | +968 9000 0010 | Web `/app` or mobile |
| Carrier admin (Al Hajar Transport) | +968 9000 0030 | Web `/carrier` |
| Driver (Saif, Al Hajar Transport) | +968 9000 0020 | Mobile |

All companies, people and figures in the seed data are fictional.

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
| SMS or WhatsApp provider for login codes | `api/src/auth/auth.controller.ts` |
| Push notifications (Firebase Cloud Messaging) | `api/src/notifications/notifications.service.ts` (`push()`) and register device tokens via `POST /notifications/devices` |
| Card payments with a licensed provider (for example Thawani) and its webhook | `api/src/payments/payments.ts` (`PaymentProvider`) |
| Encrypted object storage with signed URLs for photos and documents | `api/src/files` |
| Commercially licensed map tiles | `web/components/RouteMap.tsx`, `mobile/lib/widgets/route_map.dart` |
| MTCIT smart-application licence and written confirmation of the contracting structure | Required by the strategy report before taking paid jobs |
