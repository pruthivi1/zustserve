# Relaydesk — How It Works & Real-World Business Playbook

This document explains **how Relaydesk works under the hood**, **how to run a real sales team on it day to day**, and **how different types of businesses can use it to win and retain customers**.

---

## 1. How Relaydesk Works (The Complete Picture)

Think of Relaydesk as a **private sales office in one app**. Instead of scattering customer names in spreadsheets, quotes in folders, follow-ups in WhatsApp, and emails across personal inboxes, every piece moves through one structured pipeline:

```text
Find / Receive Lead  ──►  Organize & Qualify  ──►  Follow Up / Outreach  ──►  Quote & Close  ──►  Track Order & Repeat
(Lead Finder, CSV,        (Prospects, Fit         (Today/Jobs,               (Quotes,           (Orders, Payments,
 Website Form,             Score, Suppression,     Campaigns/Outbox,          Calendar,          Revenue Reports,
 IndiaMART, Manual)        Email Verifier)         Inbox, WhatsApp drafts)    Pipeline)          Repeat Enquiries)
```

### Key architectural ideas (why it behaves the way it does)
1. **One server, isolated workspaces**  
   Every business or team gets its own private workspace stored in SQLite (`data/relay.db`). Team members inside the same workspace share contacts, jobs, quotes, campaigns, and conversations; separate workspaces can never see each other's data.
2. **Owner vs. Team Member roles**  
   - **Workspace Owner**: Manages settings, API keys, mailbox connections, live email permissions, team invitations/removals, exports, billing, and deletion requests.
   - **Team Member**: Works daily on prospects, sales jobs, quotes, orders, drafts, inbox replies, and calendar bookings. Removing a member immediately revokes their login and reassigns their open jobs to the owner.
3. **Simulation mode vs. Live delivery**  
   Relaydesk starts in **simulation mode** so teams can import data, practice workflows, draft campaigns, and simulate replies with zero risk of emailing real customers. Switching to **live email delivery** is a deliberate owner action requiring:
   - A verified sender (Resend, or connected Gmail / Microsoft 365 mailbox with test send passed).
   - A connected reply inbox (or custom inbound bridge).
   - Your business postal address in **Settings**.
   - **Explicit opt-in permission** recorded per contact (when and how they agreed to receive sales emails).
4. **Background worker (always checking every 5 seconds)**  
   While the server is running:
   - Approved **Outbox** messages wait at least **30 seconds** before sending, giving you time to recall mistakes.
   - Sending obeys your **daily cap**, **same-day sending window**, **weekdays**, and the contact's **time zone**.
   - Connected Gmail / Microsoft 365 inboxes are polled roughly **once per minute** for replies from known contacts.
   - If a contact **replies**, **books a meeting**, **bounces**, or **asks to unsubscribe**, Relaydesk automatically stops their pending campaign steps.
   - If **company hold** is enabled in Settings, a reply or booked meeting can also pause pending campaign emails to colleagues at the same exact company name.
5. **Human-in-the-loop AI**  
   When an OpenAI-compatible key is connected, AI can help write first-draft emails, suggest replies, and prepare daily automation drafts—**but nothing is sent automatically**. Every draft lands in **Outbox** or review first.

---

## 2. How Different Businesses Can Use Relaydesk

### A. B2B Suppliers, Distributors & Manufacturers (India / Regional Sales)
**Best features:** `Prospects` (`+91` phone dedupe), `IndiaMART` queue, `Lead Finder` (offline Bengaluru/Karnataka/India search), `Today & Sales Jobs`, `Quotes`, `Orders`, `Repeat orders`, `WhatsApp` permission & drafts.
- **How to use it:**
  1. Capture enquiries from **IndiaMART**, your **Website enquiry form** (`/enquire/...`), phone calls, or CSV uploads.
  2. Create a **Sales Job** for each active enquiry (one buyer can have multiple independent jobs—e.g., two different product quotes at the same time).
  3. Assign each job to a salesperson with a clear **next step** and **due date**.
  4. Record **trial results**, create **Quotes** with line items and revisions in **INR**, and move the job to **Won** or **Lost** (with a loss reason so you learn why deals stall).
  5. Track **Orders**, **delivery dates**, **amount received**, and **balance due**.
  6. Set a **reorder reminder** on won orders—when it's time, click to turn it into a fresh repeat-order enquiry while keeping the original order history intact.

