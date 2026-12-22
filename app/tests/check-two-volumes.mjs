// Optional integration check. Supply a writable test location on another volume.
import assert from 'node:assert/strict';
import {spawn, spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempSync, statSync, readFileSync, readdirSync, writeFileSync, unlinkSync, rmdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {restore} from '../scripts/restore.mjs';

if (!process.argv[2]) throw Error('Supply a separate private test volume path');
const target = resolve(process.argv[2]);
assert.notEqual(statSync(target).dev, statSync(tmpdir()).dev, 'Choose a different volume from the temporary directory');
const dir = mkdtempSync(join(tmpdir(),'relaydesk-volume-'));
const destination = mkdtempSync(join(target,'relaydesk-copy-test-'));
const script = file => fileURLToPath(new URL('../'+file+'.mjs',import.meta.url));
const env = {
  SystemRoot:process.env.SystemRoot, PORT:'43589', DATA_DIR:dir, BACKUP_COPY_DIR:destination,
  NODE_ENV:'production', TRUSTED_PROXIES:'127.0.0.1',
  CLIENT_PILOT:'true', ORIGIN:'https://sales.fixture.org', VERIFY_SIGNUPS:'true',
  AUTH_FROM:'test@fixture.org', AUTH_MAIL_KEY:'re_fixtureonly123456', ALLOW_DEMO:'false', ALLOW_SIGNUPS:'false',
  BACKUP_MIN_FREE_MIB:'1', BACKUP_RETENTION_DAYS:'30'
};
const server = spawn(process.execPath,[script('backend/server')],{env,stdio:['ignore','pipe','inherit']});
async function waitFor(status) {
  for (let i=0; i<90; i++) {
    const response = await fetch('http://127.0.0.1:43589/ready');
    if (response.status === status) return;
    await new Promise(resolve => setTimeout(resolve,500));
  }
  assert.fail('Expected readiness status '+status);
}
const preflight = () => spawnSync(process.execPath,[script('scripts/preflight')],{env,encoding:'utf8'});
let file;
try {
  await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Startup failed');})]);
  await waitFor(200);
  const names = readdirSync(destination);
  assert.equal(names.length,1);
  assert.match(names[0],/^relay-auto-[0-9TZ-]+\.db$/);
  file = join(destination,names[0]);
  const bytes = readFileSync(file);
  assert.deepEqual(bytes,readFileSync(join(dir,'backups',names[0])));
  assert.equal(preflight().status,0);
  restore(file,join(dir,'restored'));
  console.log('PASS real cross-volume copy, byte comparison, restore and preflight');
  bytes[0] ^= 1;
  writeFileSync(file,bytes);
  const check = preflight();
  assert.equal(check.status,1);
  assert.match(check.stderr,/Missing or invalid copy/);
  await waitFor(503);
  assert.equal((await fetch('http://127.0.0.1:43589/health')).status,200);
  console.log('PASS same-length damage to isolated copy fails preflight and background readiness');
} finally {
  if (server.exitCode == null && server.signalCode == null) {
    const stopped = once(server,'exit');
    server.kill();
    await stopped;
  }
  if (file) unlinkSync(file);
  rmdirSync(destination);
}
