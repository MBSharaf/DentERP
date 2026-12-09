# Denttag — Launch Readiness Review (6 Dec 2026)

## What was checked

| Check | Result |
|---|---|
| Domain unit tests | 41 / 41 passed |
| Integration tests (WebApplicationFactory + LocalDB) | 51 / 51 passed |
| Web production build (`npm run build`) | Passed |
| Web lint (oxlint) | 0 errors, 8 warnings (React effect hygiene) |
| `npm audit --omit=dev` | 0 vulnerabilities |
| NuGet vulnerable packages | None |
| Secrets in git | None found (only the dev-only JWT key and dev seed passwords) |
| Live UI smoke test | Login, packages modal, flash-sale countdown, prices verified in browser |

Security basics already in place: tenant query filters (tested), per-IP auth rate limiting,
production fail-fast on weak JWT key, storage path-traversal guard, magic-byte upload checks,
sandboxed HTML design preview (`sandbox="allow-scripts"`, no same-origin), lab approval gate,
doctor-portal allow-list.

## Launch blockers (must fix before selling)

1. ✅ **Fixed — HTTPS.** Caddy now fronts the stack and issues/renews Let's Encrypt certificates (`deploy/Caddyfile`). Was: **No HTTPS in the production stack.** `deploy/nginx.conf` listens on port 80 only and nothing
   terminates TLS. Passwords and JWTs would travel in clear text. Add TLS (Caddy/certbot in the
   compose file, or Cloudflare in front with `X-Forwarded-Proto` passed through).
2. **The production stack has never been run end to end.** Docker is not installed on the dev
   machine, so `docker compose -f deploy/docker-compose.prod.yml up` was not tested. Needs one real
   deploy to a staging server: migrations, CEO bootstrap, register → approve → pay → use.
3. ✅ **Fixed — `curl` installed in `Dockerfile.api`; `localhost` allowed in `AllowedHosts`.** Was: **API container healthcheck always fails.** `Dockerfile.api` runs `curl`, which the
   `aspnet:10.0` image does not ship. The container will report `unhealthy`.
4. **Hosting, domain and backups not decided.** Server/VPS, domain, and an off-site copy of the
   nightly backup (scripts exist in `deploy/`) must be set up and one restore drill done.

## Should fix in the first weeks

5. ✅ **Fixed — `sql-init` creates `denttag_app` (db_owner of DenttagProdDb only); the API no longer uses `sa`.** Was: **SQL runs as `sa`.** Create a least-privileged `denttag_app` login (the env template already
   expects it).
6. ✅ **Fixed — keys persist to `DataProtection:KeysPath` (`/data/dataprotection`), covered by `DataProtectionKeysTests`.** Was: **Data-protection keys are not persisted.** `AddDataProtection()` is called without
   `PersistKeysToFileSystem("/data/dataprotection")`, although the volume is mounted.
7. **No error monitoring.** No Sentry / Application Insights / Seq; production errors are only in
   container logs.
8. **CI runs domain tests only.** Integration tests (tenant isolation, billing) need a SQL Server
   service container in `ci.yml`.
9. **No email/SMS.** Password resets go through the lab owner / platform team manually. Acceptable
   for the first labs, but someone must watch the reset-request and lab-approval queues daily.
10. **Paymob must be configured before labs can pay.** Payment is online only (no manual receipts).
    Until the five `Paymob__*` settings are set, checkout returns `payments_not_configured`, and
    the transaction callback URL must be set in the Paymob dashboard (see the deployment runbook).
11. **Set up SMTP for email verification and self-service password resets.** With the `Email__*`
    settings filled in, new labs must confirm their email from an emailed link and *Forgot password*
    emails a 6-digit code. Without them nothing is emailed and resets fall back to the lab owner /
    platform team issuing the code by hand.

## Not built yet (roadmap gaps)

- **Desktop (WPF) and Mobile (MAUI) clients** are scaffolds only. The web app is responsive and is
  the product for launch.
- Landing page has no flash-sale countdown (only the in-app packages modal has it).

## Business / legal (outside the code)

- Commercial registration and tax card for selling the subscription.
- Privacy policy aligned with Egypt's Personal Data Protection Law (151/2020): labs store
  patient names and dental files.
- A support phone/WhatsApp number shown in the app, and someone answering it.
