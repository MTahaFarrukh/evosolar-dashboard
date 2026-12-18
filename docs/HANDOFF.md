# EvoSolar Dashboard: Project Handoff

Written 16 Dec 2026 by the assistant that planned and (mostly) built Phase 1
with the user. Purpose: give a new engineering agent (Codex) the full context
so development and production work can continue without re-deriving anything.
`AGENTS.md` (repo root) holds the short hard rules; this file holds everything
else. Facts marked **[verified]** were checked against the real FusionSolar
portal or real API output. Facts marked **[unverified]** come from memory or
assumption and must be confirmed before relying on them.

---

## 1. Purpose and business context

- **Product:** one web app where a solar installer's clients can monitor all
  their solar plants, even when those plants live on different vendor clouds
  (FusionSolar/Huawei, SolisCloud, GoodWe SEMS+). Live data, alarm/error
  indication, and a leaderboard ranked by specific yield.
- **Owner/brand:** EvoSolar, a solar installer in Karachi, Pakistan, run by the
  user's brother. The user (a CS student specializing in AI) builds it.
  The product is meant to be sold or offered as an EvoSolar-branded service.
- **Why:** clients with plants on several brands today log into 2 to 3 different
  portals. EvoSolar wants a single branded dashboard, which also gives the
  installer a fleet view across all clients.
- **First client / design partner:** **United Fabrics (UF)**, a textile company.
  UF has plants on **three different vendor platforms**, with a different
  login on each (FusionSolar 184 kWp, plus one on SolisCloud and one on GoodWe).
  UF's team reportedly already gets a daily GoodWe report from their own
  Claude-based setup (how it connects is unknown: ask). Our product must be
  clearly better than a daily text report: all platforms in one screen, live,
  ranked, with alerts.
- **Reference competitor:** Reon Energy's SPARK (hardware-agnostic energy asset
  monitoring; it started as monitoring and now does AI optimization with a
  network operations center). Do not compete on AI optimization. The MVP wins on:
  hardware-agnostic monitoring + ranking + alerts + a clean, animated,
  solar-themed UI that small installers and their clients can use easily.
- **Approach:** free-tier first, then pay only when real clients depend on it.
  Later: the brother will buy a domain, build an EvoSolar website on it, and
  host this app on a subdomain (for example `app.<domain>`).

## 2. Roles

- **ADMIN (installer):** sees every plant EvoSolar installed, all clients, all
  connections, all alarms, manages connections (vendor credentials), assigns
  plants to clients, creates clients and client users.
- **CLIENT:** sees only plants assigned to their client record. Cannot see
  connections or credentials. Redirected away from `/admin`.
- Example: UF is one Client. The three plants EvoSolar installed for UF are
  assigned to it and appear on UF's dashboard only.

## 3. Product rules

- **Ranking metric = specific yield = energy (kWh) / installed capacity (kWp).**
  Never rank on raw kWh (capacities differ). Periods: yesterday, last 7 days
  (average per day), month-to-date (average per day), lifetime. **Never rank on
  "today"** (depends on the time of day); show today as information only.
  Plants with missing/zero capacity are excluded from ranking and flagged.
- "Live" really means near-live: vendors refresh every ~5 to 15 minutes; we sync
  every 10 minutes. The UI shows "Updated X min ago" and a **Stale** badge after
  25 minutes without a new reading.
- Alarms are normalized to CRITICAL / WARNING / INFO.
- Business insight seen in real data: UF's plant had the lowest specific yield
  (~2.0 kWh/kWp/day in early December vs ~2.4 and ~2.9 for the others).
  Cause unknown (shading, soiling, orientation, clipping). This is exactly what
  the ranking should surface.

## 4. Current status (as of 16 Dec 2026)

### Done and verified

- Phase 1 app: auth + roles, admin and client dashboards, plant detail pages
  (power curve, 30-day energy / specific-yield charts, alarm history),
  leaderboard tabs, animated power gauge, count-up numbers, skeleton loaders,
  reduced-motion support, FusionSolar / SolisCloud / GoodWe shown in the
  platform picker (Solis and GoodWe marked "coming soon").
