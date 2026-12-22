import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const base = 'http://127.0.0.1:43182',
  dir = mkdtempSync(join(tmpdir(), 'relaydesk-test-'));
const proc = spawn(process.execPath, [fileURLToPath(new URL('../backend/server.mjs', import.meta.url))], {
  env: { PORT: '43182', DATA_DIR: dir, SystemRoot: process.env.SystemRoot },
  stdio: ['ignore', 'pipe', 'inherit'],
});
function client() {
  let cookie = '',
    rev;
  return async (action, data = {}, error = false) => {
    let r = await fetch(base + '/api', {
      method: 'POST',
      headers: { origin: base, cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ action, rev, ...data }),
    });
    let s = await r.json();
    if (error) {
      assert(s.error);
      return;
    }
    assert.equal(s.error, undefined, s.error);
    if (r.headers.get('set-cookie')) cookie = r.headers.get('set-cookie').split(';')[0];
    rev = s.rev;
    return s;
  };
}
try {
  await once(proc.stdout, 'data');
  let a = client(),
    b = client(),
    c = client(),
    password = 'test-password-91';
  let s = await a('signup', { email: 'one@example.com', password });
  assert.equal(s.people.length, 0);
  const url=(await a('formEnable')).enquiryUrl;
  assert.match(await (await fetch(url)).text(),/Request a quote/);
  const submit=(origin=base)=>fetch(url,{method:'POST',headers:{origin},body:new URLSearchParams({
    name:'Web buyer',company:'Web',email:'buyer@example.org',eventId:'web1',title:'Parts'})});
  assert.equal((await submit('https://example.org')).status,400);
  assert.equal((await submit()).status,200);
  assert.equal((await submit()).status,200);
  const pending=(await a('state')).enquiries;
  assert.equal(pending.length,1);
  await a('dismissQuery',{query:pending[0].query});
  assert.equal((await submit()).status,200);
  assert.equal((await a('state')).enquiries.length,0);
  await a('formDisable');
  assert.equal((await submit()).status,404);
  let other = await b('signup', { email: 'two@example.com', password });
  assert.notEqual(other.id, s.id);
  s = await a('import', {
    csv: 'name,email,company\nAnna,anna@example.com,Test\nBob,bob@example.com,Test\nAnna,anna@example.com,Duplicate',
  });
  assert.equal(s.people.length, 2);
  let id = s.people[0].id;
  assert.equal((await b('state')).people.length, 0);
  await b('deal', { id, stage: 'Won' }, true);
  s = await a('campaign', { name: 'Pilot', ids: [id], offer: 'An example' });
  assert.equal(s.mail.length, 3);
  let m = s.mail[0];
  s = await a('review', { id: m.id, body: m.body, subject: m.subject, choice: 'Approve' });
  assert.equal(s.mail[0].status, 'Scheduled');
  s = await a('reply', { id, body: 'Unsubscribe please' });
  assert.equal(s.mail.filter((m) => m.status === 'Cancelled').length, 3);
  assert(s.people[0].blocked);
  await a('answer', { id, body: 'Test' }, true);
  let invite = (await a('invite')).invite;
  let member = await c('signup', { email: 'three@example.com', password, invite });
  assert(!member.owner);
  await c('formEnable',{},true);
  assert.equal(member.id, s.id);
  await c('settings', { name: 'Other' }, true);
  await c('invite', {}, true);
  await c('deal', { id: s.people[1].id, stage: 'Meeting', value: 300 });
  await a('pause', {}, true);
  assert.equal((await a('state')).people[1].value, 300);
  await a('logout');
  assert.equal((await a('state')).auth, false);
  assert.equal((await a('login', { email: 'one@example.com', password })).id, s.id);
  const before=await a('state');
  const preview=await a('previewContacts',{csv:'name,phone,company\nNew,9999999999,Team'});
  assert.equal(preview.count,1);
  const after=await a('state');
  assert.equal(after.rev,before.rev);
  assert.equal(after.people.length,before.people.length);
  const phoneRows = await a('import',{csv:'name,company,phone\nRia,Tools,+91 9876543210\nRia,Tools,9876543210\nSam,Tools,9876543211'});
  assert.equal(phoneRows.people.filter(p=>!p.email).length,2);
  const pid=phoneRows.people[0].id;
  await a('campaign',{ids:[pid],name:'Test',offer:'No email'},true);
  const job={pid,title:'Insert',stage:'Enquiry',assignee:'one@example.com',next:'Call',due:'2027-01-03'};
  await a('saveJob',{...job,assignee:'two@example.com'},true);
  await a('saveJob',{...job,due:'2027-02-30'},true);
  const first=(await a('saveJob',job)).jobs[0];
  await a('saveJob',{...job,title:'Drill'});
  await a('saveJob',{...job,id:first.id,stage:'Quote sent'},true);
  const quoted=await a('saveJob',{...job,id:first.id,stage:'Quote sent',amount:'123.45',ref:'Q2',completed:'yes',next:'Confirm'});
  assert.equal(quoted.jobs.length,2);
  assert(quoted.jobs[1].history[0].completedAt);
  assert.equal((await b('state')).jobs,undefined);
  await b('saveJob',{...job,id:first.id},true);
  const won=await a('saveJob',{...job,id:first.id,stage:'Won',amount:'123.45'});
  assert.equal(won.jobs[1].due,'');
  assert.equal((await a('state')).jobs[1].history[0].ref,'Q2');
  console.log('PASS phone import, job assignment, dates, quotes, isolation and completion history');

  let demo = await client()('demo');
  assert(demo.demo && !demo.live && demo.people.length === 72);
  console.log(
    'PASS accounts, isolation, CSV, deduplication, campaign, approval, suppression, team, version checks, persistence, simulation',
  );
} finally {
  proc.kill();
}
