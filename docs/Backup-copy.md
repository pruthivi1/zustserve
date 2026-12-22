# Backup copies and local retention

The workspace owner can see the last verified snapshot, separate copy setting, local cleanup period and free space status under **Settings → Account access → Refresh**. The operator manages these settings on the server. They apply to the entire database, including every workspace. Scheduled backups run in private pilot mode or when `AUTO_BACKUP=true`.

## Separate storage

Mount a private off-host filesystem before starting Relaydesk. Give the application user permission to write files and temporary recovery directories there. Keep the primary database and its local snapshots on local persistent storage. Configure `BACKUP_COPY_DIR` as the mounted directory. With Docker Compose, set `BACKUP_COPY_HOST_DIR` to the absolute mount path on the host and use both `deployment/compose.yaml` and `deployment/compose-backup-copy.yaml`.

The scheduled job creates a local SQLite snapshot, then restores and checks a temporary copy. When a separate destination is configured, it copies the snapshot without overwriting existing files, flushes the file, compares SHA-256 digests and runs another restore drill there. The destination must be on a different filesystem from the local snapshot. Check the actual mount location independently. A device number cannot prove the destination is off-host.

A copy failure makes `/ready` unhealthy. The scheduler retries every 15 minutes. It reuses the verified local file for up to 24 hours from creation if the file still matches its recorded digest. It can verify an identical copy left by a previous interruption. A conflicting file is preserved for investigation. During a prolonged outage Relaydesk keeps creating daily local snapshots. Cleanup waits for a successful run. Allow space for those snapshots as well as temporary recovery copies.

The server checks copy metadata in the background every 30 seconds. Missing or altered files fail the check, and cached results expire after 90 seconds. Run `npm run preflight` in the app directory to compare the latest local and remote contents and check database integrity. The background check only looks at file metadata. After upgrading an existing installation with a separate destination, allow the first scheduled copy to finish before checking readiness.

## Preview and enable local cleanup

Automatic cleanup is **off by default**. Before enabling it, agree a retention period with clients, verify separate storage and restore a sample on another host. Keep one server process per database. Protect the backup directory from other writers.

1. Run `npm run backup:plan -- 30` from the app directory. This read-only preview lists local snapshots eligible today for an example 30-day policy. The list can change after the next successful snapshot.
2. Set `BACKUP_RETENTION_DAYS` in the server configuration to a whole number from 7 to 3650 and restart. Use 0 to disable future cleanup. Run `npm run backup:plan` to preview the configured value.
3. After the next scheduled backup, check readiness, the local file list and recovery. A cleanup failure marks readiness unhealthy. Check free space and file permissions. Relaydesk tries cleanup again after the next successful scheduled backup.

Only locally recorded scheduled snapshots older than the configured period qualify. The job keeps at least two completed snapshots that still match their recorded checksums, plus the current snapshot. It can remove expired local files left by failed copy attempts after a later successful run. It skips manual snapshots, unregistered files including snapshots from earlier versions, symbolic links, changed files and separate copies. Restoring through `npm run restore` clears the inventory so a recovered instance cannot prune the old installation's backups.

Set the separate storage provider's retention independently. Protect snapshots as sensitive client data. Store and test recovery of account, encryption and provider secrets separately. See [Client pilot](Client-pilot.md) for the recovery steps.

## Free space and alerts

Set `BACKUP_MIN_FREE_MIB` to a positive whole number in MiB to monitor the data, local backup and configured copy volumes. Zero disables this check. Choose a threshold that leaves room for the next snapshot, the temporary restore, normal database growth and enough time to respond. When scheduled backups are enabled, checks run every 30 seconds. Low, unreadable or stale results make `/ready` unhealthy. The application continues serving requests and attempting backups.

Use [Monitoring and incident response](Monitoring.md) to configure independent checks. For a two-volume staging exercise with an empty test database, run `node tests/check-two-volumes.mjs /absolute/private/test-directory` from the app directory. Use a writable scratch location on a different filesystem from the system temporary directory. The test creates a temporary copy, restores it, damages the test copy, and checks both preflight and readiness. Run a separate off-host recovery drill with client-representative test data before launch.
