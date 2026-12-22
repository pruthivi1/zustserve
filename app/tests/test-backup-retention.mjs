import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync, readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {fileURLToPath} from 'node:url';
import {day, fileStamp, retentionDays, snapshotName, compareFiles} from '../backend/snapshot-policy.mjs';
import {createSnapshot, retentionPlan, scheduledBackup} from '../scripts/scheduled-backup.mjs';
import {restore} from '../scripts/restore.mjs';

const dir = mkdtempSync(join(tmpdir(), 'relaydesk-retention-'));
const folder = join(dir, 'backups'), mirror = join(dir, 'copy');
mkdirSync(folder);
mkdirSync(mirror);
const db = new DatabaseSync(join(dir, 'relay.db'));
const today = Date.now() - 1000;
const ago = n => today - day * n;
const save = (n, days=0) => scheduledBackup(db, folder, null, days, ago(n));
const current = () => db.prepare('SELECT * FROM snapshot_status WHERE id=1').get();
const plan = (days=7) => retentionPlan(db, folder, days, today).map(row => row.filename);
const listed = () => readdirSync(folder).sort();
const preview = days => execFileSync(process.execPath,
  [fileURLToPath(new URL('../scripts/backup.mjs', import.meta.url)), '--preview', days],
  {env:{SystemRoot:process.env.SystemRoot, DATA_DIR:dir}, encoding:'utf8'});

try {
  for (const invalid of ['-1', '1', '6', '1.5', '30days', ' 7', '3651', '01', 'Infinity'])
    assert.throws(() => retentionDays(invalid), /BACKUP_RETENTION_DAYS/);
  for (const off of ['', undefined, '0', 0]) assert.equal(retentionDays(off), 0);
  assert.equal(retentionDays('3650'), 3650);
  const source = {isFile:()=>true, size:42, dev:1};
  const drive = {isDirectory:()=>true, dev:2};
  const copy = {...source, dev:2, mtimeMs:123};
  assert.equal(compareFiles(source, drive, copy), '42:123');
  for (const bad of [{dev:1}, {dev:3}, {size:41}, {isFile:()=>false}])
    assert.throws(() => compareFiles(source, drive, {...copy,...bad}));

  db.exec('CREATE TABLE spaces(id TEXT, data TEXT); CREATE TABLE messages(status TEXT, data TEXT)');
  const partial = join(folder, 'failed.db');
  assert.throws(() => createSnapshot(db, partial));
  assert(!existsSync(partial));
  for (const table of ['contacts','campaigns','users','sessions','invites','codes','booking_links','inbox_link'])
    db.exec('CREATE TABLE '+table+'(id TEXT)');
  db.exec('PRAGMA user_version=2; CREATE TABLE snapshot_status(id INTEGER PRIMARY KEY,stamp INTEGER,filename TEXT)');
  const manual = join(folder,'relay-manual.db');
  createSnapshot(db, manual);
  assert.throws(() => createSnapshot(db, manual), /EEXIST/);
  const legacy = join(folder, snapshotName(ago(50)));
  createSnapshot(db, legacy);
  const oldest = save(40);
  const changed = save(37);
  const damaged = readFileSync(join(folder, changed));
  damaged[0] ^= 1;
  writeFileSync(join(folder, changed), damaged);
  // Same size and recorded metadata, different bytes.
  db.prepare('UPDATE snapshot_inventory SET drilled=? WHERE filename=?').run(fileStamp(join(folder, changed)), changed);
  const second = save(31);
  assert.deepEqual(plan(), []);
  const third = save(20);
  assert.deepEqual(plan(), [oldest]);
  assert.deepEqual(plan(0), []);
  const before = listed();
  const result = preview('7');
  assert.match(result, /1 eligible local snapshots/);
  assert(result.includes(oldest));
  assert.deepEqual(listed(), before);
  assert.equal(current().filename, third);
  // The separate storage is unavailable. No new full copy every 15 minutes.
  const fail = time => assert.throws(() => scheduledBackup(db, folder, mirror, 7, time), /separate filesystem/);
  fail(ago(12));
  const pending = snapshotName(ago(12));
  fail(ago(12) + 900000);
  assert.deepEqual(listed(), [...before,pending].sort());
  assert.equal(current().filename, third);
  fail(ago(11));
  assert.equal(listed().length, before.length + 2);
  assert(existsSync(join(folder, oldest)));
  const retried = scheduledBackup(db, folder, null, 0, ago(11)+900000);
  assert.equal(retried, snapshotName(ago(11)));
  assert.equal(current().stamp, ago(11));
  assert.equal(listed().length, before.length + 2);
  const latest = save(0,7);
  assert.deepEqual(listed(), [snapshotName(ago(50)), 'relay-manual.db', changed, retried, latest].sort());
  assert.deepEqual(plan(), []);
  assert.equal(current().cleanup_failed, 0);
  assert.equal(current().filename, latest);
  assert(!listed().includes(second));
  const recovered = new DatabaseSync(restore(join(folder,latest), join(dir,'recovery')), {readOnly:true});
  try {
    for (const table of ['snapshot_status','snapshot_inventory'])
      assert.equal(recovered.prepare('SELECT count(*) n FROM '+table).get().n, 0);
  } finally { recovered.close(); }
  console.log('PASS backup retries, retention preview, protected files, verified cleanup and isolated restore');
} finally { db.close(); }
