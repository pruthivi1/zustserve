# Relaydesk — End-to-End Test, Security Audit & Improvement Plan

**Date:** 2026-12-22  
**Scope:** Static code review (backend, frontend, deployment), isolated live end-to-end API & security probes, and full automated test suite.  
**Runtime tested:** Node.js `v24.11.1` on Windows.

---

## 1. Test Summary

| Verification | Result | Notes |
| :--- | :--- | :--- |
| Existing automated test suite (`npm test` in `app/`) | **27 / 27 suites PASSED** | Exit code `0`; isolated temp SQLite DBs and mocked providers. |
| Isolated live E2E & security probes (fresh temp `DATA_DIR`, port `4199`) | **29 / 31 PASSED** | All functional flows, CSRF/origin, auth, cross-tenant isolation, payload limits, and session revocation passed. The 2 failed checks are missing defense-in-depth headers (`HSTS` and `X-Frame-Options`). |

### Live E2E Flows Verified
- Server startup, `/health` (`200`), `/ready` (`200` with `AUTO_BACKUP=false`).
- Workspace signup (owner), session cookie (`HttpOnly; SameSite=Lax`), password length enforcement (`10–128` chars).
- Adding a prospect (including an HTML/XSS test name `<img src=x onerror=alert(1)>` and `+91` phone number).
- Optimistic concurrency control (stale `rev` rejected).
- Creating a sales job (`saveJob`).
- Multi-tenant isolation: Workspace B attempting `block` and `deal` mutations on Workspace A's prospect ID was rejected; Workspace A's data remained untouched.
- Creating a campaign (3 drafted outreach emails generated).
- Simulated opt-out reply (`unsubscribe`) automatically suppressed the prospect (`blocked: true`).
- `businessExport` returned workspace records.
- Oversized request body (`>500KB`) rejected (`400`).
- Logout revoked session token server-side (`state` returned `auth: false`).
- Demo workspace booted cleanly with sample data.
- Unauthenticated `/inbound` (`400`) and `/enquiries` (`401`) rejected.
- Static path traversal (`/..%2fbackend%2fserver.mjs`) blocked (`400`).
- Cross-origin, missing `Origin`, and non-JSON `Content-Type` `POST /api` requests rejected (`400`).

---

## 2. Security Strengths Already in Place

Keep these intact as you evolve the app:
- **Strong CSRF & Origin protection**: `POST /api` enforces exact `Origin === origin` and `Content-Type: application/json`, `SameSite=Lax; HttpOnly` cookies (plus `Secure` when `origin` is HTTPS), and browser-tab `context` checks in pilot mode.
- **Content Security Policy (CSP)**: `default-src 'self'; style-src 'self' 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'` blocks inline script execution.
- **Other baseline headers**: `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store`.
- **Encrypted local keys**: `app/backend/local-keys.mjs` uses `aes-256-gcm` with AAD bound to workspace ID and `0o600` file permissions.
- **Password hashing & timing safety**: Per-user 32-byte random salt + `scrypt` + `timingSafeEqual` (and dummy check for unknown emails).
- **SSRF defense in `app/backend/finder/website.mjs`**: DNS lookup pinned to a single verified public IPv4 address (rejecting private/non-unicast ranges and `168.63.129.16`), no cookies, no automatic redirects, `robots.txt` respected, 850KB response cap, HTTPS-only without custom ports/credentials/queries.
- **CSV formula injection mitigation**: Both `app/frontend/app.js` and `app/frontend/jobs.js` prefix cells starting with `=`, `+`, `-`, `@` with `'`.
- **Hardened production Compose**: `read_only: true`, `cap_drop: [ALL]`, `security_opt: [no-new-privileges:true]`, non-root `USER node`, `ALLOW_DEMO=false`, `ALLOW_SIGNUPS=false`, `LOCAL_KEY_SETUP=false`, `VERIFY_SIGNUPS=true`, `LEAD_RESEARCH=false`.

---

## 3. Security Findings to Fix

