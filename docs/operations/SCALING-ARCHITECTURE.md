# Scaling & Code Reorganization Blueprint

This document explains how to evolve **Zustserve** from the current single-server architecture to a multi-worker, horizontally scalable SaaS **without breaking the live `zustserve.com` deployment**.

> **Why runtime folders were kept stable for now:** `app/backend/`, `app/frontend/`, `app/scripts/`, and `app/deployment/` are tightly referenced by Dockerfiles, Compose overlays, GitHub Actions (`release.yml`), and 28+ test suites. Reorganize runtime code incrementally behind green CI tests.

---

## 1. Target Backend Structure (Phase 1 — Modular Monolith)

When ready to split `app/backend/server.mjs` (~1,450 lines), group modules by responsibility:

```text
app/backend/
├── core/               # config.mjs, auth.mjs (identity), db.mjs (repository), rate-limit.mjs, security.mjs
├── routes/             # auth.mjs, prospects.mjs, jobs.mjs, quotes.mjs, campaigns.mjs, exports.mjs, webhooks.mjs
├── services/           # workflow.mjs, operations.mjs, orders.mjs, revenue.mjs, daily-report.mjs, assistant.mjs
├── integrations/       # mailbox.mjs, whatsapp.mjs, billing.mjs (Stripe), account-mail.mjs, connector.mjs, sales.mjs (IndiaMART)
├── finder/             # (already grouped) Lead & Email Finder
├── verifier/           # (already grouped) Email Verifier & confirmation
├── workers/            # outreach-worker.mjs, mailbox-poller.mjs, automation-worker.mjs, backup-worker.mjs
└── server.mjs          # Thin HTTP bootstrap wiring routes + middleware
```

### Safe refactor order
1. Extract pure route handlers one domain at a time (`quotes`, `jobs`, `exports`, `billing`).
2. Keep `npm test && npm run test:release` passing after every single move.
3. Move `local-keys.mjs`, `identity.mjs`, and `client-address.mjs` into `core/`.

---

## 2. Target Frontend Structure (Phase 2 — Clean Assets)

```text
app/frontend/
├── index.html          # Landing page & app shell
├── assets/             # icons, OG images, favicon.ico
├── styles/             # style.css, layout.css, features.css, jobs.css, quotes.css, finder.css, verifier.css
├── js/                 # app.js + feature modules
└── seo/                # robots.txt, sitemap.xml
```

When moving assets, update the static allowlist in `server.mjs` (or serve `assets/`, `styles/`, `js/` with strict path-prefix checks and `path.basename` / no `..` traversal) and update `index.html`.

---

## 3. Infrastructure Scaling Path (Phase 3 — Beyond 1 Node)

| Bottleneck today | Trigger | Next step |
| :--- | :--- | :--- |
| Full workspace JSON sent on every action/poll | > 1,000 contacts or slow browser renders | Add paginated endpoints (`GET/POST` cursor pagination for `people`, `mail`, `jobs`). |
| Shared API + scheduler in 1 Node process | CPU spikes during sends/polling or zero-downtime deploys | Split `workers/` into a separate container sharing the DB (with row-level job locking). |
| Single SQLite file (`relay.db`, 1 replica max) | Multi-host HA or heavy concurrent writes | Migrate `repository.mjs` interface to PostgreSQL (keep SQLite for local Windows mode). |
| In-memory rate limit `Map` (`attempts`) | Multiple API replicas behind load balancer | Move rate limiting to Redis or Nginx `limit_req` shared edge tier. |
| Dual legacy/new brand files (`relaydesk-*` / `zustserve-*`) | Once all bookmarks/MCP configs are migrated | Remove `relaydesk-icon.png`, `relaydesk-sales.png`, and `relaydesk-mcp.mjs` after updating `test-connector.mjs`. |

---

## 4. Cleanup Candidates Ready Anytime
- Unused root `.env` (app loads `config/.env` locally and `/etc/relaydesk/production.env` in production).
- Legacy brand aliases once confirmed unused externally: `app/frontend/relaydesk-icon.png`, `app/frontend/relaydesk-sales.png`, `app/scripts/relaydesk-mcp.mjs`.
