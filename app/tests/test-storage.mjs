import assert from 'node:assert/strict';
import {once} from 'node:events';
import {spawn} from 'node:child_process';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {minimumSpace, checkSpace} from '../backend/storage-check.mjs';

assert.equal(minimumSpace(''), 0);
for (const value of ['-1','1.25','4G','NaN','1000000000']) assert.throws(() => minimumSpace(value));
const measure = async path => ({bsize:4096n, bavail:path === 'remote' ? 255n : 256n});
assert.equal(await checkSpace(['data','backups'], 1, measure), 'ok');
assert.equal(await checkSpace(['data','backups','remote'], 1, measure), 'low');
assert.equal(await checkSpace(['data'], 1, async () => {throw Error();}), 'unknown');
assert.equal(await checkSpace(['data'], 0, async () => {throw Error();}), 'off');

const dir = mkdtempSync(join(tmpdir(), 'relaydesk-storage-'));
const server = fileURLToPath(new URL('../backend/server.mjs', import.meta.url));
const origin = 'http://127.0.0.1:43588';
async function exercise(minimum, expected, action) {
  const proc = spawn(process.execPath,[server],{
    env:{SystemRoot:process.env.SystemRoot, PORT:'43588', DATA_DIR:dir, AUTO_BACKUP:'true',
      BACKUP_RETENTION_DAYS:'30', BACKUP_MIN_FREE_MIB:minimum},
    stdio:['ignore','pipe','inherit']
  });
  try {
    await Promise.race([once(proc.stdout,'data'),once(proc,'exit').then(() => {throw Error('Startup failed');})]);
    let cookie = '', backup;
    for (let i=0; i<100; i++) {
      const result = await fetch(origin+'/api', {method:'POST', headers:{origin, cookie, 'content-type':'application/json'},
        body:JSON.stringify(cookie ? {action:'state'} : {action,email:'owner@example.org',password:'temporary-password'})});
      if (!cookie) cookie = result.headers.get('set-cookie').split(';')[0];
      backup = (await result.json()).pilotStatus.backup;
      if (backup.last && !backup.busy && backup.storage === expected) break;
      await new Promise(resolve=>setTimeout(resolve,100));
    }
    assert(backup.last);
    assert.equal(backup.storage,expected);
    assert.equal(backup.retentionDays,30);
    assert.equal((await fetch(origin+'/health')).status,200);
    const ready = await fetch(origin+'/ready');
    assert.equal(ready.status, expected==='low' ? 503 : 200);
    assert.deepEqual(await ready.json(), {ok:expected==='ok'});
    return backup.last;
  } finally {
    if (proc.exitCode == null && proc.signalCode == null) {
      const stopped = once(proc,'exit');
      proc.kill();
      await stopped;
    }
  }
}
const first = await exercise('999999999','low','signup');
assert.equal(await exercise('1','ok','login'), first);
console.log('PASS storage threshold warning, readiness failure, restart and recovery with existing snapshot');
