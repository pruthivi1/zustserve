# Relaydesk | First client pilot

This is a private pilot build. Use a fresh installation and a separate database for a hosted pilot. Do not upload your development folder, real .env files, live keys, current customer records or database backups. Keep one running server per SQLite database.

## Let a client try it locally

Install Node.js 24.11 or later in the 24.x series. Extract the full release into a new directory. On Windows, run Start Relaydesk.cmd. The first launch installs packages and requires internet access. Alternatively run npm ci --ignore-scripts, npm test and npm start in app. Open http://127.0.0.1:4173/ and try the sample workspace or create a local account. The local default allows unverified signup. Keep it on loopback.

1. From Overview, add one fictional buyer or preview examples/example.csv.
2. Add a job, assignee and due date. Complete one action, then record a quote.
3. Mark a job Won with a repeat date. Confirm Reports includes the order once. Try a repeat enquiry.
4. An owner can invite a teammate from Settings. Share the one-use code privately and separately from any password. No invitation email is sent automatically. Each new code replaces the previous one. It expires after 24 hours. A member shares contacts, jobs, messages and deals in that workspace.
5. To offboard, revoke unused invitations and remove the member from Settings. Their jobs transfer to the owner. Members can end their other sessions using Account access.
6. Owners can export contacts and job history or choose Export business records for a broader download including conversations. See [Business export](Business-export.md) for scope and handling. Use database snapshots for recovery.

The setup guide disappears once a job progresses. Hide for team and Show setup guide are owner controls. Keep all outbound integrations off during the exercise. Opening a WhatsApp link leaves Relaydesk even during email simulation.

## Configure a hosted pilot

Use a fresh private host and install locked dependencies from app with npm ci --ignore-scripts. Place these values in config/.env or configure equivalent process environment variables. Replace the example values. Keep secrets out of source control.

```dotenv
CLIENT_PILOT=true
PILOT_OWNERS=owner@example.org
ORIGIN=https://sales.example.org
HOST=127.0.0.1
PORT=4173
ALLOW_SIGNUPS=false
ALLOW_DEMO=false
VERIFY_SIGNUPS=true
AUTH_FROM=accounts@example.org
AUTH_MAIL_KEY=
LOCAL_KEY_SETUP=false
LEAD_RESEARCH=false
DATA_DIR=data
BACKUP_DIR=data/backups
```

For Resend, set AUTH_MAIL_KEY privately and use an authorised account sender. For SMTP, follow [account mail setup](Account-mail.md). Use an exact HTTPS origin without a trailing slash. Forward the same browser origin at the reverse proxy. Expose only HTTPS. Configure per-client rate limits and monitor both /health and /ready. Keep the database, snapshots and logs inaccessible over HTTP. Use a persistent private volume. With Compose, keep the container bound through its loopback port mapping and retain the data volume. Run preflight inside the same runtime as the server.

PILOT_OWNERS is a comma-separated list of addresses allowed to register new workspaces. Empty permits no new owners. Use a separate approved address for each client. Members register with a matching invite and a verification code sent to their own email. Removing an address from the list prevents future registration only. Existing accounts are unaffected. An upgrade does not retroactively verify legacy users. Pilot mode blocks public demo creation, unbound invite redemption and server website research. Use CSV, manual entry, pasted text or map lookups during the pilot.

Run npm start in app. When the first snapshot finishes, run npm run preflight from a second terminal in app. An exit code of zero means the local configuration and database checks passed. It cannot establish that public TLS, external delivery or provider credentials work. Keep a separate staging hostname and credentials for end-to-end verification.

## Backups and restore drill

Pilot mode schedules a snapshot on startup when needed, then checks every 15 minutes for a snapshot at least 24 hours old. Standard mode can opt in with AUTO_BACKUP=true. Check Settings → Account access → Refresh. Investigate failures or an overdue timestamp. The scheduler needs a running server. Use npm run backup for a separate manual snapshot. Snapshot files contain private data and login records across all tenants. Restrict access, encrypt the storage, copy snapshots to independent storage and set retention and disk alerts. Local cleanup and free space thresholds start disabled. See [Backup copies and local retention](Backup-copy.md) for a preview and setup instructions.

Store your managed connections file, mailbox encryption key, local-providers.json and .provider-key separately where applicable. SQLite snapshots do not include those files.

For an isolated drill run the following from app, substituting actual paths. Use a destination that does not exist and whose parent exists.

```powershell
npm run restore -- "D:\Backups\relay-snapshot.db" "D:\Recovery\relaydesk-drill"
```

Recovery validates the snapshot, creates a fresh copy, pauses delivery and clears sessions, codes, invitations, guest booking links and connected inbox grants. Scheduled messages return to review. An interrupted send becomes Uncertain. The original database stays untouched. Start the recovered copy on an isolated port with DATA_DIR pointing to the new directory, no provider keys or inbound bridges, and no external traffic. Verify contacts, totals and job history with a test account. Do not run two active delivery workers. Before cutover check the separate deletion log as described in [Workspace deletion](Workspace-deletion.md). Reconcile provider sends, recent opt-outs, billing and account changes made after the snapshot. Reconnect and reauthorise inboxes before resuming delivery.

## Monitor recovery

Manual and scheduled backups now restore a temporary copy beside each snapshot. Allow space for the snapshot and an additional database copy. Relaydesk checks record counts, paused workspaces, cleared access grants and stopped deliveries before reporting success. The normal cleanup removes the temporary copy. After an interrupted drill, check for private .recovery- directories in the backup folder. Keep an independent off-host restore exercise.

Monitor GET /health for the running server and GET /ready for database and scheduled backup status. With backups enabled, /ready returns HTTP 503 until the first successful drill, after backup failure, when the latest file disappears or its size or modification time changes, or after 26 hours without a verified snapshot. The scheduler checks every 15 minutes. Without backups enabled, /ready checks database availability only. Use npm run preflight to check pilot configuration and scan the snapshot for integrity. A successful readiness response alone does not confirm hosting or provider setup.

## Go-live decision

- Verify application access on the actual client network, signup, password reset, invite expiry, revocation and isolation using two test workspaces.
- Confirm at least one off-host restore and review storage limits and retention. Name the person who responds to backup, login and delivery failures.
- Agree client data handling, export, deletion, support and incident procedures. Enable only integrations the client needs. Review Sales tools.md for provider setup and limits.
- Test opted-in messaging separately with a consenting test buyer. Keep live sending off until permissions, suppression, inbound replies and bounce handling have been checked.
- Run all 27 test suites before each release. Compare overdue actions, completed follow-ups, trial-to-quote handoffs and weekly review time with the client's prior process. Review renewal after 30 days.

The pilot remains a single-server application with full workspace refreshes. Measure actual capacity before adding larger accounts. Provision and verify public hosting, off-host storage, retention at both locations, an independent monitor and a responder. See [Monitoring and incident response](Monitoring.md) for alert setup and testing.
