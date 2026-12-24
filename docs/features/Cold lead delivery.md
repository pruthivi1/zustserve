# Domain checks and live delivery

Use domain checks only for opted-in recipients. In Prospects, the workspace owner must record explicit sales email permission before live approval. Resend prohibits unsolicited outreach.

## Set up delivery

Follow the Gmail and Resend setup in [Sending without Hunter](Hunter-free%20delivery.md). In Settings, save a postal address. Connect and sync the reply inbox, configure a Resend sender, then enable live delivery when ready. Saving the sender alone leaves simulation on. A Resend account, verified sending domain and key are still required.

In Settings, under Delivery and Recipient verification, choose **Enable domain checks** and confirm that a routable domain does not prove the individual mailbox exists. You can switch back to signed replies in the same panel. Changing verification mode returns scheduled messages to review.

## Check prospects and approve messages

1. Import or add your prospects.
2. Open **Email Verifier**, choose **Prospects**, select the contacts and run **Verify emails**.
3. Review each result. A **Routable** result means a public mail server is published for the domain. It does not establish that the individual mailbox exists, belongs to the named person or accepts your message.
4. Create a campaign and open each message in **Outbox**. The workspace owner can approve a live send when the exact address has a Routable result less than seven days old. Each message needs its own approval.
5. Check replies and suppress opt-outs. Set up bounce handling as described in the Hunter-free delivery guide. Check the delivery provider before retrying a failed or uncertain handoff.

The verifier checks syntax, public DNS mail routing and its local disposable-domain list. It does not probe individual mailboxes using SMTP or detect catch-all domains. Invalid, disposable, unknown and inconclusive results cannot be approved in this mode. Verify again when a result expires or the email address changes. The send worker checks the address, result, mode and suppression again before sending. A changed check or mode returns the message to review.

Results are not a guarantee of delivery. The app does not establish permission to contact an individual. Send only appropriate outreach and follow the applicable requirements for your audience and provider.
