import {lstatSync, statSync} from 'node:fs';
import {join} from 'node:path';

export const day = 86400000;
export const snapshotName = stamp =>
  'relay-auto-' + new Date(stamp).toISOString().replace(/[:.]/g, '-') + '.db';

export function retentionDays(value) {
  if (value == null || value === '' || value === '0' || value === 0) return 0;
  if (!/^[1-9]\d{0,3}$/.test(value) || +value < 7 || +value > 3650)
    throw Error('Set BACKUP_RETENTION_DAYS to 0 (disabled) or a whole number from 7 to 3650');
  return +value;
}

export function configureSnapshots(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS snapshot_status(id INTEGER PRIMARY KEY, stamp INTEGER, filename TEXT);
    CREATE TABLE IF NOT EXISTS snapshot_inventory(
      folder TEXT, filename TEXT, stamp INTEGER, drilled TEXT, digest TEXT, complete INTEGER,
      PRIMARY KEY(folder,filename)
    )`);
  const columns = db.prepare('PRAGMA table_info(snapshot_status)').all();
  for (const name of ['drilled', 'digest', 'remote', 'cleanup_failed']) {
    if (!columns.some(c => c.name === name))
      db.exec('ALTER TABLE snapshot_status ADD COLUMN ' + name + (name === 'cleanup_failed' ? ' INTEGER' : ' TEXT'));
  }
}

export function fileStamp(path) {
  const file = lstatSync(path);
  if (!file.isFile()) throw Error('Expected a regular snapshot file');
  return file.size + ':' + file.mtimeMs;
}

export function verifiedStamp(folder, row) {
  if (!row?.drilled || !Number.isSafeInteger(row.stamp) || row.stamp <= 0 || row.stamp > Date.now() ||
      !/^relay-auto-\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z\.db$/.test(row.filename)) return null;
  try {
    if (fileStamp(join(folder, row.filename)) === row.drilled) return row.stamp;
  } catch {}
  return null;
}

export function copyStamp(local, destination, filename) {
  return compareFiles(lstatSync(local), statSync(destination), lstatSync(join(destination, filename)));
}

export function compareFiles(source, folder, target) {
  if (!folder.isDirectory() || !source.isFile() || !target.isFile() || source.dev === folder.dev ||
      target.dev !== folder.dev || source.size !== target.size)
    throw Error('Expected a matching copy on a separate filesystem');
  return target.size + ':' + target.mtimeMs;
}
