# Zustserve pilot update

Review the privacy and terms pages against the actual business, provider contracts, backup retention and support process before publishing. Set SUPPORT_EMAIL to a monitored public inbox. Without it the support page directs users to their pilot contact.

## Release behaviour

- Set LAUNCH_DATE_IST to the agreed launch date (YYYY-MM-DD). The first 30 Indian calendar days qualify for 30 days per new workspace. Subsequent signups receive 14 days. TRIAL_DAYS sets the private pilot duration before launch or if no launch date is set. Existing workspaces retain their original dates. Accounts without a trial or payment history retain legacy access.
- The trial supports five users. Starter costs INR 199 for two users, Professional INR 499 for five, including the owner. After expiry, viewing, export and account safety controls remain available. Sales edits, invitations, bookings, new form enquiries and scheduled sends require active access. No automatic debit.
- Set UPI_ID to the verified merchant VPA and SUPPORT_EMAIL to a monitored address. Leave Stripe disabled for manual UPI. Test this in staging with synthetic references. Check the actual settled bank credit, amount, reference and workspace owner before approval. Never rely on screenshots.
- From the running app container with DATA_DIR set, run node scripts/approve-upi.mjs WORKSPACE_ID starter 199 or node scripts/approve-upi.mjs WORKSPACE_ID professional 499. Enter the 12-digit reference at the prompt. Type APPROVE only after matching all details. Only the VPS operator can activate service. Each approval adds 30 days beyond the current paid or trial end. Wait until expiry before switching plans. Check member count before accepting payment. Reconcile against the bank after database restores.
- New workspaces use INR for deal values. Existing workspaces with no currency metadata retain USD for deals. No existing values are converted. Jobs, orders and collections remain in INR.
- WhatsApp is disabled in production. Existing history is retained.
- Run a fresh area search with Contacts first to prioritize published emails, then phones, then websites within available map results. Nearest first is still available. A phone or email on a map is neither verified nor evidence of consent. A new search replaces the shared review list after confirmation. Saved prospects stay in place.

## Server update checklist

1. Record the current release and configuration. Take a verified database backup and check that an independent backup can be restored to a separate location. Preserve the data volume, mailbox encryption secret and private configuration. Do not copy a sample environment over the live one.
2. Use Node 24.11 or later in the 24.x series. In app run npm ci --ignore-scripts and npm run test:release. Verify the staging Compose job in GitHub Actions. Run npm run preflight:production with the production environment loaded privately. For production Compose, BACKUP_COPY_HOST_DIR must be an existing independent mount. Confirm separate backup status after a scheduled run.
3. Keep registration restricted. Add approved owner emails to PILOT_OWNERS. Confirm a new signup and password reset using an inbox you control. The account mail diagnostic is node scripts/check-account-mail.mjs --inbox with the environment loaded. This sends a test email.
4. In a new test workspace check the trial end date, INR deal entry, CSV preview, follow-up, quotation, won order, payment and export. Check existing account access separately. Confirm /health and /ready and inspect /support.
5. Keep simulation on while configuring mailbox OAuth or Resend, inbound reply sync, verification, postal address and recorded recipient permission. Use a controlled mailbox for a delivery and opt-out test before any customer outreach. AI and Stripe are optional. Test Stripe checkout, signed webhook and cancellation in test mode before using real keys. Production website research remains disabled under the private pilot policy.
6. If errors appear, stop writes and revert to the prior release with its private settings. Preserve any new records before considering a restore. Never overwrite the current database with a stale backup.
