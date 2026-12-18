# Dashboard deployment

Use one Linux VPS for the Next.js dashboard, Caddy, and one systemd worker.
Keep Supabase as the database. Start with a private smoke test and expose the
client portal only after the checks below. The marketing site can be hosted
separately from the dashboard subdomain.

## Prepare the server

1. Create a dedicated Linux service account and group called `evosolar`. Install
   Node.js 22 (available as `/usr/bin/node`), npm, and Caddy. Put a reviewed copy
   of the private repository in `/opt/evosolar` and give the service account
   access. Keep SSH and firewall rules restricted.
2. From that checkout, install the locked dependencies with
   `npm ci --include=dev`. The worker requires `tsx` and Prisma tooling.
   Run `npm run db:generate`. Build as the service user with
   `MOCK_PROVIDERS=true npm run build`.
3. Create `/etc/evosolar/runtime.env` on the host using a secure editor. Set
   owner to `root` and mode to `0600`. Use `.env.example` for the variable
   names, with the real values set on the server. Set `AUTH_URL` to the final
   HTTPS origin. Retain the existing encryption key when using the current
   Supabase database so existing connection credentials still decrypt.
   Start with `MOCK_PROVIDERS=true`. The worker writes mock readings to the
   configured database, so use an isolated database for a mock worker.
4. Review pending migration status with the intended database selected before
   running Prisma's deploy migration command. Use the same configuration for
   web and worker. Never seed production. Confirm restore access and keep
   backups outside the VPS.

## Start the services

1. Install `deploy/systemd/evosolar-web.service` and
   `deploy/systemd/evosolar-worker.service` under `/etc/systemd/system/`.
   The supplied paths assume the server layout above.
2. Replace the example host in `deploy/Caddyfile.example` with the real
   dashboard subdomain and configure its DNS to point to the VPS. Validate
   the Caddy config before loading it. Leave port 3000 bound to loopback.
3. Run `sudo systemctl daemon-reload` and
   `sudo systemctl enable --now evosolar-web`. Verify the local health of the
   web process with `curl -f http://127.0.0.1:3000/login`.
4. Before live cutover, stop the laptop worker and wait for it to exit. Switch
   the server runtime configuration to live providers, restart the web
   service, then run `sudo systemctl enable --now evosolar-worker`.
   Check `sudo journalctl -u evosolar-worker -n 50 --no-pager` for startup sync
   and confirm the next scheduled sync. Never run two live workers against the
   same connections.

## Verify before sharing the portal

- Confirm HTTPS and exercise login with a client account. Check that it sees
  only its assigned plants. Review demo account removal, admin access and
  dependency findings before public access.
- Confirm FusionSolar and GoodWe freshness, the imported Solis history, and
  the previous day's stats after midnight Karachi. Check the next backfill
  against the vendor portal and recheck Assign, Delete (test data only), and
  Sync on the production build.
- Use an off-host backup and rehearse its restore into an isolated database.
  Supabase Pro adds daily backups, while a Free pilot needs its own exports.
- To roll back, stop the hosted worker before restarting the laptop worker.
  Revert the app release separately. Leave additive migrations in place unless
  a separately reviewed database rollback is necessary.
