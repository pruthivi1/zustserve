import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { withinWindow } from '../backend/operations.mjs';
import { repository } from '../backend/repository.mjs';

const legacy = new DatabaseSync(':memory:');
legacy.exec('CREATE TABLE spaces(id TEXT PRIMARY KEY,data TEXT)');
const previous = {
  rev: 3,
  name: 'Before',
  people: [{ id: 't1' }, { id: 't2' }],
  campaigns: [{ id: 'c1' }],
  mail: [{ id: 'm1', status: 'Scheduled', due: 25 }],
};
legacy.prepare('INSERT INTO spaces VALUES(?,?)').run('old', JSON.stringify(previous));
const repo = repository(legacy, assert);
assert.deepEqual(repo.load('old'), previous);
assert.deepEqual(repo.dueSpaces(24), []);
assert.equal(repo.dueSpaces(25)[0].id, 'old');
const first = repo.load('old'),
  other = repo.load('old');
first.name = 'Updated';
repo.save('old', first);
assert.throws(() => repo.save('old', other));
assert.equal(repository(legacy, assert).load('old').name, 'Updated');
legacy.close();
const schedule = {
  hours: { enabled: true, zone: 'UTC', weekdays: true, start: '09:00', end: '17:00' },
};
assert(!withinWindow(schedule, {}, Date.parse('2026-12-15T04:00:00Z')));
assert(withinWindow(schedule, { timezone: 'Asia/Kolkata' }, Date.parse('2026-12-15T04:00:00Z')));
assert(!withinWindow(schedule, {}, Date.parse('2026-12-19T11:00:00Z')));
const base = 'http://127.0.0.1:43184';
const dir = mkdtempSync(join(tmpdir(), 'relaydesk-features-'));
const fixture = join(dir, 'providers.mjs');
writeFileSync(
  fixture,
  `
import {writeFileSync,existsSync} from 'node:fs'
import {join} from 'node:path'
const dir=process.env.DATA_DIR
globalThis.fetch=async (url,opts)=>{
 const u=new URL(url)
 const send=Response.json.bind(Response)
 if(u.hostname==='api.resend.com'){
  writeFileSync(join(dir,'code'),JSON.parse(opts.body).text.match(/[0-9]{8}/)[0])
  return send({id:'ok'})
 }
 if(u.pathname.endsWith('/token')){
  if(existsSync(join(dir,'fail')))return new Response('',{status:503})
  return send({access_token:'fixture-access',refresh_token:'fixture-refresh'})
 }
 if(opts.headers.Authorization!=='Bearer fixture-access')throw Error('Token missing')
 if(u.pathname.endsWith('/messages/send')||u.pathname.endsWith('/sendMail')){
  const gmail=u.hostname==='gmail.googleapis.com'
  const msg=gmail?JSON.parse(opts.body):{raw:opts.body}
  const text=Buffer.from(msg.raw,'base64url').toString()
  const {appendFileSync}=await import('node:fs')
  appendFileSync(join(dir,'submissions'),JSON.stringify({text,thread:msg.threadId})+'\\n')
  if(text.includes('Fixture outage'))return new Response(null,{status:503})
  if(text.includes('Fixture rejection'))return new Response(null,{status:403})
  return gmail?send({id:'accepted'}):new Response(null,{status:202})
 }
 if(u.pathname.endsWith('/profile'))return send({emailAddress:'user@example.com'})
 if(u.hostname==='gmail.googleapis.com'){
  if(u.pathname.endsWith('/messages'))return send({messages:[{id:existsSync(join(dir,'newMail'))?'g2':'g1'}]})
  return send({threadId:'discussion',internalDate:Date.now(),payload:{mimeType:'text/plain',body:{data:Buffer.from('Can I see pricing?').toString('base64url')},headers:[{name:'From',value:'Pat <pat@example.com>'},{name:'Subject',value:'Rates'},{name:'Message-ID',value:'<question@example.com>'}]}})
 }
 if(u.hostname==='graph.microsoft.com'){
  if(u.pathname.endsWith('/me'))return send({mail:'operator@example.com'})
  return send({value:[{id:'ms1',subject:'Rates',internetMessageId:'<question@example.com>',from:{emailAddress:{address:'pat@example.com'}},receivedDateTime:new Date().toISOString(),body:{content:'Thanks for the demo.'}}]})
 }
 throw Error('Unexpected network request')
}
`,
);
const env = {
  DATA_DIR: dir,
  SystemRoot: process.env.SystemRoot,
  PORT: '43184',
  AUTH_MAIL_KEY: 'stub',
  AUTH_FROM: 'test@example.org',
  VERIFY_SIGNUPS: 'true',
  MAILBOX_SECRET: 'ad'.repeat(32),
  GOOGLE_CLIENT_ID: 'google',
  GOOGLE_CLIENT_SECRET: 'test',
  MICROSOFT_CLIENT_ID: 'ms',
  MICROSOFT_CLIENT_SECRET: 'test',
};
const proc = spawn(process.execPath, ['--import', pathToFileURL(fixture).href, fileURLToPath(new URL('../backend/server.mjs', import.meta.url))], {
  env,
  stdio: ['ignore', 'pipe', 'inherit'],
});
let cookie = '',
  rev;
