import assert from 'node:assert/strict';
import {existsSync,mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {deployment} from '../backend/pilot.mjs';

const dir=mkdtempSync(join(tmpdir(),'relaydesk-production-'));
const env={SystemRoot:process.env.SystemRoot,DATA_DIR:dir,NODE_ENV:'production',
  CLIENT_PILOT:'true',ALLOW_SIGNUPS:'false',ALLOW_DEMO:'false',VERIFY_SIGNUPS:'true',
  AUTH_FROM:'accounts@fixture.org',AUTH_MAIL_KEY:'re_fixtureonly123456',
  ORIGIN:'https://sales.fixture.org',TRUSTED_PROXIES:'172.18.0.1',
  BACKUP_COPY_DIR:join(dir,'copy'),BACKUP_MIN_FREE_MIB:'2048',BACKUP_RETENTION_DAYS:'30'};
assert.deepEqual(deployment(env).issues,[]);
const smtp={...env,AUTH_MAIL_KEY:'',AUTH_MAIL_PROVIDER:'smtp',AUTH_SMTP_HOST:'smtp.fixture.org',
  AUTH_SMTP_USER:'fixture',AUTH_SMTP_PASS:'temporary-test-value'};
assert.deepEqual(deployment(smtp).issues,[]);
for(const override of [{AUTH_SMTP_HOST:''},{AUTH_SMTP_USER:''},{AUTH_SMTP_PASS:''},{AUTH_SMTP_PORT:'0'},{AUTH_MAIL_PROVIDER:'invalid'}])
  assert(deployment({...smtp,...override}).issues.length);
for(const override of [
  {CLIENT_PILOT:'false'},{ALLOW_SIGNUPS:'true'},{ALLOW_DEMO:'true'},{VERIFY_SIGNUPS:'false'},
  {AUTH_FROM:'bad'},{AUTH_MAIL_KEY:'mock'},{LOCAL_KEY_SETUP:'true'},{LEAD_RESEARCH:'true'},
  {ORIGIN:'http://sales.fixture.org'},{ORIGIN:'https://sales.example.com'},{ORIGIN:'https://127.0.0.2'},
  {TRUSTED_PROXIES:'0.0.0.0/0'},{TRUSTED_PROXIES:''},{BACKUP_COPY_DIR:''},
  {BACKUP_MIN_FREE_MIB:'0'},{BACKUP_RETENTION_DAYS:'0'}
]){
  const issues=deployment({...env,...override}).issues;
  assert(issues.length,JSON.stringify(override));
  assert(!issues.join(' ').includes(env.AUTH_MAIL_KEY));
}
const server=fileURLToPath(new URL('../backend/server.mjs',import.meta.url));
const result=spawnSync(process.execPath,[server],{env:{...env,CLIENT_PILOT:'false'},encoding:'utf8',timeout:30000});
assert.equal(result.status,1);
assert.match(result.stderr,/Production requires CLIENT_PILOT/);
assert(!existsSync(join(dir,'relay.db')));
console.log('PASS production settings and startup refusal before database creation');

