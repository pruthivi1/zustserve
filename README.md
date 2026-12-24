# Zustserve (Relaydesk)

**Zustserve** is a multi-workspace sales CRM for small teams—covering lead discovery, email verification, outreach sequences, sales jobs, quotations, orders, payment tracking, and daily owner sales reports.

Live deployment: **https://zustserve.com/**

---

## Quick Start

### Windows (one click)
1. Double-click **`Start Relaydesk.cmd`**.
2. Keep the window open and visit **http://127.0.0.1:4173/**.

### Command line (Node.js 24.11+)
```sh
cd app
npm ci
npm test
npm start
```

---

## Repository Structure

```text
.
├── .github/workflows/          # CI release & staging checks (release.yml)
├── app/
│   ├── backend/                # Node.js ES-module server, SQLite repository, worker
│   │   ├── finder/             # Lead Finder & website Email Finder (offline KA/India data)
│   │   └── verifier/           # Email Verifier, DNS checks, signed mailbox confirmation
│   ├── frontend/               # Zero-bundler HTML/CSS/JS UI, icons, SEO files
│   ├── scripts/                # Backup, restore, preflight, readiness, MCP bridge scripts
│   ├── deployment/             # Dockerfile (digest-pinned), Compose overlays, Nginx, systemd
│   └── tests/                  # Automated unit, integration, concurrency & release suites
├── config/                     # Private .env (active) and template configs
├── data/                       # Runtime SQLite database, encrypted keys, backups (gitignored)
├── docs/
│   ├── getting-started/        # Beginner guide, business playbook (MD/PDF), full reference
│   ├── features/               # Per-feature guides (finder, verifier, quotes, orders, etc.)
│   └── operations/             # Deployment, security audit, backups, monitoring, scaling plan
├── examples/                   # Sample CSV files for testing imports
├── START HERE.txt              # Quick start text instructions
└── Start Relaydesk.cmd         # Windows launcher
```

---

## Documentation

Start with **[docs/README.md](docs/README.md)**, or jump straight to:
- **New users:** [docs/getting-started/USER-GUIDE.md](docs/getting-started/USER-GUIDE.md)
- **Business playbook (MD / PDF):** [BUSINESS-PLAYBOOK.md](docs/getting-started/BUSINESS-PLAYBOOK.md) · [BUSINESS-PLAYBOOK.pdf](docs/getting-started/BUSINESS-PLAYBOOK.pdf)
- **Security audit & pre-launch checklist:** [docs/operations/audit-and-improvement-plan.md](docs/operations/audit-and-improvement-plan.md)
- **Production deployment:** [docs/operations/Production.md](docs/operations/Production.md)
- **Scaling architecture plan:** [docs/operations/SCALING-ARCHITECTURE.md](docs/operations/SCALING-ARCHITECTURE.md)