async function api(action, args = {}, fail = false) {
  const r = await fetch(base + '/api', {
    method: 'POST',
    headers: { origin: base, cookie, 'content-type': 'application/json' },
    body: JSON.stringify({ action, rev, ...args }),
  });
  const data = await r.json();
  if (fail) {
    assert(data.error, action);
    return;
  }
  assert(!data.error, action + ': ' + data.error);
  if (r.headers.get('set-cookie')) cookie = r.headers.get('set-cookie').split(';')[0];
  if (data.rev != null) rev = data.rev;
  return data;
}
async function link(kind,send=false) {
  const url = new URL((await api('linkInbox', { kind,send })).url);
  assert.equal(/gmail\.send|Mail\.Send/.test(url.searchParams.get('scope')),send);
  assert(url.searchParams.get('code_challenge'));
  const callback = base + '/oauth/mailbox?code=test&state=' + url.searchParams.get('state');
  const r = await fetch(callback, { redirect: 'manual', headers: { cookie } });
  assert.equal(r.headers.get('location'), '/#Settings');
  const twice = await fetch(callback, { redirect: 'manual', headers: { cookie } });
  assert(twice.headers.get('location').includes('failed'));
  return api('state');
}
try {
  await once(proc.stdout, 'data');
  const email = 'owner@example.com',
    password = 'long password',
    code = () => readFileSync(join(dir, 'code'), 'utf8');
  await api('signup', { email, password }, true);
  await api('sendCode', { email, purpose: 'signup' });
  let s = await api('signup', { email, password, code: code() });
  assert(s.owner);
  await api('target', { roles: 'analyst', markets: 'retail' });
  s = await api('import', {
    csv: 'name,email,company,role,industry,timezone\nPat,pat@example.com,Wave,Analyst,Retail,Asia/Kolkata\nEli,eli@example.net,Wave,,,\nMeg,meg@example.net,Oak,,,\nLee,lee@example.org,Fern,,,',
  });
  const [pat, eli, meg, lee] = ['Pat', 'Eli', 'Meg', 'Lee'].map((name) =>
    s.people.find((p) => p.name === name),
  );
  assert.equal(pat.fit.score, 70);
  await api('hours', { ...schedule.hours, stopCompany: true });
  await api('campaign', { ids: [pat.id, eli.id], name: 'Hello', offer: 'An offer' });
  s = await link('google');
  assert.equal(s.mailbox.address, 'user@example.com');
  assert.equal(s.mail.filter((m) => m.status === 'Cancelled').length, 6);
  assert.equal(s.mail.at(-1).intent, 'Interested');
  await api('syncInbox');
  assert.equal((await api('state')).mail.length, 7);
  await api('unlinkInbox');
  s = await link('microsoft');
  assert.equal(s.mailbox.address, 'operator@example.com');
  assert.equal(s.mail.length, 8);
  await api('nativeTest',{confirm:s.mailbox.address},true);
  await api('settings',{address:'Sample Street',name:'Example',cap:30});
  const store=new DatabaseSync(join(dir,'relay.db'));
  const records=repository(store,assert);
  const snapshot=records.load(s.id);
  snapshot.mailboxChecks=[{id:'fixture',method:'DKIM reply',domain:'example.com',email:pat.email,confirmed:Date.now(),fingerprint:'a'.repeat(64)}];
  snapshot.people.find(p=>p.id===pat.id).optIn={email:pat.email,source:'test'};
  records.save(s.id,snapshot);
  await api('state');
  const submissions=()=>readFileSync(join(dir,'submissions'),'utf8').trim().split('\n').map(line=>JSON.parse(line));
  writeFileSync(join(dir,'newMail'),'1');
  for(const kind of ['google','microsoft']){
    s=await link(kind,true);
    const confirm=s.mailbox.address;
    assert.equal(s.live,false);
    await api('nativeMode',{confirm,enable:true},true);
    await api('nativeTest',{confirm});
    assert(submissions().at(-1).text.includes('To: '+confirm));
    s=await api('nativeMode',{confirm,enable:true});
    assert(s.live&&s.paused);
    await api('pause');
    for(const [body,expected] of [['Approved reply','Sent'],...(kind==='google'?[['Fixture outage','Uncertain'],['Fixture rejection','Failed']]:[])]){
      const before=submissions().length;
      const answer=(await api('answer',{id:pat.id,body})).mail.at(-1);
      await api('answer',{id:pat.id,body},true);
      const approve={id:answer.id,subject:answer.subject,body,choice:'Approve',delivery:'live'};
      await api('review',approve);
      await api('review',approve,true);
      store.prepare("UPDATE messages SET data=json_set(data,'$.due',1) WHERE id=?").run(answer.id);
      for(let n=0;n<40;n++){
        await new Promise(resolve=>setTimeout(resolve,250));
        s=await api('state');
        if(s.mail.at(-1).status===expected)break;
      }
      assert.equal(s.mail.at(-1).status,expected);
      if(expected==='Uncertain'){
        const resolution={id:answer.id,outcome:'rejected'};
        const checked=await api('resolveReply',resolution);
        assert.equal(checked.mail.at(-1).status,'Failed');
        await api('resolveReply',resolution,true);
      }
      assert.equal(submissions().length,before+1);
      assert(submissions().at(-1).text.includes('To: pat@example.com'));
      if(kind==='google'){
        assert.equal(submissions().at(-1).thread,'discussion');
        assert(submissions().at(-1).text.includes('In-Reply-To: <question@example.com>'));
      }
    }
    await api('nativeMode',{confirm,enable:false});
  }
  store.close();
  writeFileSync(join(dir, 'fail'), 'fail');
  await api('syncInbox');
  s = await api('state');
  assert(s.mailbox.held);
  assert(!JSON.stringify(s).includes('fixture-refresh'));
  const slot = Date.now() + 86400000;
  const a = (await api('bookingLink', { id: meg.id, slots: [slot] })).bookingURL.split('#book-')[1];
  const b = (await api('bookingLink', { id: lee.id, slots: [slot] })).bookingURL.split('#book-')[1];
  const logged = cookie;
  cookie = '';
  const choices = await api('bookTimes', { code: a });
  assert.deepEqual(Object.keys(choices).sort(), ['choices', 'name']);
  await api('bookTime', { code: a, time: slot });
  await api('bookTime', { code: a, time: slot }, true);
  await api('bookTime', { code: b, time: slot }, true);
  cookie = logged;
  s = await api('state');
  assert.equal(s.people.find((p) => p.id === meg.id).stage, 'Meeting');
  await api('sendCode', { email, purpose: 'reset' });
  const reset = { email, code: code(), password: 'My new password' };
  await api('resetPassword', reset);
  await api('resetPassword', reset, true);
  assert.equal((await api('state')).auth, false);
  await api('login', { email, password }, true);
  await api('login', reset);
  await api('changePassword', { current: reset.password, password });
  const out = execFileSync(process.execPath, [fileURLToPath(new URL('../scripts/backup.mjs', import.meta.url))], { env, encoding: 'utf8' });
  assert(out.includes('Verified snapshot'));
  console.log(
    'PASS migration, stale writes, send windows, signup verification, fit, OAuth, reply sync, company hold, conflict prevention, recovery and backup. Mock providers only.',
  );
} finally {
  proc.kill();
}