### B. Agencies, Consultancies & Service Businesses
**Best features:** `Lead Finder`, `Email Finder`, `Email Verifier`, `Prospect fit`, `Campaigns`, `Outbox`, `Calendar`, `Pipeline`.
- **How to use it:**
  1. Define your ideal client in **Settings → Prospect fit** (role keywords, market keywords—scores up to 100 points: 35 role + 35 market + 20 valid email + 10 saved opening line).
  2. Build targeted lists using **Lead Finder**, **CSV import**, or **Email Finder** (website extraction), then screen addresses with **Email Verifier**.
  3. Run small, personalized **3-step email campaigns** (only after recording explicit opt-in if using live delivery). Use merge tags: `{{first}}`, `{{company}}`, `{{opening}}`, and `{{offer}}`.
  4. Review every message in **Outbox** before approval.
  5. When a prospect shows interest, send a **Calendar booking link** with up to 3 time slots—no back-and-forth emails needed. Confirming a slot prevents double-booking, stops pending campaign steps, and creates a `.ics` invite.

### C. Small Sales Teams (2–15 People) Managing Inbound + Outbound
**Best features:** `Today`, `Inbox` (team mentions & playbooks), `Settings` (team invites, sending schedule, launch checklist), `Reports`.
- **How to use it:**
  1. The owner creates the workspace and sends **email-bound, one-use invite codes** (valid 24 hours) to each salesperson.
  2. Everyone opens **Today** each morning to work overdue and due-today jobs.
  3. Use **Inbox** and **team mentions** to loop in a manager or technical specialist on tricky buyer questions.
  4. Save winning answers and objection handling as **playbooks** so the whole team responds consistently.
  5. Review **Reports** weekly to track reply rates by campaign, completed jobs, quote conversions, and recent workspace activity.

### D. Solo Founders & Early-Stage Pilots
**Best features:** `Sample workspace`, `Settings → API keys` (local setup), `Quotes`, `Today`, `Campaigns` (simulation).
- **How to use it:**
  1. Start on Windows with `Start Relaydesk.cmd`—zero hosting cost while validating your pitch.
  2. Practice your offer and 3-step messaging in simulation mode before spending money on email domains or API credits.
  3. Once your workflow feels repeatable, deploy to a small Linux server with HTTPS, backups, and monitoring (see [Production.md](Production.md)) and invite your first teammates.

---

## 3. A Practical Daily & Weekly Operating Routine

### Morning Routine (10 minutes per salesperson)
1. Open **Today** and filter by **Overdue** and **My assignments**.
2. Open **Inbox** and handle buyer replies first (replies marked *handled* drop out of priority queues; opt-outs are automatically suppressed).
3. Review any pending **Outbox** drafts before the sending window opens.

### Midday Execution (Core sales work)
- Add new prospects (manual, CSV, website enquiry form, IndiaMART, or Lead Finder).
- Complete scheduled calls, trials, and quotes—tick **Completed** on each job and **always set the next step and due date** before leaving the record.
- Update **Order** delivery and payment statuses as goods ship or invoices are paid.

### End of Day (5 minutes)
- Check **Outbox** for any `Uncertain` or `Failed` sends (never blindly resend an `Uncertain` message—check your email provider first).
- Confirm all newly received orders and quote revisions are saved.

### Weekly Owner Review (20 minutes)
1. Check **Reports** and the **7-day summary** (explicit completions, quotes sent, won/lost counts, campaign reply rates).
2. Review **Lost** reasons to spot patterns (price, timing, product gap, slow follow-up).
3. Verify **Settings → Launch checklist**, mailbox sync health, and backup status (`/ready` endpoint in production).
4. Export a periodic CSV/JSON backup copy for your records (`Sales export` or `Business export`—owner only).

---

## 4. Real-World Data & Outreach Checklist (Before Going Live)

Before sending a single real email or storing real customer data on a live server:

### Email & Compliance Rules
- **Permission first:** Only record opt-in when you have genuine consent, and keep evidence of how/when it was obtained (form submission, call note, trade show card, WhatsApp opt-in, existing business relationship).
- **Respect opt-outs immediately:** Use **Remove permission** or **Suppress** the moment someone asks to stop. Relaydesk's keyword detector helps, but English keywords can miss unusual phrasing—always read replies.
- **Add your real postal address** in **Settings** (Relaydesk appends it plus an unsubscribe instruction to live emails).
- **Start slow with live sends:** Use a small daily cap (e.g., 10–25/day) and monitor bounces and replies closely.
- **Domain checks ≠ mailbox proof:** `Email Verifier` checks syntax, disposable lists, and domain mail routes (MX). It cannot guarantee a specific person's inbox exists without confirmed opt-in or signed mailbox confirmation.

