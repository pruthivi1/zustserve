# Sending without Hunter

Relaydesk can use a signed reply to verify a recipient for live delivery. The check confirms a response from that exact mailbox at the time of the check. It does not establish identity, consent for marketing, or guarantee delivery. The recipient must agree to the confirmation request.

1. In Google Cloud enable Gmail API, choose User data, and create an OAuth client of type Web application. Add the exact redirect URI http://127.0.0.1:4173/oauth/mailbox. Add your Google account as a test user if your OAuth app is in testing. Download the client JSON. Keep it private.
2. Run **app/scripts/Set up Gmail.cmd**, paste the downloaded JSON path, and restart Relaydesk. The helper checks the redirect URI and adds settings to config/.env without replacing a different existing client or mailbox encryption key.
3. Open Settings → Mailbox → Connect Gmail and authorize read access. The connected inbox imports new messages from saved prospects, so consider using a dedicated mailbox. Connection pauses sending. Resume in Outbox when ready.
4. Create a Resend account, verify your sending domain there and generate an API key. In Relaydesk Settings → Delivery choose Set up Resend. Enter your verified sender address and the key. Saving keeps simulation on and does not test the key.
5. Save your business postal address in Settings. Once the inbox is connected and synced, choose Enable live delivery and acknowledge the confirmation. Resume the workspace in Outbox if paused.
6. In Email Verifier → Mailbox confirmation, prepare a check for a recipient who agrees, send the request in Gmail and upload the original signed reply. See [Mailbox Confirmation](Mailbox%20Confirmation.md). The signed reply counts for 30 days.
7. Create a campaign, review the address and content, and approve each live message as the owner. Relaydesk checks the same signed proof again at send time. Removing the proof returns scheduled messages that depend on it to review.

Email Verifier domain results do not prove an individual mailbox exists. The signed reply must pass the DKIM checks, and some legitimate services cannot pass them. If the recipient cannot confirm, live sending remains unavailable for that address in this mode.

Resend sends outgoing mail. Gmail reads replies and supplies the Reply-To address. Native inbox sync can take about a minute, so check replies and suppress opt-outs promptly. Provider-side bounces need the configured inbound bridge or manual suppression. A live handoff may fail or be uncertain. Check Resend before resending.

For hosted deployments set verification to mailbox in the workspace connection file. Existing managed configurations retain Hunter mode unless explicitly changed. Keep credentials private. Live delivery is off by default.
