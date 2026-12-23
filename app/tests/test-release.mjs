import assert from 'node:assert/strict';
import {spawn, spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';

const dir = mkdtempSync(join(tmpdir(), 'relay-release-'));
const origin = 'http://127.0.0.1:43597';
const env = {SystemRoot: process.env.SystemRoot, PORT:'43597', DATA_DIR:dir};
const script = name => fileURLToPath(new URL('../' + name + '.mjs', import.meta.url));
const server = spawn(process.execPath, [script('backend/server')], {env, stdio:['ignore','pipe','inherit']});
const stopped = once(server, 'exit');
const account = {email:'owner@example.org', name:'Release fixture', password:'local-fixture-pass'};
async function send(action, data = {}, cookie = '') {
  const response = await fetch(origin + '/api', {
    method:'POST', headers:{origin, cookie, 'content-type':'application/json'},
    body:JSON.stringify({action, ...data}), signal:AbortSignal.timeout(15000)
  });
  return {status:response.status, headers:response.headers, state:await response.json()};
}
try {
  await Promise.race([once(server.stdout,'data'),stopped.then(()=>{throw Error('Startup failed')})]);
  const attempts = await Promise.all([send('signup',account), send('signup',account)]);
  assert.deepEqual(attempts.map(r=>r.status).sort(), [200,400]);
  const session = attempts.find(r=>r.status===200);
  assert.equal(session.headers.get('x-frame-options'),'DENY');
  const cookie = session.headers.get('set-cookie').split(';')[0];
  const change = {rev:session.state.rev, current:account.password, password:'replacement-local-pass'};
  const changes = await Promise.all([send('changePassword',change,cookie),send('changePassword',change,cookie)]);
  assert.deepEqual(changes.map(r=>r.status).sort(),[200,400]);
  const login = {...account,password:change.password};
  const results = await Promise.all([send('login',login),send('login',login),send('state',{},cookie)]);
  assert(results.every(r=>r.state.auth));
  const check = spawnSync(process.execPath,[script('scripts/preflight'),'--production'],{env,encoding:'utf8'});
  assert.equal(check.status,1);
  assert.match(check.stderr,/requires NODE_ENV=production/);
  assert.match(check.stderr,/Scheduled backups have not been initialized/);
  console.log('PASS concurrent registration and password changes, concurrent sign-in and reads, production preflight refusal');
} finally {
  server.kill();
  const [code] = await stopped;
  if (process.platform !== 'win32') assert.equal(code,0);
  const db = new DatabaseSync(join(dir,'relay.db'),{readOnly:true});
  try {
    assert.equal(db.prepare('SELECT count(*) n FROM spaces').get().n,1);
  } finally {
    db.close();
    rmSync(dir,{recursive:true,force:true});
  }
}
