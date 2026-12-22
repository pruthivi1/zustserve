# Relaydesk

See [Production deployment](Production.md) for private staging and the production Compose override.

See [Production proxy and email delivery](Production-proxy.md) for trusted client addresses, deployment health and the MCP email workflow.

See [Backup copies and local retention](Backup-copy.md) for restore checks, retention previews and disk space warnings.

See [Monitoring and incident response](Monitoring.md) for independent health checks and webhook alerts.

See [Export business records](Business-export.md) for workspace data downloads and their limits.

See [Workspace deletion](Workspace-deletion.md) for owner requests, cancellation and the operator procedure.

See [Assistant access, playbooks and team mentions](Connector.md) for optional MCP setup and Inbox collaboration.

See [Website enquiries and sales outcomes](Revenue.md) for form setup, event integration and reporting definitions.

Relaydesk is a single-server, multi-workspace sales app. This independent implementation uses JavaScript, Node.js and SQLite. It starts in simulation and works without a model, email account or payment account.


See [Sales tools](Sales%20tools.md) for IndiaMART, WhatsApp Business, AI suggestions, repeat orders and revenue reports.

See [Client pilot](Client-pilot.md) for hosted registration, backups, preflight and recovery.

## Today and sales jobs

Under Prospects, add a name, company and either email or phone. Preview a contact CSV before importing. Phone-only entries are deduplicated by number, treating an Indian +91 prefix as equivalent to ten local digits. Shared phone numbers can be skipped. Only contacts with email addresses can enter email campaigns.

Open Today and choose New job. One prospect can have several independent jobs. Pick a team member, action and due date. Use the filters to review overdue items, your assignments and quotes. The local date on each device determines Today. When finishing an action, tick Completed and enter the next step or close the job. Update the stage, record trial results, and enter the quote reference and amount for Quote sent. Record an order amount for Won and a reason for Lost. Open the job to review previous versions. Removing a team member assigns their jobs to the owner.

The seven-day summary counts explicit completions and jobs saved at each stage. Export jobs downloads current values in INR. The original Pipeline remains independent and in USD. Closing a job does not close the contact or stop existing campaigns. Jobs never send reminders outside the app.

## Live email permission

