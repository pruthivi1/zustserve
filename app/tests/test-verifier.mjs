import assert from 'node:assert/strict';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  addressParts,
  addressKey,
  routeFor,
  verifyAddresses,
} from '../backend/verifier/checks.mjs';
import { addressesFrom, createVerifier } from '../backend/verifier/actions.mjs';
const throwCode = (code) => async () => {
  throw Object.assign(Error(code), { code });
};
const domain = 'firm.example.org',
  mx = { priority: 0, exchange: 'mail.example.org.' };
const dns = {
  resolveMx: async () => [mx],
  resolve4: async () => ['1.1.1.1'],
  resolve6: throwCode('ENODATA'),
};
const route = (options) => routeFor(domain, { ...dns, ...options });
assert.equal((await route()).status, 'Routable');
assert.equal(
  (await route({ resolve4: throwCode('ENODATA'), resolve6: async () => ['2606:4700:4700::1111'] }))
    .score,
  80,
);
for (const exchange of ['', '.'])
  assert.equal(
    (await route({ resolveMx: async () => [{ exchange, priority: 0 }] })).route,
    'Null MX',
  );
assert.equal(
  (await route({ resolveMx: async () => [mx, { exchange: '', priority: 0 }] })).status,
  'Unknown',
);
assert.equal((await route({ resolveMx: throwCode('ENODATA') })).score, 50);
assert.equal((await route({ resolveMx: throwCode('ENOTFOUND') })).status, 'Invalid');
assert.equal((await route({ resolveMx: throwCode('ETIMEOUT') })).score, null);
assert.equal(
  (await route({ resolveMx: async () => [], resolve4: async () => [] })).route,
  'No mail route',
);
assert.equal((await route({ resolve4: throwCode('ENOTFOUND') })).route, 'Unresolved MX');
assert.equal((await route({ resolve4: throwCode('ESERVFAIL') })).status, 'Unknown');
assert.equal((await route({ resolve4: async () => ['127.0.0.1'] })).status, 'Unknown');
assert.equal(addressKey('User@BÜCHER.de'), 'user@xn--bcher-kva.de');
assert.equal(addressParts('tést@firm.org').issue.status, 'Review');
assert.equal(addressParts('account+team@firm.org').key, 'account+team@firm.org');
for (const bad of [
  'missing',
  'me..x@firm.org',
  '<err>@evil.org',
  'me@host.com/path',
  'name@localhost',
  'a@127.0.0.1',
  'a@firm.invalid',
  'a@.firm.org',
  'me@bad-.org',
  'a'.repeat(65) + '@x.org',
]) {
  assert.equal(addressParts(bad).issue.status, 'Invalid', bad);
}
const requests = [];
const rows = await verifyAddresses(
  [
    'info@firm.org',
    ' INFO@FIRM.ORG ',
    'me@firm.org',
    'out@other.org',
    'no-reply@skip.org',
    'junk@sub.mailinator.com',
    'error',
    'check@error.org',
  ],
  [{ id: 'p', email: 'out@other.org', blocked: true }],
  async (name) => {
    requests.push(name);
    if (name === 'error.org') throw Error();
    return route();
  },
);
assert.deepEqual(requests.sort(), ['error.org', 'firm.org']);
assert.deepEqual(
  rows.map((r) => r.status),
  ['Routable', 'Routable', 'Suppressed', 'Review', 'Disposable', 'Invalid', 'Unknown'],
);
assert.equal(rows[0].copies, 2);
assert(rows[0].role);
assert.equal(rows[2].prospect, 'p');
const check = (pass, msg) => {
  if (!pass) throw Error(msg);
};
const from = (b) =>
  addressesFrom(b, { finder: { rows: [{ id: 'lead', email: 'test@firm.org' }] } }, check);
