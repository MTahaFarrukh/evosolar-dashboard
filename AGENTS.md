# AGENTS.md: EvoSolar Dashboard

Read this file first, then `docs/HANDOFF.md` (the full project context: purpose,
status, vendor API facts, pending confirmations, security and deployment plans).

## What this is

A multi-tenant solar monitoring web app for **EvoSolar**, a solar installer
brand in Karachi, Pakistan. It pulls plants from several vendor clouds
(FusionSolar/Huawei is live; SolisCloud and GoodWe SEMS+ are next) into one
dashboard: live data, alarms, and a ranking by specific yield (kWh per kWp).
The installer (ADMIN) sees all plants. Each client (CLIENT) sees only their own.

## Stack

Next.js 15 (App Router) + TypeScript strict + Tailwind 4 + Motion + Recharts,
Prisma 6.19 + PostgreSQL (Supabase, pooled), Auth.js v5 beta (credentials, JWT),
zod 4, node-cron worker, Vitest. Windows + PowerShell, Node 22.
Do NOT upgrade Prisma to 7/8 or change major versions without asking.

## Commands (PowerShell)

```
npm ci
npm run typecheck
npm run lint
npm test                 # DB tests need TEST_DATABASE_URL in .env.test, else they skip
npm run build
npm run dev              # slow first-compile; use build + start to judge speed
npm run start
npm run worker           # the 10-minute sync loop (ONE instance only)
npm run db:migrate       # prisma migrate deploy (uses DIRECT_URL)
npm run db:seed
npx tsx scripts/probe-fusion.ts --yes   # read-only API discovery, see rules below
```

Note: `npm run x -- --yes` loses the `--yes` flag (npm swallows it). Use `npx tsx`.

## Hard rules (security and safety)

1. **Never read, print, edit or commit `.env`, `.env.*` (except `.env.example`),
   credentials, tokens, system codes or database URLs.** Never paste them into
   code, tests, logs, docs or chat.
2. **Never call a real vendor API (Huawei, Solis, GoodWe) from an agent session.**
   Run everything with `MOCK_PROVIDERS=true`. Real calls only when the user
   explicitly asks, and only after the worker is stopped (FusionSolar allows
   ONE session per Northbound user; a second login kicks the first out).
3. **Never run destructive database commands** (`migrate reset`,
   `db push --force-reset`, `DROP`, `TRUNCATE`, mass deletes) against the real
   (Supabase) database. Tests use a separate `TEST_DATABASE_URL` only.
4. **Never `git push`, force-push, or change remotes without the user's explicit
   OK.** The GitHub repo is private. Keep it private.
5. **Tenant isolation is the most important invariant.** A CLIENT must never
   read another client's plants, readings, alarms or ranking. All client reads
   go through the scoped data layer in `src/lib/data`. Add a test with every
   change that touches data access.
6. Vendor credentials stay encrypted (AES-256-GCM, `v1.` prefix), are
   write-only in the UI, are never selected into read models, and never logged.
7. A dropped database connection is not a vendor failure. Never set a
   Connection to `ERROR`/`AUTH_ERROR` because of one (see `src/lib/db-retry.ts`).
8. Do not store vendor personal data (contact names, emails, phone numbers,
   addresses) that the API returns. Store only what the app needs.
9. Do not guess vendor field names or units. If unsure, say so, or extend the
   probe script and ask the user to run it.

## Conventions

- Source files use **CRLF** line endings (that is how they are committed).
  Keep them; do not reformat whole files.
- Small conventional commits (`feat:`, `fix:`, `test:`, `docs:`).
- Every change must pass `npm run typecheck`, `npm run lint`, `npm test`,
  and `npm run build` (mock mode).
- New vendor-facing code lives only in `src/lib/providers/<platform>/`; the rest
  of the app sees normalized types from `src/lib/providers/types.ts`.
- Idempotent DB work may be wrapped in `withDbRetry`. Never wrap a plain
  `create` in a retry (it can duplicate).
- Keep UI changes incremental. The user also designs the UI with another
  assistant; do not redesign pages wholesale. Style: dark navy, solar amber
  accent, rounded cards, Motion animations that respect reduced motion.

## How to talk to the user

- The user prefers **Roman Urdu** (Urdu written in English letters; never Hindi
  or Devanagari script) for explanations. Code, comments, commit messages and
  docs stay in English.
- Guide **one step at a time** and wait for the result before the next step.
  Give complete copy-paste PowerShell commands.
- Be honest about what you could not verify. Say what you tested and what the
  user must test.
- Remind the user of the relevant pending confirmations from
  `docs/HANDOFF.md` section 8 at the moment they matter, because the user will
  not do them upfront.
- Never be vague about cost: say when something is paid, rate-limited or
  needs an account upgrade.
