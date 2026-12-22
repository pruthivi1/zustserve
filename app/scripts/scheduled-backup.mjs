import {closeSync, existsSync, openSync, realpathSync, unlinkSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {copyVerifiedSnapshot, digest} from './offsite-copy.mjs';
import {drill} from './restore.mjs';
import {configureSnapshots, copyStamp, day, fileStamp, retentionDays, snapshotName, verifiedStamp} from '../backend/snapshot-policy.mjs';

const folderId = folder => createHash('sha256').update(realpathSync(folder)).digest('hex');

function matches(folder, row) {
  if (!verifiedStamp(folder, row) || snapshotName(row.stamp) !== row.filename) return false;
  return digest(join(folder, row.filename)) === row.digest;
}

// Only consider successful local drills catalogued by this database in this directory.
// Never enumerate or adopt files from an existing backup directory.
export function retentionPlan(db, folder, days, now = Date.now()) {
  days = retentionDays(days);
  const files = [];
  if (!days || !db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='snapshot_inventory'").get())
    return files;
  const active = db.prepare('SELECT filename FROM snapshot_status WHERE id=1').get();
  if (!active) return files;
  const rows = db.prepare('SELECT * FROM snapshot_inventory WHERE folder=? ORDER BY stamp DESC').all(folderId(folder));
  let protectedCount = 0;
  for (const row of rows) {
    const expired = row.stamp < now - days * day;
    if (!expired && (!row.complete || protectedCount >= 2)) continue;
    if (!matches(folder, row)) continue;
    if (row.complete && protectedCount < 2) {
      protectedCount++;
      continue;
    }
    if (expired && row.filename !== active.filename) files.push(row);
  }
  return protectedCount >= 2 ? files : [];
}

function prune(db, folder, days, now) {
  for (const row of retentionPlan(db, folder, days, now)) {
    // Recheck identity just before unlinking. A modified file is left for the operator.
    if (!matches(folder, row)) continue;
    unlinkSync(join(folder, row.filename));
    db.prepare('DELETE FROM snapshot_inventory WHERE folder=? AND filename=?').run(row.folder, row.filename);
  }
}

export function createSnapshot(db, path) {
  // Reserve the output exclusively. A failed drill must not accumulate partial copies.
  closeSync(openSync(path, 'wx', 0o600));
  try {
    db.prepare('VACUUM INTO ?').run(path);
    // The drill validates both the original and an isolated restored copy.
    drill(path);
  } catch (error) {
    unlinkSync(path);
    throw error;
  }
}

export function scheduledBackup(db, folder, destination, days, now = Date.now()) {
  days = retentionDays(days);
  configureSnapshots(db);
  const key = folderId(folder);
  let row = db.prepare(`SELECT * FROM snapshot_inventory
    WHERE folder=? AND complete=0 AND stamp>? AND stamp<=? ORDER BY stamp DESC LIMIT 1`)
    .get(key, now - day, now);
  if (!row || !matches(folder, row)) {
    const filename = snapshotName(now);
    const path = join(folder, filename);
    createSnapshot(db, path);
    row = {filename, stamp:now, drilled:fileStamp(path), digest:digest(path)};
    db.prepare(`INSERT INTO snapshot_inventory(folder,filename,stamp,drilled,digest,complete)
      VALUES(?,?,?,?,?,0)`).run(key, filename, now, row.drilled, row.digest);
  }
  const path = join(folder, row.filename);
  let remote = null;
  if (destination) {
    const target = join(destination, row.filename);
    if (existsSync(target)) {
      // A prior copy may have finished just before a process interruption.
      copyStamp(path, destination, row.filename);
      if (digest(target) !== row.digest) throw Error('Existing copy differs from the verified snapshot');
      drill(target);
    } else {
      copyVerifiedSnapshot(path, destination);
    }
    remote = copyStamp(path, destination, row.filename);
  }
  if (!matches(folder, row)) throw Error('Local snapshot changed during backup');

  // Publish the original creation time, even if the copy took multiple attempts.
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('UPDATE snapshot_inventory SET complete=1 WHERE folder=? AND filename=?').run(key, row.filename);
    db.prepare(`INSERT OR REPLACE INTO snapshot_status(id,stamp,filename,drilled,digest,remote,cleanup_failed)
      VALUES(1,?,?,?,?,?,?)`).run(row.stamp, row.filename, row.drilled, row.digest, remote, days ? 1 : 0);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  if (days) {
    prune(db, folder, days, now);
    db.prepare('UPDATE snapshot_status SET cleanup_failed=0 WHERE id=1 AND filename=?').run(row.filename);
  }
  return row.filename;
}
