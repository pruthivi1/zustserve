# Website enquiries and sales outcomes

## Start with a test enquiry

1. Restart Relaydesk and sign in as the workspace owner. In Settings, choose **Enable enquiry form**. The demo workspace cannot publish a form.
2. Open **Preview form**. Submit a test request with a name, company, request and either phone or email. The page confirms receipt. No automatic email or WhatsApp message goes out.
3. Refresh **Today** and expand **Enquiries**. Check the buyer and details before choosing **Create job** or **Dismiss**. A matching email or phone reuses the buyer. Conflicts and suppressed contacts block acceptance. Review the job before contacting anyone. An enquiry grants no marketing or WhatsApp permission.
4. Mark a job Won, open **Order**, and record the cumulative amount received and due dates. In **Reports → Sales outcomes**, check the source, salesperson and buyer. Expand the overdue list to open an order directly. Export INR CSV downloads the current grouping.

Only share the link after deploying Relaydesk with a public HTTPS ORIGIN matching the browser address. A local address works only on the host computer. Link a website button directly to the form. Anyone with the URL can submit. Apply per-client rate limits at your reverse proxy and monitor the queue. Relaydesk limits submissions per connection address and stops website and integration intake at 300 pending enquiries. Disable the link to revoke it. Enabling it again creates a new link. Restoring a backup disables old form links.

## Connect a server application

In the workspace entry of the server's CONNECTIONS_FILE, add an enquiryToken containing a unique random secret of at least 32 characters, separate from the inbound email token. Restart the server. Keep it out of browser code and logs. To revoke access remove it and restart.

Send POST /enquiries with Content-Type application/json and Authorization Bearer followed by a space and the token. Use HTTPS. Example body

```json
{
  "eventId": "shop-4821",
  "name": "Sample buyer",
  "company": "Example Tools",
  "title": "Quote for 20 inserts",
  "email": "buyer@example.org",
  "note": "Please confirm lead time."
}
```

Use a stable eventId of up to 100 letters, digits, dots, underscores, colons or hyphens. Send phone, email or both. Retry a failed delivery with the same ID. A successful request or replay returns HTTP 200 with {"ok":true}. Replays within a workspace and source are ignored even after review. New events appear as Integration. The token selects the workspace. The sender cannot grant consent, assign salespeople or override the source.

## Read the report

- Sales outcomes groups all jobs by job source (falling back to buyer source), campaign, current assignee or contact. Buyers are distinct contacts, even when company names match. Meetings count buyers with a meeting on file once per group, including scheduled meetings. A buyer can appear across groups. Pending leads and contacts without jobs are excluded.
- Quote rate uses all jobs in the group. One job with multiple sent revisions counts once. Win rate uses won plus lost jobs as the denominator. Open jobs do not lower that rate.
- Campaign attribution is an estimate. It uses the originating reply or first linked reply and requires an earlier campaign send to the same contact. The reply may reference the most recent campaign. Simulated sends are labeled. Unattributed jobs stay visible.
- Booked is the current value of won jobs in INR. Collected and balance use tracked orders only. An untracked order has unknown payment status. Monthly net collection sums changes in the recorded total, including downward corrections, using the browser's local calendar. This is a manual record, independent of bank transactions. Repeat buyers have two or more won jobs.
- The separate Booked orders period filter uses the win date. It does not filter Sales outcomes. USD pipeline values remain separate.
