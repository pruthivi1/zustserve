# Assistant access, playbooks and team mentions

The new features are optional. Restart Relaydesk to load the updated server and refresh any open browser tabs. Use a signed-in workspace. No connector runs by default.

## Team workflow

1. In Settings, the owner can edit the internal next step for each of seven request types. For example, change Quote request to “Check grade, dimensions and quantity with the buyer.” Clear the field and save to restore the default. Playbooks affect the Inbox guidance for open requests. They do not change customer messages, classifications or review restrictions.
2. Open a buyer conversation in Inbox and choose **@ Mention teammate**. Pick a current teammate and add a short internal note. This requires at least two workspace users. Save or finish any reply first.
3. The sender and recipient see the note under **Team mentions** in Inbox. Refresh if necessary. The recipient opens the conversation, follows up, then selects **Done** to clear the note for both users. Removing a member removes their pending mentions. No email, SMS or external notification is generated.

## Connect an assistant

1. In **Settings → Assistant access**, choose **Connect assistant**. Start with summary-only access. Choose suggestions only if you want the assistant to propose questions for human review.
2. Save the displayed key immediately in a secret store. Relaydesk shows it once. Never put it in a prompt, repository or shared configuration. There is one active workspace key, valid for 30 days.
3. Configure an MCP client that supports local stdio servers. Set the executable to Node.js 24 or later and supply the absolute path to the bridge script as its single argument. On this installation the path is `E:/Relaydesk/app/scripts/relaydesk-mcp.mjs`. The script needs no extra packages.
4. Supply two environment variables to the bridge process using your client's secure configuration. Set `RELAYDESK_ORIGIN` to the exact server origin without a trailing slash, as shown in the key dialog. Use HTTPS for remote servers. Set `RELAYDESK_KEY` to the stored secret. Restart the MCP client.
5. Ask the assistant to use `relaydesk_summary` to report outstanding requests by category, requests waiting at least 24 hours and the count requiring human review. The 24-hour count uses elapsed time including weekends. The bridge returns anonymous references for up to 25 eligible routine requests. It excludes raw messages, contact details, private notes and payment records.
6. With suggestion access, ask it to use `relaydesk_suggest` with a current reference and a short clarifying question such as “Which material and dimensions do you need?” The question must end in a question mark. Filters reject figures, links and common commitment terms. Check all wording manually. Sensitive requests and requests that already have an AI suggestion are excluded.
7. In Inbox, open **Connector draft**, inspect the buyer conversation, choose **Use draft**, edit and select **Queue for review**. Only a signed-in human can do that. Live approval remains with the workspace owner in Outbox. The connector cannot send, approve, change settings, export records or run paid searches. Your MCP client may independently incur provider charges.

## Operations

Refresh Settings to review the last 50 authenticated connector requests. Reports activity also records key issuance, revocation, playbook updates and accepted suggestions. Revoke access immediately if a key is lost. Revocation blocks new calls and leaves existing suggestions available for human review. Restoring a backup clears the grant. Reconnect with a fresh key after recovery.

The bridge implements the MCP 2025-06-18 stdio tools interface. A 401 response means the key is invalid, revoked or expired. A 403 response may mean summary-only access, invalid wording or a stale request. Refresh the summary before retrying. The server limits connector traffic to 60 requests per minute per connection address.