### High Priority (Fix before exposing to real users)

1. **Per-email brute-force & credential stuffing protection on login**  
   - **Where:** `app/backend/server.mjs` (line ~551)  
   - **Issue:** `login` currently calls `limit(clientAddress(req), 30)`—throttling by IP only. An attacker rotating IPs can try unlimited passwords against a single user email.  
   - **Fix:** Add a per-email rate limit (e.g., `limit('login-email:' + e, 10)`) and exponential backoff/temporary lockout after repeated failures, while keeping error messages generic (`Invalid login`).

2. **Unbounded in-memory rate-limit `Map` (`attempts`)**  
   - **Where:** `app/backend/server.mjs` (lines ~310–316)  
   - **Issue:** Entries added to `attempts` are never evicted after expiring. Sustained requests from many unique IPs/emails can grow memory until the process crashes (DoS). Limits also reset on restart.  
   - **Fix:** Periodically prune expired keys inside `purgeExpired()` (or cap `attempts` size with simple LRU eviction).

3. **Synchronous `scryptSync` blocks the Node.js event loop**  
   - **Where:** `app/backend/identity.mjs` (lines 6, 10) and `app/backend/server.mjs` (line 562)  
   - **Issue:** Concurrent login/signup/reset requests run CPU-heavy `scryptSync` on the main thread, which can stall API traffic and the background scheduler for everyone.  
   - **Fix:** Switch to async `crypto.scrypt` (promisified) so hashing runs on libuv's worker pool without blocking requests.

4. **Stricter rate limits on auth & intake endpoints in Nginx**  
   - **Where:** `app/deployment/nginx-relaydesk.conf.example`  
   - **Issue:** Only one global `10r/s` (`burst=30`) zone is defined for all routes, which is too permissive for login/reset/signup/enquiry endpoints.  
   - **Fix:** Add a separate tighter zone (e.g., `rate=5r/m` or `10r/m` with small burst) for `/api` (or dedicated auth/form paths) and `/enquire/`. Also consider returning `429` for rate-limited requests instead of generic `400`.

### Medium Priority (Defense-in-depth & operational safety)

5. **Missing `Strict-Transport-Security` (HSTS) and `X-Frame-Options` headers**  
   - **Where:** `app/deployment/nginx-relaydesk.conf.example` and `app/backend/server.mjs` (lines ~386–392)  
   - **Issue:** Neither HSTS nor `X-Frame-Options: DENY` is set. CSP `frame-ancestors 'none'` covers modern browsers, and HSTS should be sent on HTTPS responses.  
   - **Fix:** Add `Strict-Transport-Security "max-age=31536000; includeSubDomains" always;` in Nginx (HTTPS server block) and `X-Frame-Options: DENY` + `Permissions-Policy` in `server.mjs`.

6. **Missing rate limit on `salesExport`**  
   - **Where:** `app/backend/server.mjs` (lines ~668–673)  
   - **Issue:** `businessExport` is rate-limited (`limit('business-export:'+id, 3)`), whereas `salesExport` (which also dumps contacts, jobs, and quotes) has no limit.  
   - **Fix:** Apply a similar per-workspace rate limit to `salesExport`.

7. **Logout cookie omits `; Secure` on HTTPS**  
   - **Where:** `app/backend/server.mjs` (line ~546)  
   - **Issue:** Login/signup sets `; Secure` when `origin.startsWith('https:')`, but `logout` clears the cookie without `; Secure`.  
   - **Fix:** Append `(origin.startsWith('https:') ? '; Secure' : '')` to the logout `Set-Cookie` header.

