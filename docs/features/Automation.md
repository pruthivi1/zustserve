# Daily sales automation

## Try it in the demo

1. Open Lead Finder and choose Try a sample list. This loads three fictional businesses. If there is an existing list, use a fresh demo instead of replacing it.
2. Open Automation and choose Create schedule. Use Current Lead Finder list, minimum fit 0, five prospects, zero website checks and zero AI requests. Enter a short description of your offer.
3. Save the schedule. Select Run now & enable daily and confirm. Refresh to see results. This also enables future daily runs. Choose Pause to stop future runs.
4. Open Review draft. Check the buyer, fit evidence, subject and introduction. Edit the introduction and choose Add prospect and queue for review. Look in Outbox for one draft. Phone-only entries create a prospect without an email. Discard skips that business on future runs while its identifiers are retained.

## Set up a team schedule

Only the owner can set limits, enable automation and accept or discard results. Team members can view the queue. Each workspace has one daily schedule.

Choose a saved area search to repeat a Lead Finder search in a regular workspace. The current list option uses the shared list as it exists at run time, including team edits. Both sources leave the original list unchanged. The results are separate from your existing contacts. Check the target profile before enabling the schedule.

The server checks at startup and roughly once per minute. Times use India Standard Time. The server must be running. If started late, it can catch up for the current day. It does not replay missed days. Enabling after the scheduled time can start work immediately. Editing a schedule pauses it. Only one completed run is allowed per calendar day, including manual runs.

## Limits and data sharing

- Choose 1–10 new review items daily. The queue holds 50. Use a minimum buyer fit of 0–100. Existing prospects, pending duplicates, company holds, suppressed contacts and businesses marked Pass are skipped where matched. Screening uses business and address, map ID, email or phone. Different branches may share an address. Review possible matches. Discard history keeps the last 1,200 identifiers.
- Website checks are optional, up to six businesses per day. Access must be enabled on the server. A check can include a linked contact page. Unavailable sites may leave only existing listing data. Search providers may receive the area and business type. Demo workspaces never run external research.
- Introduction drafts use the saved offer and a local template. The AI allowance applies separately to current unanswered Inbox requests during a successful run. Set it to zero for no scheduled AI usage. A positive setting permits up to five requests per day. Each sends up to six messages for one buyer, related product names and the workspace offer to the configured provider. The cap counts requests, including interrupted attempts. It does not guarantee a currency limit or cover manual AI actions. Configure account spending limits with your provider.
- AI responses stay in Inbox for review. Prospect introductions enter Outbox only after acceptance. Live sending still requires the normal verification, permission and approval steps. Automation never enables live delivery.

## Daily review and recovery

Overview shows the queue count. Automation shows up to 14 completed runs with scanned businesses, skips, checks, AI suggestions and flagged requests. Review incomplete checks before relying on a result.

Pause stops new work. An external request already submitted may still incur a charge. Resume continues the saved run that day. Website and AI attempts are counted before dispatch to avoid repeating charges. A failed search pauses the schedule. Check that the source exists and has results, then resume. Three search attempts are allowed per day. Cancel keeps prepared items and closes the day. A restored database starts with automation and outbound delivery paused.

Automation and Outbox have separate pause controls. To stop scheduled mail too, pause Outbox. Run one server per SQLite database.
