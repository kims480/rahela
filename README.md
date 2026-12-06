# Wasl Freight

Managed B2B freight marketplace for Oman, built from the strategy report: shippers request trucks, dispatchers quote and assign verified carriers, drivers record milestones and proof of delivery, and the platform issues invoices and schedules carrier payouts.

| Part | Folder | Stack | Who uses it |
|---|---|---|---|
| Mobile app | `mobile/` | Flutter (Android, iOS, web) | Shippers and drivers (one app, role chosen at sign-in) |
| Operations console | `console/` | Next.js 15 | Dispatchers and admins |
| API | `api/` | NestJS 10, Prisma, PostgreSQL | All apps |

## Run it locally

Fastest (needs Docker):

```bash
docker compose up -d --build
docker compose exec api npx ts-node prisma/seed.ts   # demo data
```

Without Docker (Node 22, PostgreSQL 16):

```bash
cd api && cp .env.example .env      # set DATABASE_URL
npm install && npx prisma migrate deploy && npm run db:seed
npm run dev                          # http://localhost:3000/api/v1

cd ../console && npm install && npm run dev        # http://localhost:3001

cd ../mobile && flutter pub get
flutter run --dart-define=API_URL=http://10.0.2.2:3000/api/v1   # Android emulator
```

## Demo accounts

Sign-in is by mobile number and one-time code. With `OTP_DEV_MODE=true` the code is always **123456**.

| Role | Number | Where |
|---|---|---|
| Dispatcher | +968 9000 0001 | Console |
| Shipper (Al Noor Building Materials) | +968 9000 0010 | Mobile app |
| Driver (Saif, Al Hajar Transport) | +968 9000 0020 | Mobile app |
| Driver (Yousuf, Batinah Haulage) | +968 9000 0022 | Mobile app |

All companies and people in the seed data are fictional.

## Booking workflow

`REQUESTED → QUOTED → BOOKED → ASSIGNED → AT_PICKUP → LOADED → IN_TRANSIT → AT_DROPOFF → DELIVERED`

1. Shipper submits a request (cargo, route, truck, weight, photos).
2. Dispatcher picks an approved carrier, enters the agreed carrier cost and a take rate. Price = cost ÷ (1 − rate), plus 5% VAT. Jobs under OMR 20 contribution are flagged.
3. Shipper approves the fixed-price quote. The job is offered to that carrier's drivers.
4. A driver accepts with a matching truck, or the dispatcher assigns one.
5. Driver records arrival, loading (photo required), departure and arrival at drop-off.
6. Receiver signs on the driver's phone. The API creates the invoice (7-day terms) and schedules the carrier payout (7 days after POD).

Rules enforced by the API: steps cannot be skipped, only approved carriers can be quoted, vehicle type must match, drivers never see the customer price, every status change is written to an audit log.

## Tests

```bash
cd api && npm run test:e2e     # pricing + full workflow against the database
cd mobile && flutter test
```

## Before going live

- Replace the dev OTP with a licensed SMS or WhatsApp provider (`api/src/auth/auth.controller.ts`).
- Move uploads from local disk to encrypted object storage with signed URLs (`api/src/files`).
- Add online payment (for example Thawani) and live GPS tracking (release 2 in the scope).
- Obtain the MTCIT smart-application licence and confirm the contracting structure before taking paid jobs, as the strategy report requires.
