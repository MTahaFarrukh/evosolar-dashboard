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
`SEED_ADMIN_PASSWORD`. The admin and client logins are seeded from the
`SEED_*` variables in `.env`.

## Connect a FusionSolar account

Phase 1 uses the FusionSolar Northbound API. Keep `MOCK_PROVIDERS="true"` for
local development. Set it to `false` only when you are ready to call Huawei.

1. Start the app (`npm run dev`) and the worker (`npm run worker`) as separate
   processes. The web app must be able to reach your configured FusionSolar
   endpoint; the worker performs the actual vendor calls.
2. Sign in as an admin, open **Connections**, and fill in **Add connection**:
   - **Platform**: FusionSolar (SolisCloud and GoodWe are shown as coming soon)
   - **Label**: a name your team recognizes, for example `Installer account`
   - **Region**: International or Europe
   - **Username** and **System code**: the FusionSolar Northbound credentials
   - **Base URL**: optional; leave blank for
     `https://intl.fusionsolar.huawei.com/thirdData`
3. Select **Save connection**. Credentials are encrypted with AES-256-GCM and
   are write-only: they are never shown again in the UI or returned in a page
   response.
4. Select **Test** to validate the login and count the plants visible to the
   account. Authentication failures and rate limits appear as a sanitized
   connection status and error.
5. Select **Sync now** to import plants, current readings, and alarms
   immediately. Otherwise the worker syncs every ten minutes. Repeated syncs
   only insert readings newer than the latest stored reading.
6. Open **Plants** and assign each imported plant to a client. Unassigned
   plants are visible only to admins. Each client sees only the plants assigned
   to their client account.

Use `npm run sync:once` to run the same sync pipeline once from the command
line, which is useful for checking a new connection or debugging the worker.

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

Run the worker as a long-lived process outside the web server, such as a small
VM or container. It is not designed to run inside a serverless function. In
production, set `AUTH_URL` to the deployed origin and keep `AUTH_TRUST_HOST`
enabled when running behind a reverse proxy.

## Environment

Copy `.env.example` to `.env`. See `.env.example` for comments and local
examples.

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Supabase pooled Postgres URL for the app and worker (`pgbouncer=true`, `connection_limit=1`) |
| `DIRECT_URL` | Yes | Direct or session-pooler Postgres URL used for Prisma migrations |
| `AUTH_SECRET` | Yes | Random secret for Auth.js JWT sessions; generate with `openssl rand -base64 32` |
| `AUTH_URL` | Yes | Public app origin, for example `https://dashboard.example.com` |
| `AUTH_TRUST_HOST` | Production | Set `true` behind a trusted reverse proxy or platform host |
| `ENCRYPTION_KEY` | Yes | 64 hex characters (32 bytes) for AES-256-GCM provider credentials; generate with `openssl rand -hex 32` |
| `MOCK_PROVIDERS` | Yes | `true` uses generated data and never calls a vendor; `false` enables real FusionSolar calls |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` | First seed | Initial admin login. Use a strong, unique password |
| `SEED_CLIENT_EMAIL` / `SEED_CLIENT_PASSWORD` | First seed | Demo client login. Change it or remove the demo client before production |
| `TEST_DATABASE_URL` | Tests only | Put it in a separate, gitignored `.env.test`; use a dedicated test database |

Never commit `.env`, `.env.test`, provider credentials, or generated secrets.
`.gitignore` excludes `.env` and `.env.*`, while keeping `.env.example`.

## Security model

- Provider credentials are encrypted with AES-256-GCM before storage. The data
  layer never selects `credentialsEnc`, so it cannot reach pages or API
  responses.
- Admin server actions re-check the admin role on the server. Client queries
  require a DB-backed client scope and cannot accept a tenant ID from the
  browser.
- The RLS migration enables row-level security on every public table with no
  policies. This blocks Supabase's public PostgREST API while leaving Prisma's
  owner connection unaffected.
- Login attempts are rate-limited, all write inputs are validated with zod, and
  sync errors are sanitized before they are stored or displayed.

## Phase 1 acceptance checklist

Run these locally with `MOCK_PROVIDERS="true"`:

- `npm run lint`, `npm run typecheck`, and `npm test` pass.
- The admin can create, test, sync, and delete a mock connection.
- `npm run sync:once` imports plants with capacity and stores readings.
- Admin and client dashboards load; plant detail pages render charts and alarms.
- A client sees only assigned plants and is redirected away from `/admin`.
- Rankings use specific yield and exclude plants whose capacity is missing.
- Browser console and server logs contain no credentials or session tokens.
- The RLS migration is applied and the worker purges readings older than 60
  days while keeping `DailyStat` rows.

For a real FusionSolar account, repeat the connection test and `sync:once`
with `MOCK_PROVIDERS="false"` and verify imported plants and readings before
assigning them to clients. Live vendor verification requires valid
credentials and was not part of the local mock run.
