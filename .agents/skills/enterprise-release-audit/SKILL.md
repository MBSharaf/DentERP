---
name: enterprise-release-audit
description: Use when auditing, hardening, code-reviewing, security-testing, or load/concurrency-testing any full-stack web, API, or desktop application before production launch or scaling to thousands of multi-tenant users.
---

# Enterprise Release, Security, QA & High-Scale Audit

See global canonical copy at `C:\Users\MMO\.gemini\config\skills\enterprise-release-audit\SKILL.md`. This workspace copy is checked into Git for the team.

## Mandatory 5-Phase Protocol

1. **Server-Side Authority:** Verify every price, payment, subscription gate, RBAC policy, and tenant filter (`IDOR`) is strictly enforced on the Backend API.
2. **OWASP & Auth Hardening:** Verify PBKDF2/Argon2 hashing, JWT + rotating refresh tokens, expiring single-use OTP resets, rate limiting (`429`), HTTPS/HSTS, strict CORS, security headers, zero dynamic SQL, HTML-escaped XSS protection, magic-byte file upload caps, Legal Terms tracking, and zero dev/demo credentials in production bundles.
3. **Supply Chain & Code Hygiene:** Run `dotnet list package --vulnerable --include-transitive`, `npm audit --omit=dev`, Git history secret scan, unused dependency removal, dead code deletion, and linter/TypeScript clean builds.
4. **Database, Concurrency & High-Scale Stress Testing:**
   - Eliminate all in-memory pagination and full-table dashboard scans (use SQL `Count`/`Sum`/`GroupBy` + `AsSplitQuery()` + composite `(TenantId, ...)` indexes).
   - Use atomic SQL `UPDATE ... OUTPUT` sequence numbering and optimistic concurrency `409 Conflict` guards on double-billing races.
   - Run real multi-tenant concurrent write storms (200+ simultaneous writes) + 10-thread double-billing race tests and record exact p50/p95/p99 ms & req/sec.
   - Apply `React.lazy()` + bundler chunk splitting so heavy 3D/Chart/Admin bundles load strictly on demand.
   - Provide Docker/IIS deployment configs + automated checksum-verified backup & restore scripts.
5. **Evidence-Only Executive Report:** Report real measured metrics (Security %, API/Web/Desktop Speed %), all bugs caught & fixed, and the honest infrastructure roadmap for the final 5% at 5,000+ tenants / multi-million-row scale.