Before approving any live sales message, the owner must open the prospect and record explicit sales email opt-in, including when and how it was obtained. This is an owner declaration. No import, domain check, Hunter verdict or mailbox proof establishes permission. Keep the underlying evidence. Respect withdrawals immediately using Remove permission or Suppress. Existing scheduled live messages without permission return to review on restart. Messages already handed to a provider cannot be recalled. See [Resend policy](https://resend.com/legal/acceptable-use).

## Run it locally

Use Node.js 24.11 or newer from the 24.x line. On Windows, double-click **Start Relaydesk.cmd**. The launcher installs the pinned dependencies with npm if missing. Keep the terminal open to run the server. For the command line, open a terminal in the main Relaydesk folder and run the following commands. Use the app folder for all npm commands.

```sh
cd app
npm ci
npm test
npm start
```

Visit [Relaydesk](http://127.0.0.1:4173/) or [start the sample workspace](http://127.0.0.1:4173/#demo) in a signed-out browser. Use the exact host shown in the terminal. The server checks the browser origin. Press Ctrl+C to stop. An experimental SQLite warning on Node 24.11 is expected.

## Find published emails

Open **Email Finder** to check a business website, choose businesses from Lead Finder, or search pasted contact text. See [the Email Finder guide](Email%20Finder.md) for source details and limits.

Open **Email Verifier** to screen up to 50 addresses from a list, CSV, Prospects or either finder. It checks syntax, domain mail routes, disposable addresses and suppression without a Hunter key. See [the Email Verifier guide](Email%20Verifier.md) for results, limits and privacy.

In **Email Verifier → Mailbox confirmation**, the workspace owner can prepare a Gmail request for a consenting recipient and verify a signed reply. [Follow the mailbox confirmation guide](Mailbox%20Confirmation.md). This uses Gmail in the browser and leaves delivery settings unchanged.

## Find businesses

Open **Lead Finder** to search by city or Bengaluru locality, import a business list, research public contact details and add selected businesses to a campaign. Try Bangalore, Koramangala or 560034 with the included Karnataka map from 9 December 2026. Read [the Lead Finder guide](Lead%20Finder.md) for examples and service settings.

## Try the workflow

1. Choose **Explore sample workspace** to see fictional data. Signing out ends access to that sample. Choose **Create a workspace** to save your own work under an email and password. The server stores local application accounts. Workspace membership and account recovery options are described below.
2. Add prospects, or load **examples/example.csv** through **Prospects → Import CSV**. Use name, company and email or phone, with optional note, role, industry and timezone fields. An opening line can be inserted into a draft. Duplicates are skipped by normalized email. An invalid row rejects the batch. The importer accepts up to 1,000 rows per request within a 500,000 character request limit. Export CSV downloads contact and deal fields.
3. Set a default offer in **Settings**. In **Campaigns**, select new prospects and customize the three steps. Use {{first}}, {{company}}, {{opening}} and {{offer}}. The default follow-up delays are three and four days from the previous actual send. A campaign accepts up to 100 people, or ten for AI generation.
4. In **Outbox**, edit, reject or approve individual messages. An approved item waits at least 30 seconds. Select a scheduled item to return it to review before it is claimed. The worker checks every five seconds and starts at most one send per workspace per check. The daily cap counts the last 24 hours. The server must be running. The browser refreshes data periodically outside forms.
5. In simulation, choose **Inbox → Simulate reply**. Replies stop pending outreach for that person. Intent labels are English keyword heuristics. Review ambiguous replies manually. An opt-out suppresses the address. In **Pipeline**, change stages, record a deal amount in USD and add next steps. Use Calendar to offer appointment times or export a confirmed meeting as an .ics file.
6. Owners can generate an email-bound one-use code in **Settings** for a new member to enter during registration. Only the latest code is valid, for 24 hours. Each account belongs to one workspace. Members share contacts, campaigns, outbox and conversations. Owners control workspace settings, billing, team membership and live approvals. Removing a member deletes their local login and revokes sessions.

## What changed in version 2

- **Calendar** creates a private booking link for a particular prospect. Pick up to three future times in your local time zone. A guest can confirm one 30-minute slot without logging in. Confirmation prevents overlapping bookings within the workspace, updates the deal, cancels pending campaign steps and makes an .ics download available to both sides. The app does not check external calendar availability or send invites. Each link expires after seven days or its last slot. A new link replaces the old one. Localhost links only work on this machine.
- **Reports** shows unique reply rates by campaign and the most recent 300 workspace activities. These operational entries are not an immutable audit log.
- **Settings → Launch checklist** shows what is configured for the signed-in owner. It does not test third-party credentials. Sample workspaces intentionally hide live connections.
- **Settings → Sending schedule** supports same-day sending windows and weekdays. Campaigns use the contact’s IANA time zone or the workspace fallback. Direct replies are exempt. Company holds use case-insensitive exact company names, so confirm those names before enabling. A reply other than an away message or a recorded meeting can cancel pending campaigns for colleagues.
- **Settings → Prospect fit** assigns 35 points for a role match and 35 for a market match using comma-separated substrings, plus 20 for a valid email verdict and 10 for a saved opening. The campaign picker sorts by this score. This is a prioritization rule, not a prediction.
- **Account** supports password changes and revokes other sessions. Account mail runs separately from campaigns. Configure [account mail](Account-mail.md) with Resend or authenticated SMTP and turn on VERIFY_SIGNUPS to verify new email addresses. The sign-in screen then supports password reset. Codes expire in ten minutes and allow five attempts. Existing accounts are not retroactively verified. ALLOW_SIGNUPS=false restricts new registrations to invitations. ALLOW_DEMO=false hides and disables sample creation.

## OpenAI and Hunter on Windows

Use Start Relaydesk.cmd, open http://127.0.0.1:4173 and create a regular workspace. In Settings → API keys, choose Add OpenAI key and paste a newly issued project key into the masked field. Save it once. No workspace ID, JSON edit or restart is needed. Generate a draft using one test contact to check billing and model access. A saved key has not been tested automatically. Never paste keys into a chat.

Hunter is optional. Without a Hunter account, use the built-in finders and Email Verifier, add contacts manually or use Prospects → Import CSV. You can generate drafts and simulate replies. Live delivery remains off until explicitly configured and enabled. The workspace owner can add a Hunter key later in the same panel. Local keys authorize provider requests by members of that workspace. Removal in the app clears only the local copy. Revoke compromised keys at the provider.

The Windows launcher enables the local key editor on 127.0.0.1 when config/.env is missing or empty. For npm start or a customized config/.env, add LOCAL_KEY_SETUP=true to config/.env to enable the editor. Set it to false to disable the editor. Restart the server after editing the file. The default local model is gpt-5.4-mini. Each workspace’s settings are stored encrypted in data/local-providers.json with separate key material in data/.provider-key. Keep both private. Someone with access to the entire data folder can recover the keys. SQLite backups do not include these files. Explicit workspace entries in CONNECTIONS_FILE take precedence and disable the local editor for that workspace. No live delivery is enabled by the editor.

## Configure providers for server-managed workspaces

Everything here is optional. Stop the server and put the settings you need from **config/.env.example** into **config/.env**. Keep your existing settings. Relative paths for DATA_DIR, BACKUP_DIR and CONNECTIONS_FILE start at the main Relaydesk folder. Set CONNECTIONS_FILE to a private JSON file outside the source folder. Use **config/connections.example.json** for its shape. Replace the example key with the workspace ID shown in Settings. Add a separate entry for each workspace. Restart after changes. Anyone who controls this file controls the external accounts. Never share it or include it in a release.

- **AI** uses an OpenAI-compatible chat completions endpoint. Set aiKey, and optionally aiUrl and aiModel. Defaults are the OpenAI chat completions URL and gpt-5.4-mini. AI first drafts send selected names, company, note, record ID and offer to the configured provider. Reply suggestions send up to six recent messages plus name, company and default offer. AI output always goes through review.
- **Discovery** uses [Hunter Domain Search and Email Verifier](https://hunter.io/api-documentation/v2). Set hunterKey to enable Find contacts and Verify with Hunter. Search imports up to ten named contacts per domain. These actions may use credits.
- **Resend sending** is one option. For direct Gmail and Microsoft 365 sending, see [Mailbox setup](Mailbox-setup.md). Configure mailKey, a verified from address, verification set to mailbox or a Hunter key, and either a connected native inbox or a unique secret inboundToken of at least 32 characters for a custom bridge. Set live to true only when ready for a controlled test. Enabling delivery is separate from connecting an inbox. Add your postal address in Settings. Review each intended recipient, applicable permissions and provider rules. Only owners can approve a live item. For mailbox verification, the owner must confirm each recipient through a signed reply in the last 30 days. Hunter mode uses a valid Hunter verdict. The transport appends the postal address and an opt-out line. Live and simulated sequences are kept separate. An interrupted handoff becomes Uncertain. Check the provider before any manual resend.
- **Optional custom inbound** is for a trusted mailbox bridge. A native Gmail, Microsoft or Resend inbound webhook cannot be pointed here unmodified. The bridge must verify source authenticity, extract new plain text, remove quoted history and post JSON to /inbound with an Authorization header of Bearer followed by the workspace inboundToken. Send a stable unique message id, the plain sender address in from, and body. An example is `{"id":"external-123","from":"rowan@example.com","body":"Please send the details."}`. For a permanent bounce, send kind equal to bounce and use the failed recipient in from. Each token routes to one workspace. Only known contacts are accepted. Retries are deduplicated by id. Replies match by address, without native provider thread sync. Bridge-only setups need external monitoring. Choose one source for each reply to avoid duplicate ingestion.
- **Billing** uses server-wide STRIPE_SECRET, STRIPE_PRICE for one recurring plan and STRIPE_WEBHOOK_SECRET. Configure hosted checkout, the customer portal and signed customer.subscription.created, updated and deleted events for /stripe. Free workspaces can store 100 people and Pro workspaces 5,000. Billing is disabled until all three settings are present. Use Stripe test mode before accepting payments.

## Gmail or Microsoft 365

1. Configure your own OAuth web app with the exact callback ORIGIN/oauth/mailbox. For the local default this is http://127.0.0.1:4173/oauth/mailbox. Enable [Gmail read access](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/list) or [Microsoft Graph delegated mail access](https://learn.microsoft.com/en-us/graph/api/user-list-messages?view=graph-rest-1.0). Microsoft also requests User.Read and offline_access. Configure the appropriate consent screen and account eligibility.
2. Fill in GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET or MICROSOFT_CLIENT_ID and MICROSOFT_CLIENT_SECRET. Set MAILBOX_SECRET to 32 random bytes encoded as 64 hex digits. Generate it with Node using the command below. Keep the encryption key outside the database, and back it up separately.
3. Restart and use Settings → Mailbox as the owner. Connecting or disconnecting pauses the workspace and returns scheduled items to review. Resume in Outbox after checking the connection. Each workspace supports one native inbox. Disconnecting removes the local token. Revoke the grant with your provider separately if needed.
4. The server checks the Inbox roughly once a minute, starting from connection time. It records messages from known contact addresses in the shared workspace, including unrelated messages from those addresses. Use a dedicated mailbox. It does not backfill old mail, sync sent folders or import attachments. Read-only inbox connections use Resend for outbound mail when configured. Direct mailbox sending requires separate consent, a test and activation. When a native sync fails or is more than five minutes old, live sending waits. New arrivals between polls may not be processed before a send. Provider-side bounces require the bridge or a manual suppression. English keyword rules can miss opt-outs, so monitor replies.

    node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"

## Upgrading, backup and operation

Keep your previous folder intact. Stop its server before upgrading. Copy the entire previous data directory into a fresh extracted copy before first launch, and transfer any private configuration separately. Do not overwrite an active database. Version 2 migrates contacts, campaigns and messages to indexed rows in a transaction. From the app folder, use npm run backup to create an integrity-checked SQLite snapshot under data/backups or BACKUP_DIR. Store snapshots separately from the running machine. Restore into an empty data directory as relay.db while the server is stopped. Preserve the mailbox encryption key. Review outstanding messages before enabling live delivery on a restored copy.

Docker Compose uses its own named volume for data. To start it on the loopback address at port 4173, run the first command below from the app folder. To back up that installation, use the second command, then copy the snapshot out of the volume. Set CONNECTIONS_HOST_FILE in config/.env to the absolute host path of your private connections JSON for a managed deployment. The default mount uses config/connections.example.json. GET /health checks basic database connectivity.

```sh
docker compose --env-file ../config/.env -f deployment/compose.yaml up --build -d
docker compose --env-file ../config/.env -f deployment/compose.yaml exec relaydesk node scripts/backup.mjs
```

For an internet-facing installation, use your own persistent host, HTTPS reverse proxy and exact ORIGIN without a trailing slash. Set signup and demo controls deliberately. Protect secrets, apply per-client request limits at the proxy, monitor health and mailbox failures, and confirm retention and access requirements before accepting customers. The API and scheduler share a single Node process. Use one server replica per database. The scheduler selects due rows through an index and writes changed records, but the browser still receives full workspace data. Larger installations need pagination, separate workers and load testing before horizontal scaling. No public domain, hosting or live provider account is included.

## Verification

`npm test` runs twenty-seven suites with isolated temporary databases or mock provider responses. They cover offline Bengaluru business searches, provider failures, user separation, invite permissions, CSV import, DNS mail routing, signed mailbox replies, suppression in verification reports, scheduling, approval, interruption boundaries between simulated and live mail, opt-outs, provider handoff, webhook deduplication, billing signatures, trusted proxy address handling, backup retry and retention, free space checks, failure alerts and recovery. External traffic is stubbed in the provider tests. No real customer data, credentials, mail or charges are needed. Test ports must be free.

## Where the code lives

The app/frontend folder contains the browser interface. The app/tests folder contains the test suites. The app/scripts folder contains the database backup tool. The app/deployment folder holds Docker configuration.

The files in app/backend include server.mjs for HTTP, accounts, persistence and the worker, workflow.mjs for sequence and eligibility rules, billing.mjs for subscription handling, repository.mjs for storage and migration, mailbox.mjs for inbox sync, identity.mjs for account codes, operations.mjs for bookings and scoring, and local-keys.mjs for locally stored API keys.

For domain checks on opted-in addresses, see [Cold lead delivery](Cold%20lead%20delivery.md). A routable domain does not confirm an individual mailbox.



See [From trial to order](Quotations.md) for the quotation workflow and pilot review.

See [Sales assistant](Sales-assistant.md) for draft preparation, product matches and human review.

See [Daily sales automation](Automation.md) for saved searches, limits, review and restart behavior.