assert.deepEqual(from({ source: 'leads', ids: ['lead'] }), ['test@firm.org']);
assert.deepEqual(
  from({ source: 'csv', csv: '\uFEFFEmail address,name\n"a@x.org, b@y.org","C, D"' }),
  ['a@x.org', 'b@y.org'],
);
assert.throws(() => from({ source: 'csv', csv: 'name\nsomeone' }), /column/);
assert.throws(() => from({ source: 'csv', csv: 'email\n"invalid' }), /read/);
assert.throws(() => from({ source: 'text', text: 'a@x.org;'.repeat(51) }), /50/);
assert.throws(() => from({ source: 'leads', ids: ['stranger'] }), /missing/);
const fake = createVerifier({ check, save: () => {}, limit: () => {}, lookup: () => route() });
const dummy = {
  id: 'w',
  user: { owner: false, email: 'member@site.org' },
  s: { people: [], rev: 1, verifications: [{ id: 'r' }] },
  b: { action: 'removeVerification', workspace: 'w', rev: 1, report: 'r' },
};
await assert.rejects(fake(dummy), /owner/);
await assert.rejects(
  fake({ ...dummy, s: { ...dummy.s, demo: true }, b: { ...dummy.b, action: 'verifyBatch' } }),
  /regular/,
);

const port = '43709',
  origin = 'http://127.0.0.1:' + port;
const dir = mkdtempSync(join(tmpdir(), 'relay-verifier-'));
const fixture = join(dir, 'fixture.mjs');
writeFileSync(
  fixture,
  `import {Resolver} from 'node:dns/promises';
Resolver.prototype.resolveMx=async()=>[{priority:1,exchange:'mail.example.org'}];
Resolver.prototype.resolve4=async()=>['1.1.1.1'];
Resolver.prototype.resolve6=async()=>[];`,
);
const proc = spawn(
  process.execPath,
  [
    '--import',
    pathToFileURL(fixture).href,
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
    if (j.id) {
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
  const first = client(),
    other = client(),
    password = 'local-test-session-17';
  const owner = await first('signup', { email: 'one@firm.example.org', password });
  await other('signup', { email: 'two@firm.example.org', password });

  const text = { source: 'text', text: 'team@firm.example.org, TEAM@firm.example.org' };
  await first('verifyBatch', { ...text, rev: -1 }, true);
  await other('verifyBatch', { ...text, workspace: owner.id }, true);
  await first('emailFind', { mode: 'text', company: 'Firm', text: 'team@firm.example.org' });
  let s = await first('state');
  const group = s.emailFinds[0],
    match = group.sites[0].matches[0];
  const picked = { source: 'finder', report: group.id, ids: [match.id] };
  await other('verifyBatch', picked, true);
  await first('verifyBatch', picked);
  s = await first('state');
  assert.equal(s.verifications[0].results[0].status, 'Routable');
  assert.equal(s.people.length, 0);
  await first('emailKeep', {
    target: 'prospect',
    company: 'Firm',
    match: match.id,
    report: group.id,
  });
  s = await first('state');
  const id = s.people[0].id;
  const batch = { source: 'prospects', ids: [id], verdict: 'valid' };
  await other('verifyBatch', batch, true);
  await first('verifyBatch', batch);
  s = await first('state');
  assert(!s.people[0].verdict);
  assert.equal(s.people[0].domainCheck.score, 80);
  await first('verifyBatch', text);
  s = await first('state');
  assert.equal(s.verifications[0].results.length, 1);
  assert.equal(s.verifications[0].results[0].copies, 2);
  // Check before importing, then opt out. Even that first report must be safe to export.
  assert.equal(s.verifications[2].results[0].prospect, id);
  await first('block', { id });
  s = await first('state');
  assert(s.verifications.every((r) => r.results[0].status === 'Suppressed'));
  await first('verifyBatch', {
    source: 'csv',
    csv: 'email,name\nteam@firm.example.org,DO_NOT_KEEP_THIS',
  });
  s = await first('state');
  assert.equal(s.verifications.length, 3);
  assert.equal(s.verifications[0].results[0].status, 'Suppressed');
  assert.equal(s.people[0].domainCheck.status, 'Suppressed');
  assert(!JSON.stringify(s).includes('DO_NOT_KEEP_THIS'));
  assert(!(await other('state')).verifications?.length);
  await other('removeVerification', { report: s.verifications[0].id }, true);
  await first('removeVerification', { report: s.verifications[0].id });
  s = await first('state');
  assert.equal(s.verifications.length, 2);
  assert.equal(s.people.length, 1);
  assert(!s.people[0].verdict);
  assert(s.people[0].blocked);
  assert.equal(s.mail.length, 0);
  console.log(
    'PASS Email Verifier syntax, DNS, duplicate handling, privacy, sources, isolation, reports, suppression and live verification boundaries',
  );
} finally {
  if (proc.exitCode === null) proc.kill();
}
