# Individual mailbox confirmation

**Email Verifier → Mailbox confirmation** lets a workspace owner request a single, agreed email reply and check the original message. You can use a signed-in Gmail account without a Hunter account, a Google app password or an API key.

## Confirm one mailbox

1. Open [Email Verifier](http://127.0.0.1:4173/#EmailVerifier) in a regular workspace. Select **Mailbox confirmation → New confirmation**. You can also start from a routable address in Domain checks or from an individual prospect.
2. Enter the Gmail address you want to send from and the recipient address. Confirm that you control the recipient mailbox or have permission to contact it. Select **Prepare request**. The last Gmail address you used becomes the default for future requests.
3. Select **Open Gmail draft**. In Chrome, check the Gmail account and recipient before you press **Send**. Use the Chrome profile signed in to the selected account. The app prepares the draft. Only a Send action in Gmail delivers it. This message is real even if campaigns are in simulation.
4. Ask the recipient to reply to that message. Their first line must match the exact confirmation line from the request, including the reference. They should leave the subject intact and omit attachments.
5. In the sender’s Gmail inbox, open the **incoming reply**. Use the three dots alongside that reply and select **Download message**. Save the original `.eml` file. [Gmail’s download instructions](https://support.google.com/mail/answer/9261412?hl=en) cover this step.
6. In Relaydesk, click **Verify reply** beside the pending check. Choose the original file and select **Verify reply**. Complete the check within 24 hours of preparing the request. A successful check shows **Confirmed** with a timestamp. **Details** shows the signing domain and sender.

Use a separate recipient mailbox. A Gmail alias of the selected sender does not qualify. Relaydesk requires a routable domain and excludes suppressed addresses, automated senders and known disposable domains. The workspace can hold up to ten active requests. Preparing a new request keeps up to forty recent completed or expired checks alongside active ones.

## How to interpret the result

- **Confirmed** records evidence that a matching signed reply came from the requested address at the time of the check. It does not establish a person’s identity, future delivery, subscription consent or permission to start an outreach campaign.
- **Pending** means a matching original reply has yet to pass the checks. It does not imply the message was sent. If nobody replies, let the request expire.
- **Expired** means the 24-hour verification window has closed. Start a new request only if the recipient still agrees.
- **Suppressed** takes priority over any earlier confirmation. These addresses are excluded from Email Verifier exports.

Domain scores stay separate. When you export a domain report, `signed_reply_confirmed_at` shows the timestamp of a matching saved confirmation, if one exists. In signed-reply mode, a successful check qualifies the exact address for live approval for 30 days. Removing or expiring the check returns scheduled messages that depend on it to review. Live delivery settings and owner approval remain required. This feature does not connect your Gmail inbox for unattended access or change campaign delivery.

## If the file is rejected

Use an original, unedited reply with a plain-text part, no attachments and a maximum file size of 320 KB. A screenshot, forwarded message or the original outgoing email cannot confirm a reply.

Relaydesk looks up the email provider’s public signing key and checks a [DKIM signature](https://www.rfc-editor.org/rfc/rfc6376.html). It requires an exact match between the signing domain and recipient domain, a signature covering the full body and the From, To and Subject headers, and a matching reply phrase. Some services sign using another domain or rewrite replies. Those messages can remain unconfirmed even when the mailbox is active. If DNS is temporarily unavailable, retry with the same file before the request expires.

## Privacy

Opening the Gmail draft shares the sender, recipient, subject and body with Gmail. The draft URL can appear in browser history. Relaydesk requests no Gmail password or ongoing Gmail access. The original reply is processed in memory on your Relaydesk server. It stores the two addresses, dates, request status, and, on success, the signing domain and a SHA-256 file fingerprint. A successful check consumes the unique reference. Workspace members can see the result. Only the owner can prepare, verify or remove a check.

Use **Details → Remove check** for a completed check, or **Verify reply → Remove check** to cancel a pending request. The Gmail conversation and the downloaded file stay under your control. Keep downloaded messages private.
