import assert from 'node:assert/strict';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { fixture } from './confirmation-fixture.mjs';
import { createConfirmation, mailboxView, signedReply } from '../backend/verifier/confirmation.mjs';
const dir = mkdtempSync(join(tmpdir(), 'relay-mailbox-')),
  preload = join(dir, 'mock.mjs');
const { record, sign } = fixture(preload);
const check = (ok, msg) => {
  if (!ok) throw Error(msg);
};
let clock = Date.now();
const action = createConfirmation({
  check,
  now: () => clock,
  limit: () => {},
  save: () => {},
  route: async () => ({ status: 'Routable' }),
  lookup: async () => [[record]],
});
const sender = 'studio@gmail.com',
  email = 'member@example.org';
const s = { rev: 1, people: [{ id: 'lead', email, verdict: 'risky' }] };
const data = { sender, email, consent: true };
const send = (actionName, body, owner = true) =>
  action({
    id: 'x',
    s,
    user: { email: sender, owner },
    b: { workspace: 'x', rev: 1, action: actionName, ...body },
  });
const start = (d = {}, owner = true) => send('mailboxStart', { ...data, ...d }, owner);
await assert.rejects(start({}, false), /owner/);
await assert.rejects(start({ consent: false }), /permission/);
await assert.rejects(start({ workspace: 'other' }), /changed/);
await assert.rejects(start({ rev: 3 }), /changed/);
await assert.rejects(start({ email: 'st.ud.io+1@gmail.com' }), /separate/);
await assert.rejects(start({ email: 'noreply@example.org' }), /supported/);
await assert.rejects(start({ email: 'user@mailinator.com' }), /routable/);
s.people[0].blocked = true;
await assert.rejects(start(), /suppressed/);
s.people[0].blocked = false;
await start();
await assert.rejects(start(), /already/);
const req = s.mailboxChecks[0],
  { ref, id } = req;
assert(!JSON.stringify(mailboxView(s, { owner: false })).includes(ref));
assert(mailboxView(s, { owner: true }).mailboxChecks[0].draft.body.includes(ref));
const raw = await sign({ ref });
const confirm = (buffer, owner = true) =>
  send('mailboxConfirm', { id, eml: buffer.toString('base64') }, owner);
await assert.rejects(confirm(raw, false), /owner/);
await assert.rejects(confirm(Buffer.from('Confirmed ' + ref)), /headers/);
await assert.rejects(
  confirm(Buffer.from(raw.toString().replace('Private reply', 'Changed reply'))),
  /signature/,
);
await assert.rejects(
  confirm(await sign({ ref, text: 'No thanks\r\n\r\n> Confirmed ' + ref })),
  /first line/,
);
await assert.rejects(confirm(await sign({ ref, email: 'someone@example.org' })), /requested/);
await assert.rejects(confirm(await sign({ ref, sender: 'other@gmail.com' })), /requested/);
await assert.rejects(confirm(await sign({ ref: ref + 'a' })), /another/);
await assert.rejects(
  confirm(await sign({ ref, extra: ['Auto-Submitted: auto-replied'] })),
  /Automated/,
);
await assert.rejects(confirm(await sign({ ref, extra: ['From: second@example.org'] })), /single/);
await assert.rejects(confirm(await sign({ ref, headerList: 'from:subject' })), /signature/);
await assert.rejects(
  signedReply(await sign({ ref, domain: 'other.org' }), req, check, async () => [[record]]),
  /signature/,
);
s.people[0].blocked = true;
await assert.rejects(confirm(raw), /suppressed/);
s.people[0].blocked = false;
clock += 86_400_001;
await assert.rejects(confirm(raw), /expired/);
clock -= 86_400_001;
await confirm(raw);
assert(req.confirmed && !req.ref);
assert.equal(s.people[0].verdict, 'risky');
await assert.rejects(confirm(raw), /already/);
assert(!JSON.stringify(s).includes('Private reply marker'));
const port = '43710',
  origin = 'http://127.0.0.1:' + port;
const proc = spawn(
  process.execPath,
  [
    '--import',
    pathToFileURL(preload).href,
    fileURLToPath(new URL('../backend/server.mjs', import.meta.url)),
  ],
  {
    env: { PORT: port, DATA_DIR: dir, SystemRoot: process.env.SystemRoot },
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'inherit'],
  },
);
function client() {
  let cookie = '',
    rev,
    workspace;
  return async (action, payload = {}, fail = false) => {
    const r = await fetch(origin + '/api', {
      method: 'POST',
      headers: { origin, cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, workspace, rev, ...payload }),
    });
    const j = await r.json();
    if (fail) {
      assert(j.error, action);
      return j;
    }
    assert.equal(j.error, undefined, j.error);
    if (r.headers.has('set-cookie')) cookie = r.headers.get('set-cookie').split(';')[0];
    if (j.auth && j.id) {
      workspace = j.id;
      rev = j.rev;
    }
    return j;
  };
}

try {
  await Promise.race([
    once(proc.stdout, 'data'),
    once(proc, 'exit').then(() => {
      throw Error('Server unavailable');
    }),
  ]);
  const client1 = client(),
    client2 = client(),
    password = 'local-test-session-17';
  const own = await client1('signup', { email: sender, password });
  await client2('signup', { email: 'another@example.org', password });
  const work = await client1('mailboxStart', data);
  const waiting = await client1('state');
  const code = waiting.mailboxChecks[0].draft.subject.split(' ').at(-1);
  const form = { id: work.id, eml: (await sign({ ref: code })).toString('base64') };
  await client2('mailboxConfirm', form, true);
  await client2('mailboxRemove', { workspace: own.id, id: work.id }, true);
  await client1('mailboxConfirm', form);
  const final = await client1('state');
  assert.equal(final.mailboxChecks[0].method, 'DKIM reply');
  assert(!JSON.stringify(final).includes(code));
  assert(!JSON.stringify(final).includes('Private reply marker'));
  assert(!final.mailboxChecks[0].fingerprint);
  assert.equal(final.mail.length, 0);
  assert.equal(final.people.length, 0);
  await client1('mailboxConfirm', form, true);
  await client1('mailboxRemove', { id: work.id });
  assert.equal((await client1('state')).mailboxChecks.length, 0);
  assert.equal((await client2('state')).mailboxChecks.length, 0);
  console.log(
    'PASS mailbox confirmation, signed original, tamper and replay rejection, opt-out, expiry, privacy, workspace isolation and delivery separation',
  );
} finally {
  if (proc.exitCode === null) proc.kill();
}