- Provider-adapter architecture: `ProviderAdapter` interface, `MockAdapter`
  (`MOCK_PROVIDERS=true`), **FusionSolar adapter (live and tested against the
  real API)**, stubs for Solis and GoodWe that throw `NotImplementedError`.
- Sync worker (node-cron, Asia/Karachi): sync every 10 minutes, daily stats,
  60-day raw-reading retention, per-connection in-process lock, staggered calls.
- Supabase Postgres in production-like use (ap-south-1, pooled `DATABASE_URL` and
  `DIRECT_URL` for migrations), migrations applied, RLS enabled on every table
  with no policies, seed applied.
- **Real FusionSolar connection works.** Real plants synced. Numbers
  **matched the FusionSolar portal** for two plants (today kWh, lifetime kWh,
  month-to-date, status, alarms). **[verified]**
- Batch A (reliability): DB-connection-drop retry (`src/lib/db-retry.ts`,
  `db-errors.ts`), sync pipeline retry that calls the vendor only once,
  `DB_ERROR` sync status, worker resilience, freshness badge/Stale logic,
  assignment forms that show errors instead of swallowing them (this was the
  root cause candidate for buttons needing 2-3 clicks), `connection_limit=5`.
- Batch B (data): live power per plant from inverters, **Backfill history**
  button (30 days from the vendor's daily history), guard so a partial day never
  overwrites a larger stored day, alarm severity also reads field `lev`.
- Tests: **95 tests pass** (13 files), typecheck, lint and production build pass
  on the user's machine. Includes 8 tenant-isolation tests against real Postgres.

### Not done / unknown

- SolisCloud and GoodWe adapters (and their API access): see section 7.
- Alerts/notifications (email, Telegram, WhatsApp) and offline alerts.
- Client-facing user creation for real clients (deliberately NOT done for UF
  until written permission and API terms are confirmed).
- Password reset, admin 2FA, audit log.
- Deployment (web host, always-on worker host), domain, EvoSolar website, CI.
- AI features, performance ratio (weather-normalized), consumption/grid/revenue
  views, branded UI polish.
- It is unknown whether the user already pressed **Backfill history** and
  whether the "day reset" check (section 8) was done. Ask.

### Environments

- Dev machine: Windows, PowerShell, Node v22, repo at
  `D:\Apps\EvoSolar\dashboard app`. Remote: `github.com/MTahaFarrukh/evosolar-dashboard`
  (**private**), branch `main`.
- DB: Supabase free project (pooled URL port 6543 with `pgbouncer=true`,
  `connection_limit=5`; session pooler port 5432 for migrations). Local Postgres
  was also used for tests via `TEST_DATABASE_URL` in `.env.test`.
- The user runs the web app (`npm run build` + `npm run start`) and the worker
  (`npm run worker`) on the laptop. **A sleeping laptop stops the worker.**
  Production needs an always-on host (section 10).
- Seed logins (`admin@evosolar.local`, `client@evosolar.local`, "Demo Client")
  are development defaults. Remove or change them before real use.

## 5. Tech stack and repo map

Next.js 15.5.29 (App Router, server actions) + TypeScript strict + Tailwind
4.3.5 + Motion 15 + Recharts 3.11; Prisma 6.19.0 + PostgreSQL; Auth.js
5.0.0-beta.32 (credentials, JWT sessions, bcrypt); zod 4; node-cron 4; Vitest
5.1.2; tsx for scripts and worker. Do not upgrade Prisma to 7/8 (a release
candidate showed up in the CLI banner; the project uses
`package.json#prisma` config, which is deprecated but fine on 6.x).

```
worker/index.ts                  cron loop: sync (10 min), daily stats (00:05), retention (03:30)
scripts/probe-fusion.ts          read-only FusionSolar API discovery (prints field names only)
prisma/schema.prisma + migrations (init, enable_rls)
src/lib/providers/types.ts       ProviderAdapter, Normalized* types, error classes
src/lib/providers/index.ts       createProviderAdapter, clearProviderSession
src/lib/providers/locks.ts       per-connection in-process lock
src/lib/providers/mock/          MockAdapter
src/lib/providers/fusionsolar/   adapter (index.ts), session token cache, devices cache
src/lib/sync/                    sync.ts, daily-stats.ts, backfill.ts, retention.ts, utils.ts
src/lib/data/                    index.ts (tenant-scoped reads), admin.ts (admin mutations)
src/lib/                         authz, session, encryption, prisma, db-errors, db-retry,
                                 freshness, ranking, time, format, revalidate, form-state
src/app/admin|dashboard|login    pages and server actions
src/components/                  dashboard, plant-detail, admin forms, ui (badges, freshness)
```

Scripts: `dev`, `build`, `start`, `db:migrate`, `db:migrate:dev`, `db:seed`,
`worker`, `sync:once`, `test`, `test:db:setup`, `lint`, `typecheck`.
**Check:** `package.json` references `worker/sync-once.ts`, but at the time of
the last repo snapshot that file was not tracked in git. Verify with
`git ls-files worker` and `git check-ignore -v worker/sync-once.ts`; commit it
(or recreate it) if missing.

Source files are committed with CRLF line endings. Keep them (consider adding a
`.gitattributes` and normalizing once, with the user's OK).

## 6. Data model (Prisma)

- `Client` (name). `User` (email, bcrypt hash, role ADMIN|CLIENT, clientId).
- `Connection`: platform (FUSIONSOLAR|SOLIS|GOODWE), label, baseUrl,
  `credentialsEnc` (AES-256-GCM, `v1.` prefix), status
  (OK|AUTH_ERROR|RATE_LIMITED|ERROR), lastSyncAt, lastError (sanitized).
- `Plant`: connectionId, externalCode (unique per connection), name,
  capacityKwp, lat/lng, timezone (default `Asia/Karachi`), clientId (nullable,
  unassigned plants are admin-only).
- `Reading`: ts (our sync time, not vendor time), energyToday/Month/TotalKwh,
  powerKw (nullable), health (ONLINE|OFFLINE|FAULT|UNKNOWN), raw JSON (vendor
  metrics, plus `live` = inverter power sum and meter power in kW).
- `DailyStat`: plantId + local date, energyKwh, specificYield. Unique per day.
- `Alarm`: externalId unique per plant, severity, message, device, raisedAt,
  resolvedAt, raw.
- Sync statuses returned (not stored): OK, AUTH_ERROR, RATE_LIMITED, ERROR,
  DB_ERROR, SKIPPED. Retention: raw readings 60 days; DailyStat forever.

## 7. Vendor APIs and access status

General rule: **use official APIs with API credentials, not scraped logins.**
Reasons: scraped/unofficial logins break on UI/API changes, hit captcha/2FA,
conflict with the user's own sessions, risk account bans and terms violations,
and mean storing a full-power account password. API credentials can be
read-only and revocable. (The user does hold ordinary logins for all three
platforms; they are a last-resort fallback only, isolated in one adapter.)

### 7.1 FusionSolar (Huawei), LIVE, official Northbound API

- Base URL `https://intl.fusionsolar.huawei.com/thirdData`. All calls are POST
  with JSON. Login: `POST /login {userName, systemCode}`; the session token is
  the `XSRF-TOKEN` cookie (or `xsrf-token` response header); send it back as the
  `XSRF-TOKEN` request header. **One active session per Northbound user.**
- Access: a Northbound user `evosolar_api1` was created in the **EvoSolar
  company account** (installer login → Company Management → Northbound
  Management). It is authorized for all current and future plants of that
  company; deadline far in the future (2073). Its password (the "system code")
  lives only in the encrypted `Connection` record, entered through the admin
  UI. Use a **separate Northbound user for development vs production**
  (for example `evosolar_api2`) so they do not kick each other out.
- Plants shared INTO the EvoSolar account from another company (the portal
  shows a "Shared Plants" tree, e.g. "Moon 2 Weaving") are **not** returned by
  this API user. Their owner would have to authorize a Northbound user.
- The portal's "Company Authentication: Unauthenticated" tab did not block API
  access. Whether it matters later is unknown.
- Endpoints in use **[verified against real output unless noted]**:
  - `/stations {pageNo, pageSize}` (`pageSize` is REQUIRED, else failCode 30005):
    plantCode (`NE=…`), plantName, capacity (kWp), lat/lng. The response also
    contains contact person/email/phone/address: **do not store**.
  - `/getStationRealKpi {stationCodes:"NE=1,NE=2"}` (all plants in one call):
    `dataItemMap` with `day_power`, `month_power`, `total_power`,
    `real_health_state`. Plant-level KPI has **no live power**.
  - `/getDevList {stationCodes}`: devices with `id`, `devTypeId`, `stationCode`,
    `devName`, `esnCode` (serial; do not log), etc. Cached per connection for 24h.
  - `/getDevRealKpi {devIds:"1,2,…" (max 100), devTypeId}`:
    - devTypeId **1** (string inverter) and **38** (residential inverter):
      `active_power` in **kW**, also `day_cap`, `inverter_state`, `run_state`,
      `temperature`, phase voltages/currents, MPPT values.
    - devTypeId **47** (power meter): `active_power` in **Watts** (phase values
      sum to it; negative sign observed), `active_cap`, `reverse_active_cap`
      (cumulative kWh), voltages/currents, `power_factor`.
    - devTypeId **62** (dongle) and **63** (logger): `failCode 20013`; not queried.
    - Observed fleet: 8 devices = 4 inverters (type 1), 1 meter (47),
      2 dongles (62), 1 logger (63).
  - `/getKpiStationDay {stationCodes, collectTime(ms)}`: returns **all days of
    the month containing `collectTime`**, for every requested plant. `dataItemMap`
    has `inverter_power` (that day's kWh), `PVYield`, `perpower_ratio`
    (specific yield; equals kWh/kWp, checked: 1071.2/321.9 = 3.328),
    `installed_capacity`. The adapter uses a mid-month noon-UTC marker so the
    month is right in any time zone, and the backfill derives each record's local
    date in the plant's own timezone. The current day is included and incomplete.
  - `/getAlarmList {stationCodes, beginTime, endTime, language, types}`: returned
    an empty list for 7 days, so the record shape is **[unverified]**. The
    adapter reads severity from `alarmLevel`/`lev`/`severity`/`level` and
    expects Huawei's 1 critical, 2 major, 3 minor, 4 warning. The "resolved"
    logic is also unverified. **Confirm when a real alarm exists.**
- failCodes: 30005 pageSize missing **[seen]**, 20013 device type has no
  realtime data **[seen]**, 305 login expired and 407 frequency too high
  **[handled in code, from memory, unverified]**.
- Rate limits: per-endpoint limits are strict and **not confirmed from the
  Huawei Northbound API reference PDF**. Current budget per 10-minute sync:
  login (cached), `getStationRealKpi`, `getAlarmList`, up to 3 `getDevRealKpi`
  calls (types 1, 38, 47), `getDevList` once a day. If failCode 407 appears,
  slow down.
- Retry/backoff on 407 and a single re-login on 305 are implemented.

### 7.2 SolisCloud, NOT STARTED, access NOT yet granted

- Official API exists: KeyID + KeySecret, HMAC-signed requests **[unverified
  details]**; must be activated by Solis (Service → API Management → "Activate
  now", approval through Solis support); reported limit about 3 calls/second;
  data refreshes about every 5 minutes.
- **KeyID/KeySecret only cover plants in the account that activated them.** The
  user only has a normal user login, not an installer account, so the key will
  cover only that account's plants. UF's Solis plant sits in UF's own account,
  so **UF must give written permission** (a WhatsApp message is enough) and the
  key must be created from that account, or the plant must be shared into an
  EvoSolar installer/organization account.
- Next action: draft the activation request to Solis support; then build
  `src/lib/providers/solis/` against the real API reference.

### 7.3 GoodWe SEMS+, NOT STARTED, access status unclear

- EvoSolar has an **installer account** on GoodWe, so asking GoodWe support for
  **official OpenAPI access** should be easiest here. No official public
  developer documentation for SEMS+ was found; community libraries use the
  mobile app's undocumented API (can break any time, `pygoodwe` style).
- Plan: email GoodWe support from the installer account asking for official
  OpenAPI access and docs. Until it arrives, a username/password SEMS+ adapter
  may be used as a temporary fallback, isolated in `providers/goodwe/`, clearly
  labelled unofficial in the UI/admin and never allowed to break the rest of the
  dashboard (it should degrade to "GoodWe: data unavailable").
- Ask UF how their GoodWe daily report is connected (official token vs login).

### 7.4 Terms, cost and consent (must be settled before selling this)

- Check each vendor's API terms for **commercial use** (showing client data in a
  resold or branded product): Huawei Northbound, Solis API, GoodWe OpenAPI.
  "Free to call" is not the same as "allowed to resell". Nothing has been checked.
- Get the client's (UF's) **written permission** before connecting their
  accounts or creating their login.
- No API fees were found for the three vendors, but no one guarantees they stay
  free. Get it in writing where possible.

## 8. Pending confirmations (raise each at the moment it matters)

The user decided NOT to do these upfront and asked to be reminded when relevant.

| # | Confirmation | Status | When to raise it |
|---|---|---|---|
| 1 | FusionSolar `real_health_state` mapping (1 offline, 2 fault, 3 healthy) against the Huawei PDF | Observed consistent (night = 1, day = 3); a real "fault" never seen | When touching health logic or when a fault appears |
| 2 | Rate limits per endpoint (esp. `getDevRealKpi`, `getAlarmList`, `getKpiStationDay`) from the Huawei Northbound API reference | Unverified; 10-minute polling has run fine | Before shortening the interval or adding calls; if 407 appears |
| 3 | Day reset: "today" kWh resets near midnight Karachi; DailyStat for the previous day appears on the first sync after midnight | **Not yet checked** | First morning after deployment of Batch A/B (check 16 Dec morning) |
| 4 | Alarms during the day: `getAlarmList` shape, `lev` severity, "resolved" detection | Unverified (always 0 alarms so far) | When any real alarm appears; compare with the portal |
| 5 | `getKpiStationDay` day markers and `inverter_power` as the day's kWh | Matches `perpower_ratio` x capacity; first backfill vs portal not yet compared | After the first Backfill history: compare yesterday's kWh with the portal |
| 6 | Meter sign convention and units (W; negative sign) before showing grid import/export | Unverified | Before building grid/consumption cards |
| 7 | Commercial-use terms of each vendor API | Not checked | Before showing a client's data to anyone but the owner, and before selling |
| 8 | UF written permission | Not obtained | Before creating UF's login or connecting UF's Solis/GoodWe |
| 9 | Solis API activation and whether key scope covers the needed plants | Not requested | Start of Solis work |
| 10 | GoodWe official OpenAPI availability | Not requested | Start of GoodWe work |
| 11 | Capacity (kWp) availability in Solis and GoodWe responses (FusionSolar provides it) | Unknown | When building those adapters (else admin enters manually) |
| 12 | Timezone, day-reset and refresh interval of Solis and GoodWe | Unknown | When building those adapters |
| 13 | Buttons that needed 2-3 clicks (Assign, Delete, Sync) are fixed in a production build | Fix shipped, user reported "all okay", not explicitly re-tested | Keep an eye out; ask once |
| 14 | `worker/sync-once.ts` is tracked in git | Possibly missing | First session |
| 15 | Whether FusionSolar's "Company Authentication: Unauthenticated" ever affects API access | Unknown | If API behavior changes |

## 9. Security

### Implemented

- Vendor credentials: AES-256-GCM (`src/lib/encryption.ts`, `v1.` prefix, 32-byte
  `ENCRYPTION_KEY`), write-only in UI, never selected into read models, never
  logged; `sanitizeSyncError` redacts secret values; FusionSolar tokens live in
  memory only.
- Auth: credentials login, bcrypt, JWT sessions, login rate limiting, zod on all
  inputs, roles enforced in middleware AND re-checked in every admin server
  action; CLIENT scope is re-read from the DB, never trusted from the browser.
- Tenant isolation through one scoped data layer, with 8 integration tests.
- Supabase RLS enabled on all tables with no policies (blocks the public
  PostgREST API; Prisma uses the owner connection). Supabase is used only as
  Postgres (no Supabase Auth, no supabase-js).
- Secrets only in `.env` (gitignored); `.env.example` committed; secret scan of
  git history was clean; repo is private.
- A security audit script run found no credentials in HTML/API responses, and
  CLIENT sessions are redirected from every admin route. That audit was done by
  the same agent that built the code, so **an independent review is still needed
  before real clients use the system.**

### Planned / required before production

- Independent security review of auth, encryption and tenant isolation.
- Password reset flow, strong password policy, admin 2FA, session expiry,
  secure cookie flags, HSTS/CSP and other security headers, HTTPS only.
- Remove demo accounts/seed passwords; unique strong secrets per environment;
  rotation procedure for `ENCRYPTION_KEY` (the `v1.` prefix exists for versioning).
- Audit log for admin actions (who connected/deleted/assigned what).
- Separate Northbound users for dev and prod; least-privilege vendor access.
- Data minimization: do not store vendor contact data; privacy policy and client
  consent; data retention rules; per-client data export/deletion.
- Backups of the database (Supabase free has none) and a tested restore.
- Dependency updates and `npm audit`; CI that blocks on lint, types, tests, build.
- Error monitoring (for example Sentry free tier) with secret scrubbing; uptime
  and worker-heartbeat monitoring.

## 10. Deployment plan

See [the deployment runbook](DEPLOYMENT.md) for the one-VPS setup.

**Next release decision (18 Dec 2026):** First prepare the dashboard and its
single always-on worker for deployment. Review Supabase's current limits,
backup and restore options, and total monthly cost before deciding whether to
upgrade. No paid plan or purchase has been approved. Plan the public EvoSolar
marketing site separately from the client dashboard, with the dashboard on a
subdomain once the domain is ready.

**Pilot checkpoint:** United Fabrics can see its three assigned plants.
FusionSolar and GoodWe provide live readings, and the latest GoodWe PV reading
was checked against SEMS+. Solis is using imported daily CSV history; live
Solis API access is a later task.

- **Worker must run on an always-on host**, never serverless and never on a
  laptop: small VPS (about 4 to 6 USD/month), an always-free cloud VM, or a
  paid container service. **Exactly one worker instance** (the in-memory lock and
  the vendor session are per process).
- **Web app:** Vercel free tier or the same VPS (Node + reverse proxy).
  Set `AUTH_URL` to the public origin and `AUTH_TRUST_HOST=true` behind a proxy.
- **Single owner of vendor sessions:** "Test", "Sync now", and "Backfill
  history" enqueue jobs for the worker. Keep exactly one live worker against
  these connections. The worker serializes scheduled sync and manual jobs.
- **Database:** Supabase free is fine for development. Move to **Pro (about 25
  USD/month)** before real clients: free projects pause after about a week of
  inactivity, are limited to 500 MB, and have no automatic backups.
- **Domain/website:** the brother will buy a domain and build an EvoSolar
  website (marketing, contact, product page); the app lives on a subdomain
  (for example `app.<domain>`), with its own TLS certificate and DNS records.
  Branding (logo component is a placeholder) comes with that work.
- **Email/notifications:** transactional email provider (for password reset and
  alerts); Telegram and WhatsApp alerts later (WhatsApp needs a Business API or
  a vetted gateway; check cost/terms).
- **CI/CD:** GitHub Actions running typecheck, lint, tests (with a Postgres
  service for the DB tests) and build on every push; deploy from `main`.
- **Cost summary (all later):** Supabase Pro, a VPS, a domain, email provider,
  optional AI API usage. Today: only the ChatGPT Plus subscription.

## 11. Roadmap (suggested order)

1. First session: read these files, run `npm ci`, typecheck, lint, test, build
   (mock mode) and report. Verify `worker/sync-once.ts` (section 5). Decide with
   the user about `.gitattributes`/line endings.
2. Confirm items 3, 5 and 13 of section 8 with the user (day reset, first
   backfill vs portal, buttons).
3. **Move vendor calls out of the web process** (Job table consumed by the
   worker), so there is one session owner.
4. **Alerts:** offline/stale plant, critical alarms, then email/Telegram/WhatsApp
   delivery with per-client preferences and quiet hours.
5. **SolisCloud adapter**, then **GoodWe adapter**, each behind the existing
   interface, each with fixture-based tests (never real calls in tests). Draft
   the API-access requests to Solis and GoodWe first (section 7).
6. **Client onboarding:** create client users, forced password change, password
   reset, remove demo data. Only after UF's written permission and the API terms
   check (section 7.4).
7. **Deployment** (section 10): worker host, web host, Supabase Pro, CI,
   backups, monitoring, domain and subdomain.
8. **Richer data:** show meter data (grid import/export, load) and revenue for
   plants with a meter (UF's portal shows load, grid power and revenue in PKR),
   weather-normalized performance ratio (Open-Meteo irradiance is free).
9. **AI features** (section 12).
10. **UI polish:** the user also iterates on UI with another assistant; keep
    changes incremental and ask before large redesigns.

## 12. AI features (later, optional)

The core product needs no AI. Add AI in this order:

1. **Daily report** (per client, in English and simple Roman Urdu): our code
   computes every number (generation, ranking, alarms, changes vs yesterday);
   the model only writes the text. This beats UF's current GoodWe-only report.
2. **Underperformance detection** (mostly plain statistics): compare a plant with
   its own recent days, its peers, and weather (Open-Meteo). The model may
   suggest possible causes (soiling, shading, inverter fault) worded as
   possibilities, never as facts.
3. **"Ask your plants" chat:** only after tenant isolation is proven. The model
   gets only the calling client's pre-aggregated data through server-side tools,
   never database access, never credentials, never other clients' data.
Rules: AI features must be tenant-scoped, must not receive secrets, must not
invent numbers, and have a real cost (API usage). Estimate cost before shipping.

## 13. Known issues and tech debt

- `Reading.ts` is the sync time, not the vendor's measurement time.
- The per-connection lock is in-process only (see section 10).
- Meter data (grid/load) is stored in `raw.live` but not shown anywhere yet.
- Alarm "resolved" handling and `lev` mapping are unverified (section 8).
- `package.json#prisma` config is deprecated (move to `prisma.config.ts` when
  moving to Prisma 7, not before). Auth.js v5 is still beta. Next build prints
  non-fatal `jose` Edge Runtime warnings.
- `next dev` feels slow on first compile; judge speed with build + start.
- A redundant `router.refresh()` exists next to `revalidatePath` in
  `connection-actions.tsx`.
- Windows quirk: stale server processes can keep serving old builds; check the
  port owner before debugging UI behavior.
- Prisma query engine cannot download in some sandboxes; types can be generated
  with a fake engine path. Not relevant on the user's machine.

## 14. How the user works (working agreements)

- Builds mainly by prompting an AI coding agent, wants complete copy-paste
  commands and prompts, reviews results with screenshots/pasted output.
- Prefers **Roman Urdu** explanations (not Hindi script), **one step at a time**,
  confirmation after each step, honest statements about what is unverified.
- Wants to be reminded of pending confirmations at the right moment (section 8).
- Will keep returning to another assistant for UI improvements and advice; keep
  the code easy for that workflow (small components, clear props).
- Free-first and cost-aware: always state when something costs money.
- Never paste secrets in chat. The user redacts passwords/URLs from outputs.
  Remind them if something sensitive slips into a message.
- The agent must not push to GitHub, must not run real vendor calls, and must not
  touch `.env` unless the user explicitly says otherwise (`AGENTS.md`).

## 15. Reference: real plants and quick facts

- Three FusionSolar plants under the EvoSolar company account (all installed by
  EvoSolar for different clients): "Gaba House 10kW" (9.92 kWp), "PK Meat
  321.9kW" (321.9 kWp), "United Fabrics 184kW" (184.32 kWp).
- Timezone `Asia/Karachi` (UTC+5, no DST). Local day boundaries drive DailyStat.
- Typical December values seen: 2 to 3.3 kWh/kWp/day.
- Sync cadence 10 minutes; portal data refresh about 5 minutes; Stale after 25.
- Specific yield sanity check: `perpower_ratio` from FusionSolar equals
  daily kWh divided by installed kWp.