8. **Secrets & config hygiene (`.env` duplication + `.gitignore` + Docker pin)**  
   - **Where:** Root `.env` vs `config/.env`, `.gitignore`, `app/deployment/Dockerfile`  
   - **Issue:**
     - There is a `.env` file at `e:\Relaydesk\.env`, while `Start Relaydesk.cmd` and `app/package.json` load `../config/.env` (and production uses `/etc/relaydesk/production.env`).
     - `.gitignore` does not explicitly ignore `local-providers.json` or `.provider-key` if accidentally placed outside `data/`.
     - `Dockerfile` uses a floating tag (`FROM node:24-bookworm-slim`).  
   - **Fix:** Consolidate `.env` to `config/.env` (remove unused root `.env` once verified), add `local-providers.json` and `.provider-key` to `.gitignore`, and pin the Dockerfile base image to a tested version/digest.

### Low Priority (Hardening & maintenance)

9. **Initialize Git version control**  
   - `e:\Relaydesk` currently has no `.git` repository. Initializing Git and tagging releases is essential for safe rollbacks, auditing changes, and deploying cleanly.

10. **Generic `400` status for unauthenticated/rate-limited/not-found errors**  
    - Some error paths return HTTP `400` (e.g., invalid `/inbound` credentials, rate limit exceeded). Returning proper `401`/`429`/`404` codes makes monitoring, alerting, and proxy logs much clearer.

11. **Structured request & security event logging**  
    - Add concise, non-PII structured logs for failed logins, rate-limit triggers, export downloads, owner permission changes, and backup failures (without logging passwords, tokens, API keys, or message bodies).

---

## 4. Product & Architecture Improvements Before Offering the Service

1. **Unify currency handling**: Pipeline deals currently use `USD` while Sales Jobs/Orders use `INR`. Pick one default or make currency configurable per workspace before onboarding paying customers.
2. **Add pagination / delta fetching**: Because the server returns full workspace state on every action/poll, large workspaces (thousands of contacts/messages) will slow down browsers and increase bandwidth. Paginate prospects, mail, and jobs as usage grows.
3. **Keep the pilot scope tight**: Launch your first 1–2 paying/pilot clients with a focused workflow (e.g., Prospects + Today/Jobs + Quotes/Orders, or Campaigns in simulation) before turning on live cold email, WhatsApp, IndiaMART, AI automation, and Stripe billing all at once.
4. **Add an external backup & restore drill**: Confirm that `BACKUP_COPY_HOST_DIR` sits on a separate filesystem/host and test restoring a snapshot into a fresh volume before accepting customer data.
5. **Track Node.js 24 `node:sqlite` stability**: Node `v24.11.1` still logs `ExperimentalWarning: SQLite is an experimental feature`. Keep `npm test` green whenever updating the Node image.

---

## 5. Pre-Launch Checklist

- [x] Initialize Git repo in `e:\Relaydesk` (`.env`, `config/.env`, `data/`, `local-providers.json`, `.provider-key`, `connections.json` verified ignored).
- [ ] Consolidate root `.env` vs `config/.env` (`config/.env` is the active file loaded by `Start Relaydesk.cmd` and `npm` scripts; root `.env` only has local defaults and commented templates and can be removed if unused).
- [x] Fix High Priority security items (#1 per-email login limit, #2 `attempts` pruning, #3 async `scrypt`, #4 Nginx intake rate limits & `429` status).
- [x] Add HSTS, `X-Frame-Options: DENY`, `Permissions-Policy`, logout `; Secure`, and `salesExport` rate limit.
- [x] Pin `Dockerfile` base image version (`node:24.11-bookworm-slim`).
- [ ] Run private staging drill (`docs/Production.md`: `compose-staging.yaml` + `check-staging.mjs`).
- [ ] Configure HTTPS Nginx reverse proxy, exact `ORIGIN`, and verified `TRUSTED_PROXIES`.
- [ ] Run `scripts/check-account-mail.mjs --inbox` against an authorized test inbox.
- [ ] Run `scripts/preflight.mjs` on production and verify `/ready` returns `200`.
- [ ] Test one full backup restore to an isolated volume and confirm monitoring alerts fire (`docs/Monitoring.md`).
- [ ] Onboard 1 controlled test owner via `PILOT_OWNERS`, test signup, invite isolation, export, and deletion request/cancellation before opening to clients.
