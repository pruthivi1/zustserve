# Email Finder

Open **Email Finder** in the left sidebar. It works without a Hunter or OpenAI account. It looks for email addresses that appear on business pages or in text you supply. It does not generate guessed addresses, test mailboxes or send messages.

## Try it first

On an empty Email Finder page, choose **Try sample text**, then **Find emails**. The fictional sample includes three addresses from Cedar Studio. Select **Review** to see how a contact would be saved. Closing the review leaves Prospects unchanged.

## Search a website

1. Select **Website** and enter the company’s domain or a public contact page.
2. Optionally enter the company and a contact name. The name helps put possible matches first. Always check that the person and the address belong together.
3. Choose **Find emails**. Review the address, source page, and whether the domain matches. Select a source link to inspect the page.
4. Choose **Review**, confirm the company and contact name, then choose **Add to Prospects**. If you leave the name blank, Relaydesk uses Team. You can open the contact or start a campaign with it selected.

Website searches require a workspace owner with website research enabled. They use the same settings as Lead Finder. The desktop default allows checks on a local server. The hosted default keeps them off. See [Lead Finder](Lead%20Finder.md) for deployment settings.

## Use your Lead Finder list

In **Lead Finder**, select businesses with websites and choose **Find emails**. On the Email Finder page, review the selected businesses and click **Find emails** to start. You can also open the **Lead Finder** tab inside Email Finder and choose **Select missing emails**. Search up to six websites at a time.

Choose **Review** beside an address. **Use in Lead Finder** updates the selected business for later import. Replacing a previously selected address asks you to confirm and clears the previous personal opening. **Add to Prospects** creates a separate CRM contact. Saving a contact never automatically approves or sends email.

## Search text without visiting a website

Choose **Paste text**, paste a public business bio or contact section that you have permission to use, and click **Find emails**. The limit is 50,000 characters. Relaydesk processes this on its server. It stores the matched results and optional company and contact labels. The pasted text itself is not saved in the database.

## Review and export

- **Unverified** means Relaydesk found the address but has no deliverability verdict from this search. Confirm the identity separately, even when the name or domain matches.
- **In Prospects** lets you open an existing contact. **Suppressed** prevents adding an opted-out address again. CSV exports skip suppressed contacts.
- The results include up to 15 distinct addresses per business. Names, domain matches and business inbox types help order them. An address listed by multiple pages appears once, with source links.
- The five latest searches are shared across your workspace. Switch between them using the recent searches menu. Owners can remove an individual search. Removing a search leaves saved prospects and business rows intact.
- Website checks read the supplied HTTPS page and up to three linked pages from the same site, subject to site access rules, time and page-size limits. Sites that use JavaScript or restrict access may return partial results. Try the exact contact URL or use Paste text. An empty result does not mean a company has no email.
- **Export CSV** downloads the displayed search, including source information. Keep contact data private and use it only where you have permission.

Relaydesk still uses its existing verification and approval rules for live delivery. Finding an email does not change those rules. Source attribution for the adapted Scout and Google Maps Leads Scraper components is in [NOTICE.txt](../app/backend/finder/NOTICE.txt).