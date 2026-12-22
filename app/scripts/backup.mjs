import {DatabaseSync} from 'node:sqlite';
import {existsSync, mkdirSync} from 'node:fs';
import {resolve, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {retentionDays} from '../backend/snapshot-policy.mjs';
import {scheduledBackup, createSnapshot, retentionPlan} from './scheduled-backup.mjs';

process.chdir(fileURLToPath(new URL('../../', import.meta.url)));
process.umask(0o077);
const env = process.env;
const dir = resolve(env.DATA_DIR || 'data');
const folder = resolve(env.BACKUP_DIR || join(dir, 'backups'));
const source = join(dir, 'relay.db');
const scheduled = process.argv.includes('--scheduled');
const preview = process.argv.includes('--preview');
if (!existsSync(source)) throw Error('Relaydesk database is missing');
if (!preview) mkdirSync(folder, {recursive:true, mode:0o700});
const db = new DatabaseSync(source, {readOnly:preview || !scheduled});
try {
  db.exec('PRAGMA busy_timeout=4000');
  if (preview) {
    const days = retentionDays(process.argv[process.argv.indexOf('--preview') + 1] ?? env.BACKUP_RETENTION_DAYS);
    const rows = retentionPlan(db, folder, days);
    console.log(days ? 'Preview only. Local retention in days = ' + days : 'Local retention is disabled.');
    for (const row of rows) console.log(row.filename);
    console.log(rows.length + ' eligible local snapshots. No files changed.');
  } else if (scheduled) {
    const days = retentionDays(env.BACKUP_RETENTION_DAYS);
    console.log(scheduledBackup(db, folder, env.BACKUP_COPY_DIR, days));
  } else {
    const path = join(folder, 'relay-' + new Date().toISOString().replace(/[:.]/g, '-') + '.db');
    createSnapshot(db, path);
    console.log('Verified snapshot saved at ' + path);
  }
} finally {
  db.close();
}
