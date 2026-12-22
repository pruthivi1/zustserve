# Send a reply through Gmail or Microsoft 365

In the sample workspace, every approval is a simulation. On a real workspace, Queue for review saves a draft. It does not send the email. The owner must approve live mail in Outbox.

## Set up a dedicated mailbox

1. Follow the [OAuth configuration steps](README.md#gmail-or-microsoft-365) for the callback, application credentials and mailbox secret. Allow Gmail read access plus gmail.send or Microsoft delegated Mail.Read, Mail.Send, User.Read and offline_access. Restart the server after configuration changes. Keep credentials out of chat and release packages.
2. Save the business postal address in Settings. Disable live Resend delivery before switching. Existing read-only connections remain read-only until the owner chooses Connect for sending and consents. The workspace supports one connected inbox. Connecting pauses delivery and returns scheduled items to review.
3. In Settings → Mailbox, choose the sending connection for your provider. Select the intended mailbox and check its address after sync. Messages from known contacts can appear in the shared workspace, including unrelated conversations.
4. Select Send test to myself. This sends one real setup email only to the connected address. Check receipt independently. If missing, check spam, Sent and provider permissions before retrying.
5. Confirm receipt and select Enable live sending. Sending stays paused until the owner resumes it in Outbox. Check the displayed sender, recipient verification and sales email opt-in. Without configured verification credentials the default for native sending is signed reply verification.
6. For a controlled first reply, use a consenting test contact with a verified address and recorded opt-in. Have them email the connected mailbox after connection. Open Inbox, write a response, queue it, check the draft in Outbox and approve live sending. Resume when ready. Keep the server running. Confirm one copy arrived and inspect threading in both accounts.

## What the status means

- Awaiting approval means a draft is saved. Scheduled means the worker still needs to check permissions, timing, daily limits and sync. The earliest handoff is 30 seconds after approval.
- Simulated messages never leave the workspace. Provider accepted means the provider accepted the submission. Check the recipient mailbox to confirm receipt.
- For Failed, review permissions, sender and recipient before preparing a replacement. For Uncertain, check the provider first. An owner can record confirmed acceptance or rejection for a live direct reply in Outbox. This never resends it. Leave the outcome uncertain if evidence is inconclusive.
- Disabling native sending pauses delivery and returns scheduled mail to review. Disconnect to remove the local token. Revoke provider access separately.

Replies use the latest incoming message for this contact. A supported message reference from the same connection allows threading. Older imports or changed subjects may start a separate conversation. See [Gmail sending](https://developers.google.com/workspace/gmail/api/guides/sending), [Gmail threads](https://developers.google.com/workspace/gmail/api/guides/threads) and [Microsoft Graph sending](https://learn.microsoft.com/en-us/graph/api/user-sendmail?view=graph-rest-1.0).
