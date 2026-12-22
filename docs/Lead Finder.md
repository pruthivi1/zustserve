# Lead Finder

Open **Lead Finder** in the left sidebar of a regular Relaydesk workspace. Use **Try a sample list** to see three fictional businesses before starting a search.

## Find businesses

1. Choose **Dentists** and type **Bangalore**. **Bengaluru**, **BLR** and **ಬೆಂಗಳೂರು** use the same city center. For a neighborhood, try **Koramangala**, **Indiranagar**, **HSR Layout** or **Whitefield**. Selected Bengaluru PIN codes such as **560034** and **560066** also work. For other cities, choose the suggestion with the right state. You can also enter coordinates such as `17.384, 78.456`.
2. Choose **5 km** and **25** results, then select **Find businesses**. You can search within 1 to 20 km for up to 100 businesses. A custom tag such as `shop=furniture` can find categories outside the menu.
3. Check **View search center** and each business’s map link. Distances are straight lines from the selected point. PIN centers are estimates from mapped addresses. A radius can cross neighborhood boundaries. For more local results, choose a smaller radius or enter coordinates. **Near** indicates an approximate nearby place when the map lacks neighborhood details.

The desktop app includes a [Karnataka map extract](https://download.openstreetmap.fr/extracts/asia/india/) dated 9 December 2026. Standard Karnataka searches run locally without an API key. The snapshot contains selected named businesses and places. It does not update automatically. Some entries, websites, phone numbers and emails may be missing or out of date. Verify details before outreach. Opening a map link or checking a website requires internet access.

Each workspace has one shared review list. Members see the same results. A successful new search or file import replaces that list after confirmation. Your saved prospects stay in place. A failed or empty search preserves the previous list.

### Search by name

Select a category and location, choose **Search by name** and enter a keyword such as **Dental**. With the default configuration, Karnataka searches use the local map. Online name searches send the name, area and category to [Photon](https://github.com/komoot/photon) and return up to ten matches. Use **Review** to add a known website.

The desktop app limits the shared public Photon service to one new lookup per minute and ten per day per running process. This allowance also covers backup searches. Local map searches use no Photon requests.

## Import businesses or start with one website

Select **Import businesses** and choose a UTF-8 CSV. Try **examples/finder-sample.csv** for a fictional four-row export, including one duplicate. The importer understands the 43-column export from [Google Maps Leads Scraper](https://github.com/userisaziz/google-maps-leads-scraper) and simple lists with company, email, industry, website, phone, address and optional contact name. Only import data you have permission to use.

The file limit is 400 KB and 1,000 input rows. Split large exports into files of at most 100 businesses, removing large review and image columns first. The review list keeps up to 100 unique businesses. Rows with no company name are skipped. Businesses without email addresses remain available for research. If a row lists multiple emails, use **Review** to select one. Check the name and address together.

Choose **Add business** to save an individual business and website. A business name is enough to begin.

## Rank businesses against a buyer profile

The owner can select **Set buyer profile** and enter up to 12 comma-separated industry or product phrases and 12 additional buying signals. Try CNC machining with the fictional Relaydesk-Buyer-Sample.csv file. Importing replaces the shared list after confirmation. Select **Highest buyer fit** to see ten companies scoring 80, ten scoring 40 and ten scoring zero.

The local score awards 40 points for a target phrase in the industry, description or research text, 20 each for up to two signals, and 20 for one or more possible decision makers. The built-in signals cover expansion, procurement and hiring. This is a ranking aid. A mention may be old or irrelevant. A low score can mean missing evidence.

Open the score to inspect excerpts and sources. For manual research, open Review, paste up to 5,000 characters of public company text and save. A source labelled Pasted text is supplied by a user. Website dates are retrieval dates. Limited English patterns identify role and name pairs such as Procurement Manager: Anita Rao. Check the source and select Use name if correct. Verify the email belongs to that person separately. The observed address format requires two distinct published examples with the same domain and separator. No address is generated.

Choose Shortlist, Pass or Reset to record a shared decision. Filter the list to review shortlisted companies before adding them to Prospects. The imported contact keeps a snapshot of the evidence. Editing a target profile recalculates the review list and clears AI scores tied to the previous profile. The per-business AI budget is a planning estimate supplied by the owner. Relaydesk multiplies it by the selected count. Actual charges vary.

Use **Save search** for up to 12 shared area searches. Selecting a saved search restores the category, location, radius and result count. Check these settings before selecting Find businesses. Searches never run automatically.

## Research and select

- **Check websites** visits the public HTTPS websites of up to six selected businesses, plus up to one linked contact or team page per business. It records published contact details, descriptions and up to 5,000 characters per page for the shared review list. It skips restricted sites. Pages requiring JavaScript may return no details. This sends requests from the Relaydesk server. Only a workspace owner can run it.
- **AI score** is optional. It requires a configured OpenAI key and scores up to ten businesses at a time against your offer. It shares the selected businesses' names, industries, descriptions, your target markets, desired signals and offer with the configured AI provider. Charges may apply. The score is a suggestion. Open **Review** to inspect the reasoning and optionally choose **Use suggested opening**. AI scoring is separate from the rule-based fit displayed in Prospects.
- **Review** lets you correct contact details and save a personal opening. A blank contact name defaults to “Team” in Prospects. Editing a review row leaves previously saved contacts unchanged.
- **Add to Prospects** skips duplicate emails, existing suppressed addresses and businesses missing both a usable phone and email. Plan limits still apply. The app keeps the website, phone, business address, source and description. Choose **Create campaign** to preselect the eligible new prospects. Generated drafts wait in Outbox for review.

An extracted address is unverified. Live sending requires explicit email opt-in and the configured recipient check, delivery configuration, a postal address and owner approval. Clearing the list does not delete prospects. Sample workspaces allow CSV and manual input. External calls are disabled there.

## Hosting and attribution

Location suggestions run locally. For locations outside the snapshot, category searches send coordinates, category, radius and a result limit to the Private.coffee Overpass service, then VK Maps if needed. Successful results are cached for 15 minutes. On the default desktop configuration, if both are unavailable for an Indian city, Relaydesk tries Photon for up to ten nearby results. Photon results are cached for one hour. Shared services may be unavailable or have incomplete coverage. You can still import a CSV.

For a dedicated category search provider, set `LEAD_OVERPASS_URL` in config/.env to an HTTPS interpreter that accepts GET with a data parameter. Set `LEAD_PHOTON_URL` to a dedicated name search endpoint including /api/. These settings override the corresponding local lookup. Public Photon is disabled on hosted servers and when a dedicated endpoint is configured. Restart Relaydesk after changes.

Research uses public IPv4 addresses over HTTPS, checks site permissions from robots.txt and follows only limited redirects on the same site. To turn this off, set `LEAD_RESEARCH=false`. The desktop default enables it for local owners. A non-loopback server or Docker Compose defaults to disabled. Set `LEAD_RESEARCH=true` only after setting up network isolation, outbound access controls and appropriate usage limits for hosting. Restart the server after changing settings.

Business search data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under the [ODbL](https://opendatacommons.org/licenses/odbl/1-0/). Indian aliases, place names and coordinates also use [GeoNames cities15000 and India data](https://www.geonames.org/export/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Website extraction and contact filtering adapt MIT-licensed code by Abdul Aziz. See [NOTICE.txt](../app/backend/finder/NOTICE.txt) for the original license, source revision and changes. Relaydesk does not run the repository's Google Maps browser automation.
