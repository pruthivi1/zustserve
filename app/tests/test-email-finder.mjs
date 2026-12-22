import assert from 'node:assert/strict';
import {
  textAddresses,
  inspectWebsite,
  createEmailFinder,
} from '../backend/finder/email-finder.mjs';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
const example = 'https://firm.example.org/';
const visited = [];
const get = async (url) => {
  visited.push(url.href);
  const map = {
    '/robots.txt': 'User-agent: *\nDisallow: /private',
    '/': `<a href="mailto:Support@firm.example.org?subject=hello">Support</a>
     <a href="/about">About</a><a href="/team">Team</a><a href="/contact">Contact</a>
     <a href="https://elsewhere.example.org/contact">Bad</a>
     <p>noreply@firm.example.org</p><a href="/private/contact">Contact</a>`,
    '/contact': `<p>support@firm.example.org</p><script type="application/ld+json">{"email":"hello@firm.example.org"}</script>
        <a href="mailto:sales%40firm.example.org">Sales</a>`,
    '/team': '<p>Alex Reed  alex.reed@firm.example.org</p><p>assistant@outside.example.org</p>',
    '/about': '<p>hello@firm.example.org</p>',
  };
  return { status: map[url.pathname] ? 200 : 404, body: map[url.pathname] };
};
const site = await inspectWebsite({ website: example, contact: 'Alex Reed' }, get);
assert.equal(site.matches[0].email, 'alex.reed@firm.example.org');
assert.equal(site.matches[0].nameMatch, true);
assert.equal(site.matches.find((e) => e.email.startsWith('assistant')).onDomain, false);
assert(!site.matches.some((m) => m.email.startsWith('noreply')));
assert.equal(site.matches.find((e) => e.email.startsWith('support')).sources.length, 2);
assert.equal(site.matches.find((e) => e.email.startsWith('sales')).sources[0].method, 'Email link');
assert.equal(
  site.matches.find((e) => e.email.startsWith('hello')).sources[0].method,
  'Structured data',
);
assert(
  visited.length <= 5 && visited.every((x) => x.startsWith(example) && !x.includes('private')),
);
assert.deepEqual(
  textAddresses(
    'Hello@firm.example.org; hello@firm.example.org fake@domain.com test@asset.png bad@a..org',
  ),
  ['hello@firm.example.org'],
);
assert.equal(
  (await inspectWebsite({ website: example }, async () => ({ status: 403 }))).status,
  'Access restricted',
);
assert.equal(
  (await inspectWebsite({ website: example }, async () => ({ status: 404 }))).status,
  'Website unavailable',
);
const workspace = {
  rev: 1,
  people: [],
  finder: {
    rows: [
      {
        id: 'row1',
        company: 'Firm',
        website: example,
        emails: [],
        email: 'first@firm.example.org',
        note: 'Old content',
      },
    ],
  },
};
const run = createEmailFinder({
  env: {},
  check: (pass, msg) => {
    if (!pass) throw Error(msg);
  },
  limit: () => {},
  person: (name, email, company) => ({ name, email, company, id: 'p' }),
  str: (v, n) => String(v || '').slice(0, n),
  canResearch: () => true,
  request: get,
  save: () => {},
});
const send = (action, data = {}, owner = true) =>
  run({
    b: { action, ...data, rev: 1, workspace: 'x' },
    s: workspace,
    id: 'x',
    user: { owner, email: 'a@firm.example.org' },
    pro: false,
  });
await assert.rejects(send('emailFind', { mode: 'site', website: example }, false), /owner/);
await assert.rejects(send('emailFind', { mode: 'list', ids: ['unknown'] }), /websites/);
await send('emailFind', { mode: 'list', ids: ['row1'] });
const group = workspace.emailFinds[0];
const ref = { report: group.id, match: group.sites[0].matches[0].id, target: 'lead' };
await assert.rejects(send('emailKeep', ref), /Confirm/);
await send('emailKeep', { ...ref, replace: true });
assert.equal(workspace.finder.rows[0].note, '');
assert.equal(workspace.finder.rows[0].emailSource.url, example + 'contact');
workspace.finder.rows[0].website = 'https://new.example.org';
await assert.rejects(send('emailKeep', ref), /changed/);
assert.equal(workspace.people.length, 0);

const port = '43708',
  origin = 'http://127.0.0.1:' + port;
const proc = spawn(
  process.execPath,
  [fileURLToPath(new URL('../backend/server.mjs', import.meta.url))],
  {
    env: {
      PORT: port,
      DATA_DIR: mkdtempSync(join(tmpdir(), 'relay-email-')),
      SystemRoot: process.env.SystemRoot,
      LEAD_RESEARCH: 'false',
    },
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
  assert(!(await first('state')).leadResearchEnabled);
  await first('emailFind', { mode: 'site', website: example }, true);
  await first('emailFind', { mode: 'site', website: 'http://localhost' }, true);
  await first('emailFind', {
    mode: 'text',
    company: 'Firm',
    text: 'RAW_TEXT_MARKER team@firm.example.org TEAM@firm.example.org',
  });
  let s = await first('state');
  assert(!JSON.stringify(s).includes('RAW_TEXT_MARKER'));
  assert.equal(s.emailFinds[0].sites[0].matches.length, 1);
  const keep = {
    report: s.emailFinds[0].id,
    match: s.emailFinds[0].sites[0].matches[0].id,
    target: 'prospect',
    company: 'Firm',
    email: 'different@firm.example.org',
    verdict: 'valid',
  };
  await other('emailKeep', { ...keep, workspace: owner.id }, true);
  await other('emailKeep', keep, true);
  assert(!(await other('state')).emailFinds);
  await first('emailKeep', { ...keep, match: 'invalid' }, true);
  await first('emailKeep', { ...keep, rev: -1 }, true);
  const answer = await first('emailKeep', keep);
  s = await first('state');
  assert.equal(s.people[0].email, 'team@firm.example.org');
  assert.equal(s.people[0].name, 'Team');
  assert(!s.people[0].verdict);
  assert.equal(s.people[0].emailSource.method, 'Pasted text');
  assert.equal(s.mail.length, 0);
  await first('emailKeep', keep, true);
  await first('block', { id: answer.added });
  assert.match((await first('emailKeep', keep, true)).error, /suppressed/);
  for (let i = 0; i < 5; i++) {
    await first('emailFind', { mode: 'text', text: 'general@firm.example.org' });
    s = await first('state');
  }
  assert.equal(s.emailFinds.length, 5);
  assert(!s.emailFinds.some((r) => r.id === keep.report));
  await first('emailForget', { report: s.emailFinds[0].id });
  s = await first('state');
  assert.equal(s.emailFinds.length, 4);
  assert.equal(s.people.length, 1);
  assert(s.people[0].blocked);
  console.log(
    'PASS Email Finder website evidence, source selection, restricted pages, text privacy, CRM, isolation, suppression, history and verification boundaries',
  );
} finally {
  if (proc.exitCode === null) proc.kill();
}
