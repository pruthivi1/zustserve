# Workspace deletion

## For workspace owners

1. Open **Settings → Account access**. Download **Export business records** if you need a copy. The export contains private information and covers selected records. See [Business export](Business-export.md).
2. Select **Request workspace deletion**, check the workspace name, type `DELETE` and enter your current password. This pauses the scheduled email queue and sales automation for everyone in the workspace. Existing sessions, inbound connections, website forms and team access remain active. Changes made during review are also subject to deletion.
3. Contact your operator privately with the workspace ID and request reference shown in Settings. Relaydesk does not send a support notification or automatically cancel billing. Never provide your password. The operator can complete deletion starting 24 hours after the request and before seven days have elapsed.
4. Select **Cancel deletion request** while the server is still available to withdraw the request. An expired request must also be cancelled before you can start again. Review scheduled messages and automation before restarting either. They stay paused after cancellation.

Final deletion removes the entire workspace and every member account from the active Relaydesk database. Individual teammate removal is separate. Completed deletion cannot be undone from Settings.

## For the operator

Use the same application release, private configuration, database path and connections file as the running server. Run commands in the app directory. Use the exact ID and reference from the verified owner. Do not put a password or provider secret in a command.

1. Verify the requester through the customer's established support channel. Check that they intend to close the whole workspace. Review applicable record retention commitments, data holds, outstanding payments and export needs. Schedule a maintenance window for all tenants on this server. The owner can cancel until shutdown.
2. Preview the request and record counts without changing records.

```sh
npm run workspace:delete -- WORKSPACE_ID
```

3. Reconcile pending or uncertain sends and billing directly with the providers. Resolve paid subscriptions and allow billing events to update Relaydesk. Remove the owner's entry from `PILOT_OWNERS` if future registration should be disabled. Retire public intake routes, webhook credentials, mailbox grants and external API keys for this workspace. Provider-side data needs separate handling.
4. Stop the application and all workers using this database. Ensure the correct `DATA_DIR` and `CONNECTIONS_FILE` are still in effect for the maintenance process. Remove only this workspace's entry from the managed connections file and, if present, the encrypted map in `DATA_DIR/local-providers.json`. Keep shared keys and other workspace entries intact. Re-run the preview. Resolve all blockers and verify the workspace ID, timing and counts with the owner request.
5. Complete deletion only for the confirmed request. Replace both placeholders.

```sh
npm run workspace:delete -- WORKSPACE_ID --confirm REQUEST_REFERENCE
```

The command requires exclusive database access and a current request. It rejects an active paid flag, configured provider entries, active delivery or automation, and sends in progress. It removes the workspace, team accounts, sessions, verification codes, invitations, guest bookings, mailbox grants, connector activity, contacts, campaigns and messages in one transaction. The workspace record includes jobs, quotes, orders, payment history, enquiries, finder data, assistant activity and automation. An error before commit rolls back database changes. External provider and file changes are separate.

6. Keep the completion receipt with workspace ID and time in a restricted log outside the database. Restart Relaydesk, check readiness and verify another workspace can sign in. Confirm completion to the requester through the agreed support channel.

## Backup and recovery limits

This process does not erase older snapshots, external services, downloaded files, system logs or every physical storage copy. Follow the agreed retention schedule and [backup guide](Backup-copy.md). Never remove a shared backup solely to close one workspace.

Restoring an earlier snapshot can bring back a deleted workspace. The restore tool clears pending deletion authorizations. Before exposing a restored database, compare workspace IDs against the separate completion log. Keep the restore isolated if any deleted workspace is present. Use a newer clean snapshot or complete a separately authorized reconciliation before cutover. Never rely on a restored deletion request as current permission.
