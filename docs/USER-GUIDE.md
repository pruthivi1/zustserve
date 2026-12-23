# Relaydesk — Plain-English User & Starter Guide

Welcome! This guide explains what **Relaydesk** is, how to run it, and how to use it day-to-day—even if it is your first time seeing the project.

---

## 1. What is Relaydesk?

**Relaydesk** is an all-in-one **sales workspace** that runs on your computer or your own server. It helps a small sales team:
- Keep track of **prospects** (business contacts with email or phone numbers).
- Plan daily follow-ups using **Today & Sales Jobs**.
- Find and check business contact details with built-in **Lead Finder**, **Email Finder**, and **Email Verifier** tools.
- Draft and review outreach **Campaigns** and **Inbox** replies.
- Create **Quotations**, track **Orders**, book **Calendar** slots, and view **Reports**.

### Good to know before you start
- **Starts safely in simulation mode.** It will **not** send real emails or charge anyone unless you explicitly connect accounts, record recipient permission, and turn live delivery on.
- **No AI or paid keys needed to try it.** You can explore the sample workspace, add contacts, import CSVs, create jobs/quotes, and simulate replies without OpenAI, Hunter, or Stripe.
- **One server, multiple workspaces.** Each team signs up for its own private workspace; users in one workspace cannot see another workspace's data.

---

## 2. How to Start Relaydesk (3 Steps)

### On Windows (easiest)
1. Double-click **`Start Relaydesk.cmd`** in the main `Relaydesk` folder.
2. Keep the terminal window open while you use the app.
3. Open your browser and go to **http://127.0.0.1:4173/**.

To stop Relaydesk, press `Ctrl + C` in the terminal window.

### From the command line (optional)
Requires **Node.js 24.11 or newer** (`24.x`):
```sh
cd app
npm ci
npm start
```
*(You may see a harmless `ExperimentalWarning: SQLite` message on Node 24—this is expected.)*

---

## 3. Your First 5 Minutes in the App

When you open Relaydesk in your browser:
- Click **Explore sample workspace** to try it with fictional data (signing out discards the sample).
- Click **Create a workspace** to save your own work with an email and password (10–128 characters).

### Recommended beginner workflow
1. **Add contacts (`Prospects`)**
   - Add a contact manually (name, company, and email or phone), **or**
   - Click **Import CSV** and try `examples/example.csv` (you can preview before importing).
   - Phone numbers with Indian `+91` prefixes are automatically matched to their 10-digit version to avoid duplicates.
2. **Track daily follow-ups (`Today`)**
   - Click **New job** to assign an action, team member, and due date to any prospect.
   - Tick **Completed** when done, record the next step, or update the stage (e.g., `Enquiry`, `Quote sent`, `Won`, `Lost`).
3. **Create a quotation or order (`Quotes` / `Orders`)**
   - Prepare quotes and track delivery/payment status in INR.
   - *(Note: The original `Pipeline` view uses **USD**, while `Today / Sales Jobs` and `Orders` use **INR**.)*
4. **Find & check contacts (optional)**
   - **Lead Finder**: Search businesses by city or Bengaluru locality (includes offline Karnataka data—try `Bangalore`, `Koramangala`, or `560034`).
   - **Email Finder**: Extract publicly listed contact emails from business websites or pasted text.
   - **Email Verifier**: Check up to 50 addresses for format, domain mail routes, disposable domains, and suppression.
5. **Run a practice email campaign (`Campaigns` → `Outbox` → `Inbox`)**
   - Pick contacts with email addresses and create a 3-step campaign.
   - Review, edit, approve, or reject each message in **Outbox** (nothing sends instantly; approved messages wait at least 30 seconds).
   - In simulation mode, open **Inbox → Simulate reply** to see how replies stop pending follow-ups and how words like `unsubscribe` automatically suppress a contact.
6. **Book a meeting (`Calendar`)**
   - Create a private booking link with up to 3 time slots for a prospect. Confirming a slot downloads a `.ics` calendar file and stops pending campaign steps.
7. **Invite your team (`Settings`)**
   - Owners can generate a one-use invite code bound to a teammate's email (valid for 24 hours).
   - Owners can also manage workspace settings, exports, API keys, mailbox connections, and deletion requests.

