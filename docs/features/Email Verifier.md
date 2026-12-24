# Email Verifier

Use Email Verifier to catch typos and screen business addresses in Relaydesk. It works without Hunter, OpenAI or a paid API. Domain checks send no email. For an individual mailbox, the separate [Mailbox confirmation workflow](Mailbox%20Confirmation.md) prepares a Gmail draft that you send and checks the signed reply.

## First check

1. If Relaydesk is running, press Ctrl+C in its server window. Open **Start Relaydesk.cmd** in your Relaydesk folder.
2. Sign in to a regular workspace and open [Email Verifier](http://127.0.0.1:4173/#EmailVerifier) in the sidebar. The sample workspace keeps external lookups off.
3. Choose **Try an example** or paste email addresses, separated by commas, semicolons or new lines. Check up to 50 entries at a time, including duplicates.
4. Select **Verify emails**. Review the result and reason for each address. **Routable** says the domain has a published mail route. It cannot confirm that the mailbox exists or that a particular person owns it.
5. Select a result type to filter the report. **Export CSV** downloads only the filtered rows and excludes suppressed contacts. Choose **All** to export every eligible row.

## Other ways to start

- In **Upload CSV**, select a UTF-8 CSV of up to 200 KB. Include a column headed `email`, `emails` or `email address`. Other columns are ignored. Blank entries are skipped.
- In **Prospects**, choose **Verify emails**, search by email or company, select contacts and run the check. For one person, open the contact and choose **Check email**.
- In **Email Finder**, select an existing search and choose **Verify emails**. For one new match, choose **Review** then **Check this email**. Verifying a match does not add it to Prospects.
- In **Lead Finder**, select businesses with an email address and choose **Verify emails**. Businesses with no address are skipped. If a selection exceeds 50, check the remaining entries separately.

## Understanding the result

| Result | Evidence points | What to do |
| --- | --- | --- |
| Routable | 80 | A published mail exchanger resolves to a public IP address. Confirm the recipient separately. |
| Review | 50 | No explicit MX record. A public domain address exists, so check the address with the business. |
| Review | 20 or blank | An automated sender or an unusual address format needs manual review. |
| Disposable | 20 | The domain or its parent appears on the local disposable email list. Look for a permanent contact. |
| Invalid | 0 | Check for typing errors, a missing domain, a domain that declines mail, or a missing delivery route. |
| Unknown | Blank | DNS was inconclusive. Retry later or use a smaller batch. |
| Suppressed | 0 | Relaydesk has a suppression for this address. Keep it out of outreach. |

The maximum is 80. These points describe the evidence available to Relaydesk. They are not delivery probabilities. A shared inbox label is a guess based on names such as `info` or `support`. The domain checker cannot detect catch-all mailboxes, establish ownership, grant consent or guarantee delivery. It leaves Hunter's verdict unchanged. Live delivery can use a signed mailbox reply instead of Hunter. Delivery settings and owner approval are still required.

## Storage and privacy

- The app groups addresses case-insensitively and normalizes international domain names. It keeps plus tags and dots. Quoted or international mailbox names may need manual review.
- DNS lookups use the server's configured resolver and include domain names and mail server names only. Local screening works without DNS. Network failures may produce **Unknown**.
- Your workspace shares its three most recent reports, including the submitted addresses or malformed entries. Paste only addresses. The server parses uploaded CSV data and stores the checked entries, without storing the original file or unrelated columns.
- Matching existing prospects retain their latest check and timestamp. A workspace owner can choose **Remove** on a report. This keeps the separate prospect records and their latest checks.
- Email Verifier rechecks current suppressions before CSV download. A CSV downloaded earlier cannot be updated automatically. Keep exported lists private.

## Technical references

Mail routing follows [RFC 5321, section 5.1](https://www.rfc-editor.org/rfc/rfc5321.html#section-5.1) for domains without explicit MX records and [RFC 7505](https://www.rfc-editor.org/rfc/rfc7505.html) for explicit refusal of mail. Relaydesk checks up to three advertised mail hosts per domain. If an untested host could change the result, the check stays inconclusive.

The bundled [disposable email domain list](https://github.com/disposable-email-domains/disposable-email-domains/tree/c08bf2d289b45ef756e28f47f25d0b4ebc0dffe4) is a CC0 snapshot. The list may miss new domains or flag a legitimate one. It does not update automatically. Its source files are `app/backend/verifier/disposable.txt` and `app/backend/verifier/LICENSE.txt`.
