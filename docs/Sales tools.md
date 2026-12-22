# Relaydesk sales tools

Restart Relaydesk after updating. The existing USD pipeline, email campaigns and bookings remain separate from Today jobs. These features use existing workspace storage. Backups must include the database and any private configuration separately.

## Orders and repeat business

1. In Today, open a job. Choose Won and enter the final INR amount. Optionally set a repeat order reminder date.
2. Overview counts due and overdue reminders in the local calendar. Today lists all future and due reminders for active contacts. Edit the original job to reschedule or clear a date.
3. Start repeat job creates a separate enquiry due today, assigned to the same person. The app clears the original reminder and keeps the original sale. No email or WhatsApp message is sent.
4. Reports shows current Won jobs, grouped by source, for all time or this calendar month. It uses the current job amount and the date the job became Won. Editing a won job preserves that date. For older records the initial fallback is the last saved time. Reopening a job removes it from booked totals. This is an operational view, not a payment or tax ledger. Buyer count uses contact IDs.

## IndiaMART

A local workspace owner can save the seller CRM pull key under Settings → API keys. On managed installations add indiaKey to the workspace entry in CONNECTIONS_FILE and restart. Keep the entire entry private. Managed entries take precedence over all locally stored keys for that workspace. Include every integration you want to retain.

In Today, choose Pull enquiries. Each click requests the last seven Indian calendar dates, including today. The running server enforces five minutes between pulls per key. There is no automatic sync. Pull regularly to avoid gaps. See the [IndiaMART CRM pull guide](https://help.indiamart.com/knowledge-base/lms-crm-integration-v2/).

Only owners see the pending queue. Review the buyer and query before choosing Create job or Dismiss. Every resolved query ID stays deduplicated, including dismissed entries. The app skips incomplete entries and blocks suppressed or conflicting matches. It reuses matching contacts without overwriting their fields. Multiple enquiries can create separate jobs. Each begins with an action due today in India and is assigned to the owner. An enquiry does not grant marketing permission.

## Sales assistant

Connect OpenAI in Settings. In an open job, enter a short note and choose Suggest next action. This sends the note to the configured AI provider and may incur charges. Omit sensitive details. Review the draft and choose whether to use the suggested action. Set the date, check the owner and save manually. Suggestions never send or schedule a message.

## WhatsApp Business

An owner records channel-specific permission from the prospect record, including how and when the buyer agreed. Use an international phone number including country code, preferably with +. Ten-digit mobile numbers beginning with 6 to 9 are treated as Indian numbers. Verify the displayed destination before proceeding. Use Remove WhatsApp permission for a channel withdrawal, or Suppress for a general opt-out.

After consent, choose WhatsApp draft on a prospect, enter a message and check permission. Opening the resulting link shares the number and text with WhatsApp, even during email simulation. Verify the account and recipient before sending in WhatsApp Business. Avoid sensitive data in draft links because URLs can appear in browser history. Relaydesk does not send through the Cloud API, monitor manual sends or track their delivery. Follow the [WhatsApp Business policy](https://business.whatsapp.com/policy).

### Optional inbound webhook

For an administrator-managed workspace configure waPhoneId (the Meta phone number ID as a digit string), waAppSecret (Meta app secret), and waVerifyToken (a distinct random verification token at least 32 characters long) in its CONNECTIONS_FILE entry. Use a dedicated phone number per workspace and a dedicated Meta app callback for each endpoint. Preserve all other keys in this entry. Restart and configure the HTTPS callback /whatsapp/YOUR_PHONE_NUMBER_ID and the matching verify token in Meta. Subscribe to messages. A local loopback address alone cannot receive public callbacks. Avoid logging query strings, payloads or secrets at the proxy.

Signed incoming text for known numbers appears under Inbox. A matching reply stops pending email sequences. Recognised opt-outs such as STOP suppress the contact across the workspace and clear WhatsApp permission. Ambiguous shared numbers are skipped except for opt-outs, which block every matching record. Review messages manually because keyword matching can miss withdrawals. Unsupported message types, attachments, status events and unknown senders are ignored. Received text is visible to workspace members and remains in workspace storage and backups. Review retention and access before connecting production accounts.

## Testing

From app, run npm test. Provider tests use a disposable workspace, synthetic keys, mocked HTTP and signed local webhook requests. A passing test cannot establish that real accounts are authorised. Confirm with a consenting test buyer before enabling any live use.