---

## 4. Safety Rules Built Into Relaydesk

Relaydesk is designed to protect both your contacts and your workspace:
- **Simulation by default:** Live emails are off until explicitly configured and enabled by the workspace owner.
- **Explicit permission required:** Before approving live sales emails, the owner must record how and when the contact opted in.
- **Automatic opt-out handling:** If a contact asks to unsubscribe or bounces, they are suppressed and pending campaign emails are cancelled.
- **Human review:** Drafts (including AI-generated drafts) go to **Outbox** for review—nothing is sent blindly.
- **Private workspaces & security:** Workspaces are strictly isolated from each other, passwords are stored as salted `scrypt` hashes, sessions use `HttpOnly` cookies, and CSV exports protect against spreadsheet formula injection.

---

## 5. What Is Inside the Folder?

| Folder / File | What it is (in plain English) |
| :--- | :--- |
| `Start Relaydesk.cmd` | One-click Windows launcher. |
| `START HERE.txt` | Short quick-start text file. |
| `examples/` | Sample CSV files you can import to test the app. |
| `config/` | Private settings (`config/.env` is the active file loaded by the app) and example templates. **Keep private.** |
| `data/` | Saved database (`relay.db`), local encrypted keys, and backups. **Keep private and do not delete.** |
| `docs/` | Detailed guides for specific features, deployment, and security. |
| `app/backend/` | Server logic (accounts, database, outreach, finders, verifier, integrations). |
| `app/frontend/` | The web interface you see in the browser (plain HTML, CSS, and JavaScript—no build step). |
| `app/scripts/` | Helper commands for backup, restore, preflight checks, and Gmail setup. |
| `app/deployment/` | Docker, Nginx, and monitoring templates for hosting on a server. |
| `app/tests/` | 27 automated test suites (run with `npm test` inside `app/`). |

---

## 6. Quick Troubleshooting

- **Browser won't open `http://127.0.0.1:4173/`:** Make sure the `Start Relaydesk.cmd` window is still open and check it for error messages.
- **"Port is busy" message:** Relaydesk may already be running—try opening `http://127.0.0.1:4173/` directly in your browser.
- **Node.js error:** Check your version with `node -v`. You need Node.js `24.11` or newer in the `24.x` series.
- **Don't edit the wrong `.env` file:** The app loads **`config/.env`**. (In production hosting, use a private env file outside the release folder as described in `docs/Production.md`.)
- **Want to verify everything works?** Open a terminal in `app/` and run `npm test`. All 27 suites run safely on temporary data without affecting your real workspace.

---

## 7. Where to Go Next

- **Full feature reference:** [docs/README.md](README.md)
- **Security audit & pre-launch checklist:** [docs/audit-and-improvement-plan.md](audit-and-improvement-plan.md)
- **Deploying to a live server:** [docs/Production.md](Production.md)
- **Setting up Gmail / Microsoft 365:** [docs/Mailbox-setup.md](Mailbox-setup.md)
- **Account verification & password reset mail:** [docs/Account-mail.md](Account-mail.md)
- **Monitoring & backup copies:** [docs/Monitoring.md](Monitoring.md) and [docs/Backup-copy.md](Backup-copy.md)
## Daily sales report for the workspace owner

In Settings, find Daily sales report, select Email me every day, choose an India time and save. The suggested time is 8 AM. The email goes to the owner's sign-in address through the account mail provider. This sends a real account email even when campaign delivery is simulated. Only the owner can change this setting. Sample workspaces are excluded.

The report covers the previous calendar day in India and shows current follow-ups, outstanding balances and drafts. It uses the same job values and payment corrections as Reports. Message counts include simulated activity.

If the scheduled time has passed, Relaydesk attempts today's report when enabled or when the server comes back online. It skips missed days. To prevent duplicates, a submission with uncertain delivery is not repeated automatically. Check the latest attempt in Settings and inspect the provider's delivery log if the email is missing. Uncheck the option and save to stop future reports. Deletion review pauses reporting. After restoring a backup, enable the schedule again.

