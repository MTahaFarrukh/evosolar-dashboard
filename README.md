# EvoSolar Dashboard

Multi-tenant solar monitoring for EvoSolar installations. Phase 1 supports the
FusionSolar (Huawei) Northbound API, with SolisCloud and GoodWe adapters stubbed
for later phases.

## Stack

- Next.js (App Router) + TypeScript (strict) + Tailwind CSS
- Motion for animation, Recharts for charts
- PostgreSQL via Supabase + Prisma
- Auth.js credentials login (JWT sessions, bcrypt hashes)
- zod validation, node-cron worker

## Database: Supabase (default)

1. Create a free project at [supabase.com](https://supabase.com).
2. Open **Connect** in the dashboard and copy both connection strings:
   - `DATABASE_URL`: the **pooled** connection (port `6543`), with
     `?pgbouncer=true&connection_limit=1`.
   - `DIRECT_URL`: the direct connection (port `5432`) used for migrations.
     If it fails because it is IPv6-only, use the **session pooler** URL
     (port `5432`) for `DIRECT_URL` instead.
3. Copy `.env.example` to `.env` and fill in both URLs.

Supabase is used only as a Postgres database: no Supabase Auth, no
`supabase-js`. A migration enables Row Level Security on every table with no
policies, so the Supabase public data API cannot read app tables. Prisma
connects as the database owner and is unaffected.

### Optional local Postgres

If you have Docker:

```bash
docker compose up -d
```

Then use the local URLs documented in `.env.example`.

## Setup

```bash
npm install
# fill in .env first
npm run db:migrate      # apply migrations (uses DIRECT_URL)
npm run db:seed         # seed admin + demo client from SEED_* env vars
npm run dev
```

Open http://localhost:3000 and log in with `SEED_ADMIN_EMAIL` /
`SEED_ADMIN_PASSWORD`.

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Next.js dev server |
| `npm run build` | Production build |
| `npm run db:migrate` | Apply migrations with `prisma migrate deploy` |
| `npm run db:migrate:dev` | Create/apply migrations in development |
| `npm run db:seed` | Seed admin, demo client and client user |
| `npm run worker` | Sync worker + cron loop |
| `npm run sync:once` | Run one sync immediately |
| `npm run test` | Vitest test suite |
| `npm run test:db:setup` | Apply migrations to the test database |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript |

## Tests

`npm test` runs the unit tests and, when configured, the tenant-isolation
integration test against a real Postgres database. Use a separate database
from development or production:

1. Create an empty database (for example `evosolar_test`).
2. Create a gitignored `.env.test` file with
   `TEST_DATABASE_URL="postgresql://..."`.
3. Run `npm run test:db:setup` once to apply migrations.
4. Run `npm test`.

Without `TEST_DATABASE_URL`, the database integration test is skipped and the
unit tests still run. The isolation test creates two clients, their users and
plants, and verifies that client-scoped reads never return another tenant's
data.

## Worker

Run `npm run worker` as a separate long-lived process (not inside a Vercel
serverless function). In the `Asia/Karachi` timezone it:

- syncs every connection and its plants every 10 minutes, pausing between
  vendor API calls to stay within FusionSolar rate limits;
- computes the previous day's `DailyStat` at 00:05;
- purges raw `Reading` rows older than 60 days at 03:30, keeping daily stats
  forever.

Only the latest reading timestamp per plant is inserted, so repeated syncs are
safe. Run `npm run sync:once` to trigger an immediate sync while developing.

## Environment

See `.env.example` for all variables: `DATABASE_URL`, `DIRECT_URL`,
`AUTH_SECRET`, `AUTH_URL`, `ENCRYPTION_KEY`, `MOCK_PROVIDERS`, and the
`SEED_*` user credentials. Never commit `.env`.

With `MOCK_PROVIDERS=true`, provider calls are replaced by realistic generated
data, so the UI and worker work without touching rate-limited vendor APIs.
