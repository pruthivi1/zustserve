import { withGmail } from '../scripts/setup-gmail.mjs';
const clientJson = {
  web: {
    client_id: '123-fixture.apps.googleusercontent.com',
    client_secret: 'fixture-secret-material',
    redirect_uris: ['http://127.0.0.1:4173/oauth/mailbox'],
  },
};
const setupFile = withGmail('', clientJson);
assert.match(setupFile, /MAILBOX_SECRET=[a-f0-9]{64}/);
assert.match(setupFile, /LOCAL_KEY_SETUP=true/);
assert.equal(withGmail(setupFile, clientJson), setupFile);
assert.throws(() => withGmail('GOOGLE_CLIENT_SECRET=existing', clientJson), /already configured/);
assert.throws(() => withGmail('PORT=5110', clientJson), /redirect URI/);
assert.throws(() => withGmail('', { installed: clientJson.web }), /Web application/);
assert.equal(
  withGmail('LOCAL_KEY_SETUP=false\n', clientJson).includes('LOCAL_KEY_SETUP=true'),
  false,
);
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { mkdtempSync, appendFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { fixture } from './confirmation-fixture.mjs';
import {
  verificationMode,
  canConfigureDelivery,
  proofLifetime,
  verifiedMailbox,
  approvedRecipient,
} from '../backend/verifier/delivery.mjs';
import { confirmationOnly } from '../backend/verifier/confirmation.mjs';
import { nextStatus } from '../backend/workflow.mjs';

const now = Date.now(),
  email = 'member@example.org',
  sender = 'studio@gmail.com';
const recipient = { id: 'p', email, stage: 'New', verdict: 'valid' };
const proof = {
  id: 'proof',
  method: 'DKIM reply',
  domain: 'example.org',
  fingerprint: '0'.repeat(64),
  email,
  confirmed: now,
};
const space = { address: 'Test', mailboxChecks: [proof], people: [recipient], campaigns: [] };
const msg = {
  pid: 'p',
  liveApproved: true,
  verification: 'mailbox',
  proofId: proof.id,
  recipient: email,
  status: 'Scheduled',
  due: now,
};
assert.equal(nextStatus(space, msg, true, now, 'mailbox'), 'Ready');
assert.equal(nextStatus(space, msg, true, now + proofLifetime, 'mailbox'), 'Review');
assert.equal(nextStatus(space, msg, true, now, 'hunter'), 'Review');
assert.equal(nextStatus({ ...space, mailboxChecks: [] }, msg, true, now, 'mailbox'), 'Review');
assert(!approvedRecipient(space, { ...recipient, email: 'else@example.org' }, msg, 'mailbox', now));
assert(!verifiedMailbox(space, { ...recipient, blocked: true }, now));
assert(!verifiedMailbox({ ...space, demo: true }, recipient, now));
assert(!verifiedMailbox(space, recipient, now - 1));
const config = { from: 'owner@example.org', mailKey: 'fake', live: true };
assert(!canConfigureDelivery(config));
assert(!canConfigureDelivery({ ...config, verification: 'typo', hunterKey: 'fake' }));
assert(canConfigureDelivery({ ...config, verification: 'mailbox' }));
assert(canConfigureDelivery({ ...config, hunterKey: 'fake' }));
assert.equal(verificationMode({ ...config, hunterKey: 'fake' }), 'hunter');
const ref = 'RD-' + 'e'.repeat(32);
const pending = { mailboxChecks: [{ email, ref }] };
assert(confirmationOnly(pending, email, 'Confirmed ' + ref + '\n\n> original'));
assert(!confirmationOnly(pending, email, 'Confirmed ' + ref + '\nUnsubscribe'));
assert(!confirmationOnly(pending, 'other@example.org', 'Confirmed ' + ref));

const dir = mkdtempSync(join(tmpdir(), 'relay-delivery-')),
  preload = join(dir, 'test.mjs');
const { sign } = fixture(preload);
appendFileSync(preload, "\nimport { Resolver as ColdResolver } from 'node:dns/promises';\nColdResolver.prototype.resolveMx=async()=>[{priority:1,exchange:'mail.example.org'}];\nColdResolver.prototype.resolve4=async()=>['1.1.1.1'];\nColdResolver.prototype.resolve6=async()=>[];\n");
const fakeKey = 're_fixture_only_for_delivery_tests';
appendFileSync(
  preload,
  `
globalThis.fetch=async(url,opts)=>{
 const b=JSON.parse(opts.body);
 if(url==='https://api.resend.com/emails' && opts.headers.Authorization==='Bearer ${fakeKey}' &&
  opts.headers['Idempotency-Key'] && b.from==='hello@example.org' && b.reply_to==='${sender}' &&
  b.to.length===1 && b.to[0]==='${email}' && b.text.includes('Reply unsubscribe') && b.text.includes('Demo Avenue'))
  return Response.json({id:'offline-handoff'});
 throw Error('Unexpected provider request');
};`,
);
const port = '43714',
  origin = 'http://127.0.0.1:' + port;
const child = spawn(
  process.execPath,
  [
    '--import',
    pathToFileURL(preload).href,
    fileURLToPath(new URL('../backend/server.mjs', import.meta.url)),
  ],
  {
    env: { PORT: port, DATA_DIR: dir, LOCAL_KEY_SETUP: 'true', SystemRoot: process.env.SystemRoot },
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'inherit'],
  },
);
function client() {
  let cookie = '',
    rev,
    workspace;
  return async (action, data = {}, error) => {
    const r = await fetch(origin + '/api', {
      method: 'POST',
      headers: { origin, cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, workspace, rev, ...data }),
    });
    const j = await r.json();
    if (error) {
      assert.match(j.error, error);
      return j;
    }
    assert(!j.error, action + ': ' + j.error);
    assert(!JSON.stringify(j).includes(fakeKey));
    if (r.headers.has('set-cookie')) cookie = r.headers.get('set-cookie').split(';')[0];
    if (j.auth) {
      rev = j.rev;
      workspace = j.id;
    }
    return j;
  };
}
let db;
try {
  await Promise.race([
    once(child.stdout, 'data'),
    once(child, 'exit').then(() => {
      throw Error('Server stopped');
    }),
  ]);
  const call = client(),
    member = client(),
    password = 'test-workspace-only-17';
  const own = await call('signup', { email: sender, password });
  const setup = { change: 'setup', secret: fakeKey, from: 'hello@example.org' };
  await call('deliverySettings', { ...setup, secret: 'invalid' }, /Resend/);
  await call('deliverySettings', setup);
  assert(!readFileSync(join(dir, 'local-providers.json'), 'utf8').includes(fakeKey));
  let s = await call('state');
  assert(!s.live && !s.hunter && s.readiness.mail && s.verificationMode === 'mailbox');
  const enable = { change: 'enable', confirm: true };
  await call('deliverySettings', enable, /postal/);
  await call('settings', { name: 'Demo', address: 'Demo Avenue', cap: 5 });
  await call('deliverySettings', enable, /inbox/);
  db = new DatabaseSync(join(dir, 'relay.db'));
  // Simulate a healthy, already authorized inbox only inside this disposable database.
  db.prepare(
    'INSERT INTO inbox_link(space,link,kind,address,secret,since,last_ok) VALUES(?,?,?,?,?,?,?)',
  ).run(own.id, 'offline', 'google', sender, 'unused', Date.now(), Date.now());
  await call('deliverySettings', { change: 'enable' }, /Confirm live/);
  await call('deliverySettings', enable);
  s = await call('state');
  assert(s.live && !s.hunter && !s.bridge);
  s = await call('import', { name: 'Member', email, company: 'Company' });
  const pid = s.people[0].id;
  await call('permission',{id:pid,source:'Test signup',confirm:'yes'});
  const invite = await call('invite');
  await member('signup', { email: 'staff@example.org', password, invite: invite.invite });
  await member('deliverySettings', setup, /owner/);
  await call('state');
  s = await call('campaign', { name: 'Practice', offer: 'Workshop', ids: [pid] });
  const m = s.mail[0],
    approve = { id: m.id, subject: m.subject, body: m.body, choice: 'Approve', delivery: 'live' };
  await call('review', { ...approve, verified: true, verdict: 'valid' }, /signed reply/);
  await call('deliverySettings', {change:'cold'}, /Confirm/);
  await call('deliverySettings', {change:'cold',confirm:true});
  s = await call('state');
  assert.equal(s.verificationMode,'cold');
  await call('review', approve, /Email Verifier/);
  await call('verifyBatch',{source:'prospects',ids:[pid]});
  s = await call('state');
  assert.equal(s.people[0].domainCheck.status,'Routable');
  assert.equal(s.people[0].domainCheck.email,email);
  await member('state');
  await member('review',approve,/owner/);
  s = await call('review',approve);
  assert.equal(s.mail[0].verification,'cold');
  assert.equal(s.mail[0].recipient,email);
  s=await call('permission',{id:pid,remove:'yes'});
  assert.equal(s.mail[0].status,'Review');
  await call('review',approve,/opt-in/);
  await call('permission',{id:pid,source:'Fresh test signup',confirm:'yes'});
  await call('review',approve);
  await call('deliverySettings',{change:'mailbox'});
  s = await call('state');
  assert.equal(s.mail[0].status,'Review');
  assert.equal(s.verificationMode,'mailbox');
  const confirm = async () => {
    const req = await call('mailboxStart', { sender, email, consent: true });
    const item = (await call('state')).mailboxChecks.find((c) => c.id === req.id);
    const ref = item.draft.subject.split(' ').at(-1);
    await call('review', approve, /signed reply/);
    await call('mailboxConfirm', { id: req.id, eml: (await sign({ ref })).toString('base64') });
    const saved = await call('state');
    assert(saved.people[0].mailboxValidUntil > Date.now() && !saved.people[0].verdict);
    assert(!saved.mailboxChecks[0].referenceHash);
    return req.id;
  };
  const id = await confirm();
  await member('state');
  await member('review', approve, /owner/);
  await call('review', { ...approve, delivery: 'simulation' }, /mode changed/);
  s = await call('review', approve);
  assert.equal(s.mail[0].proofId, id);
  await call('mailboxRemove', { id });
  s = await call('state');
  assert.equal(s.mail[0].status, 'Review');
  await confirm();
  await call('deliverySettings', {change:'cold',confirm:true});
  await call('state');
  await call('verifyBatch',{source:'prospects',ids:[pid]});
  await call('state');
  await call('review', approve);
  db.prepare(
    "UPDATE messages SET data=json_set(data,'$.due',1) WHERE space=? AND status='Scheduled'",
  ).run(own.id);
  for (let i = 0; i < 20; i++) {
    await new Promise((r) => setTimeout(r, 500));
    s = await call('state');
    if (s.mail[0].status === 'Sent') break;
  }
  assert.equal(s.mail[0].providerId, 'offline-handoff');
  assert(s.mail[0].real);
  await call('deliverySettings', { change: 'disable' });
  s = await call('state');
  assert(!s.live && s.readiness.mail);
  await call('deliverySettings', { change: 'remove' });
  s = await call('state');
  assert(!s.live && !s.readiness.mail);
  console.log(
    'PASS signed reply to mocked Resend without Hunter, owner controls, private settings, stale proofs, removal, reply routing and legacy policy',
  );
} finally {
  db?.close();
  if (child.exitCode === null) child.kill();
}