### Currency & Record Hygiene
- Keep track of currencies: **Sales Jobs, Quotes, and Orders use INR**, while the original **Pipeline uses USD**. Agree internally on which view your team uses for deal totals so reports stay consistent.
- Standardize **company names** when importing CSVs—**company hold** uses case-insensitive exact matching.
- Use **separate test vs. production data**: never practice with real customer emails in simulation or demo workspaces.

### Operational & Security Readiness
If you host Relaydesk for a team or offer it as a service to clients:
1. Run behind an **HTTPS reverse proxy** (see [nginx-relaydesk.conf.example](../app/deployment/nginx-relaydesk.conf.example)) with HSTS, `X-Frame-Options: DENY`, and rate limiting.
2. Enable **account email verification** (`VERIFY_SIGNUPS=true`) and configure Resend or SMTP account mail ([Account-mail.md](Account-mail.md)).
3. Restrict initial signups using `PILOT_OWNERS` and invite-only registration (`ALLOW_SIGNUPS=false`, `ALLOW_DEMO=false`).
4. Turn on **automated daily backups** to a separate disk/host (`BACKUP_COPY_HOST_DIR`) and test at least one **restore drill**.
5. Monitor `/ready` and webhook alerts ([Monitoring.md](Monitoring.md)).
6. Review [audit-and-improvement-plan.md](audit-and-improvement-plan.md) for the full security review and pre-launch checklist.

---

## 5. How to Roll Out Relaydesk to a Business (4-Week Plan)

| Phase | Goal | What to Do |
| :--- | :--- | :--- |
| **Week 1: Setup & Practice** | Learn the workflow safely | Start in simulation mode, import `examples/example.csv` (or 20 sample contacts), create jobs, quotes, and a test campaign, simulate replies and booking links. |
| **Week 2: Real Data (No Live Outreach)** | Centralize leads & follow-ups | Import real active prospects, configure `Today & Sales Jobs`, `Quotes`, `Orders`, and invite 1–2 pilot teammates. Keep live email sending **off** while migrating off spreadsheets. |
| **Week 3: Controlled Live Test** | Validate email & inbox sync | Deploy on HTTPS host with backups and monitoring, connect your reply inbox, run `check-account-mail.mjs --inbox`, add a small batch of opted-in contacts, and test live delivery with a low daily cap. |
| **Week 4: Full Operations** | Run the sales cadence | Connect optional tools only as needed (OpenAI for drafts, IndiaMART, WhatsApp Business, Hunter, Stripe billing). Establish the morning/weekly review routine and monthly restore checks. |

---

## 6. Metrics You Can Track in Relaydesk

- **Activity & discipline:** Overdue jobs, jobs completed in the last 7 days, average follow-up cadence.
- **Lead quality:** Prospect fit score, verified/routable email rate, suppression & bounce rate.
- **Engagement:** Unique reply rate by campaign, positive vs. opt-out replies, meetings booked via Calendar links.
- **Revenue & retention:** Quotes sent, quote value (INR), won vs. lost ratio + loss reasons, order payments received vs. balance due, repeat-order enquiries created from won jobs.

---

## 7. Quick Links to Deeper Guides

- **Beginner Quick Start:** [USER-GUIDE.md](USER-GUIDE.md)
- **Full Technical Reference:** [README.md](README.md)
- **Security Audit & Launch Checklist:** [audit-and-improvement-plan.md](audit-and-improvement-plan.md)
- **Production Deployment:** [Production.md](Production.md)
- **Mailbox Setup (Gmail / Microsoft 365):** [Mailbox-setup.md](Mailbox-setup.md)
- **Quotations & Orders:** [Quotations.md](Quotations.md) and [Orders.md](Orders.md)
- **Lead & Email Tools:** [Lead Finder.md](Lead%20Finder.md), [Email Finder.md](Email%20Finder.md), [Email Verifier.md](Email%20Verifier.md)
- **Sales Tools (IndiaMART / WhatsApp / Repeat Orders):** [Sales tools.md](Sales%20tools.md)
- **Website Enquiries & Revenue:** [Revenue.md](Revenue.md)
- **Backup & Monitoring:** [Backup-copy.md](Backup-copy.md) and [Monitoring.md](Monitoring.md)
