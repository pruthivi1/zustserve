import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { cityHints, readExport, nameSearchAvailable } from '../backend/finder/search.mjs';
import {insights} from '../backend/finder/insights.mjs';
import { publicIPv4, websiteUrl, research } from '../backend/finder/website.mjs';
import { extractFromHtml } from '../backend/finder/extract.mjs';

const parsed=extractFromHtml(`<meta property="og:description" content="Sales &amp; service">
<script type="application/ld+json">{"email":"team@buyer.org"}</script>
<p>Contact <b>our</b> team</p><a href="/help"><b>Contact</b> us</a>
<a href="MAILTO:team%40buyer.org,sales%40buyer.org?subject=Hi">Mail</a>
<a href="tel:%2B919123456789">Call</a><span data-contact-email="office@buyer.org"></span>
<template>hidden@buyer.org</template><script>hidden@buyer.org</script>`,'https://buyer.org',true);
assert.equal(parsed.description,'Sales & service');
assert.equal(parsed.researchText,'Contact our team Contact us Mail Call');
assert.deepEqual(parsed.contactLinks,['https://buyer.org/help']);
assert.deepEqual(parsed.phones,['+919123456789']);
assert.deepEqual([...parsed.evidence],[['team@buyer.org','Structured data'],['sales@buyer.org','Email link'],['office@buyer.org','Contact field']]);

const check = (ok, reason) => {
  if (!ok) throw Error(reason);
};
assert.equal(nameSearchAvailable({ HOST: '0.0.0.0' }), false);
assert.equal(nameSearchAvailable({}), true);
const csv = readFileSync(new URL('../../examples/finder-sample.csv', import.meta.url), 'utf8');
assert.equal(csv.split('\n')[0].split(',').length, 43);
const list = readExport(csv, check);
assert.equal(list.rows.length, 3);
assert.equal(list.duplicates, 1);
assert.equal(list.rows[0].emails.length, 2);
assert.equal(list.rows[2].email, '');
assert.throws(() => readExport('unrelated\nData', check));
assert.ok(cityHints('Hyderab').includes('Hyderabad, India'));
for (const ip of [
  '127.0.0.1',
  '169.254.169.254',
  '192.168.2.20',
  '::1',
  '10.2.1.1',
  '168.63.129.16',
  '::ffff:127.0.0.1',
  '100.64.0.1',
])
  assert.equal(publicIPv4(ip), false, ip);
for (const u of [
  'http://127.0.0.1',
  'https://0x7f000001',
  'https://a.com:9900',
  'https://user@acme.org',
  'ftp://acme.org/',
  'http://localhost',
  'file:///temp',
  'https://[::1]',
])
  assert.equal(websiteUrl(u), undefined, u);
const row = { website: 'https://firm.example/', emails: [] };
const data = extractFromHtml(
  '<p>no-reply@firm.example</p><a href="tel:+1-202-555-0100">Office</a><script type="application/ld+json">{"email":"help@firm.example"}</script>',
  row.website,
);
assert.deepEqual(data.emails, ['help@firm.example']);
assert.deepEqual(data.phones, ['+1-202-555-0100']);
assert.equal(
  (await research(row, async () => ({ status: 200, body: 'User-agent: *\nDisallow: /' }))).siteStatus,
  'Access restricted',
);
const inspected = await research(row, async (url) => {
  assert.equal(url.hostname, 'firm.example');
  if (url.pathname === '/robots.txt') return { status: 404 };
  if (url.pathname === '/contact')
    return { status: 200, body: '<a href="mailto:Office@firm.example">Get in touch</a>' };
  return {
    status: 200,
    body: '<a href="https://firm.example.evil.org/contact">contact</a><a href="/contact">Contact</a>',
  };
});
assert.equal(inspected.email, 'office@firm.example');
const fixtureSite=await research(row,async url=>url.pathname==='/robots.txt'?{status:404}:{status:200,body:url.pathname==='/team'?
  '<p>Procurement Manager: Anita Rao</p><p>anita.rao@firm.example ravi.das@firm.example</p>':
  '<p>CNC machining at our new plant. Seeking suppliers.</p><a href="/team">Team</a><script>CEO: Fake Person</script>'});
const report=insights(fixtureSite,{markets:'CNC machining'});
assert.equal(report.score,100);
assert.deepEqual(report.people.map(x=>x.name),['Anita Rao']);
assert.equal(report.people[0].source,'https://firm.example/team');
assert.equal(report.pattern.format,'word.word@firm.example');
assert.equal(insights({description:'No new plant planned. Organic sales.'},{markets:'ganic'}).score,0);
assert.equal(insights({pages:[{text:'',emails:['one.name@firm.example']}]}).pattern,null);
const blocked = await research(row, async (url) =>
  url.pathname === '/robots.txt' ? { status: 404 } : { status: 301, location: 'https://127.0.0.1/' },
);
assert.equal(blocked.siteStatus, 'Access restricted');

const dir = mkdtempSync(join(tmpdir(), 'relaydesk-finder-'));
const fixture = join(dir, 'stub.mjs');
writeFileSync(
  fixture,
  `globalThis.fetch=async (url,opts)=>{
 if(String(url).includes('photon.invalid')){
    const p=new URL(url).searchParams;
    if(p.get('q')!=='Dental'||p.get('osm_tag')!=='amenity:dentist')throw Error('Unexpected place search');
    return Response.json({features:[[78.456,17.384],[79.2,18.2]].map(coordinates=>({properties:{name:'Dental practice',osm_type:'N',osm_id:19,osm_key:'amenity',osm_value:'dentist'},geometry:{coordinates}}))});
 }
 if(String(url).includes('overpass.invalid')){
  const q=new URL(url).searchParams.get('data');
  if(q.includes('pharmacy'))return new Response('Busy',{status:503});
  if(!q.includes('amenity')||!q.includes('dentist')||!q.includes('around:5000,17.38405,78.45636'))throw Error('Unexpected query');
  return Response.json({elements:[{type:'node',id:12,tags:{name:'Clinic',website:'firm.example','contact:email':'INFO@firm.example'}}]});
 }
 if(String(url).includes('api.openai.com')){
  const input=JSON.parse(JSON.parse(opts.body).messages[1].content);
  if(input.businesses[0].email)throw Error('Unexpected email in AI payload');
  return Response.json({choices:[{message:{content:JSON.stringify({results:input.businesses.map(({id})=>({id,score:72,reason:'Matches target',opening:'I saw your clinic.'}))})}}]});
 }
 throw Error('No external requests allowed');
}`,
);
const origin = 'http://127.0.0.1:43268';
const proc = spawn(
  process.execPath,
  [
    '--import',
    pathToFileURL(fixture).href,
    fileURLToPath(new URL('../backend/server.mjs', import.meta.url)),
  ],
  {
    env: {
      SystemRoot: process.env.SystemRoot,
      PORT: '43268',
      DATA_DIR: dir,
      LOCAL_KEY_SETUP: 'true',
      LEAD_PHOTON_URL: 'https://photon.invalid/api/',
      LEAD_OVERPASS_URL: 'https://overpass.invalid/api',
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  },
);
function client() {
  let cookie = '',
    rev,
    workspace;
  return async (action, data = {}, fail = false) => {
    const resp = await fetch(origin + '/api', {
      method: 'POST',
      headers: { origin, cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, rev, workspace, ...data }),
    });
    const result = await resp.json();
    if (fail) {
      assert(result.error, action);
      return result;
    }
    assert.equal(result.error, undefined, action + ': ' + result.error);
    if (resp.headers.get('set-cookie')) cookie = resp.headers.get('set-cookie').split(';')[0];
    if (result.id) {
      workspace = result.id;
      rev = result.rev;
    }
    return result;
  };
}
try {
  await Promise.race([
    once(proc.stdout, 'data'),
    once(proc, 'exit').then(() => {
      throw Error('Server unavailable');
    }),
  ]);
  const a = client(),
    b = client(),
    demo = client(),
    password = 'test-only-session';
  const owner = await a('signup', { email: 'one@example.org', password });
  await b('signup', { email: 'two@example.org', password });
  await demo('demo');
  const query = { city: 'Hyderabad, India', category: 'Dentists', radius: 5, count: 25 };
  await demo('leadSearch', query, true);
  await b('leadFile', { csv, workspace: owner.id }, true);
  await a('leadSearch', { ...query, category: 'anything");out;' }, true);
  await a('leadSearch', query);
  let state = await a('state');
  assert.equal(state.finder.rows[0].osm, 'node/12');
  assert.equal(state.finder.rows[0].email, 'info@firm.example');
  assert.equal((await b('state')).finder, undefined);
  await a('leadSearch', { ...query, category: 'Pharmacies', replace: true }, true);
  assert.equal((await a('state')).finder.rows[0].company, 'Clinic');
  await a('leadSearch', { ...query, replace: true, lookup: 'name', term: 'Dental' });
  const nearby = (await a('state')).finder.rows;
  assert.equal(nearby.length, 1);
  assert.equal(nearby[0].osm, 'node/19');
  await a('leadFile', { csv }, true);
  await a('leadFile', { csv, replace: true });
  state = await a('state');
  const ids = state.finder.rows.map((r) => r.id);
  const saved={...query,radius:'5',count:'25'};
  await a('leadSaveSearch',saved);
  await a('state');
  await a('leadSaveSearch',saved,true);
  await a('leadProfile',{markets:'metalworking',signals:'supplier day',rate:'0.01'});
  await a('state');
  await a('leadEdit',{...state.finder.rows[0],researchText:'Metalworking supplier day. CEO: Tina Shah'});
  state=await a('state');
  assert.equal(state.finder.rows[0].insight.score,80);
  assert.equal((await b('state')).buyerProfile,undefined);
  await a('leadDecision',{id:ids[0],decision:'Shortlist'});
  assert.equal((await a('state')).finder.rows[0].decision,'Shortlist');
  await a('leadQualify', { ids, offer: 'Example' }, true);
  await a('saveLocalKey', { provider: 'openai', secret: 'sk-' + 'test'.repeat(9) });
  await a('leadQualify', { ids, offer: 'Example' });
  state = await a('state');
  assert.equal(state.finder.rows[0].ai.score, 72);
  await a('leadEdit', { ...state.finder.rows[0], name: 'Jo', note: 'Opening', verdict: 'valid' });
  await a('state');
  const added = await a('leadAdd', { ids });
  assert.equal(added.added.length, 3);
  state = await a('state');
  assert.equal(state.people.length, 3);
  assert.equal(state.people.filter(p=>p.email).length,2);
  const phoneOnly=state.people.find(p=>!p.email);
  assert.equal(phoneOnly.phone,list.rows[2].phone);
  await a('campaign',{ids:[phoneOnly.id],name:'Invalid',offer:'test'},true);
  assert(!state.live);
  assert(state.people.every((p) => !p.verdict));
  assert.equal(state.people.find((p) => p.name === 'Jo').note, 'Opening');
  await a('leadAdd', { ids }, true);
  const id = state.people.find(p=>p.email).id;
  await a('block', { id });
  await a('leadAdd', { ids }, true);
  assert((await a('state')).people.find((p) => p.id === id).blocked);
  await a('leadClear', { confirm: true });
  state = await a('state');
  assert(!state.finder);
  assert.equal(state.finderSearches.length,1);
  assert.equal(state.people.find(p=>p.name==='Jo').buyerEvidence.people[0].name,'Tina Shah');
  await a('leadForgetSearch',{id:state.finderSearches[0].id});
  assert.equal((await a('state')).finderSearches.length,0);
  assert.equal(state.people.length, 3);
  assert.equal((await b('state')).people.length, 0);
  console.log(
    'PASS Lead Finder search, provider failures, CSV, isolation, website checks, AI, suppression and import (offline fixtures)',
  );
} finally {
  if (proc.exitCode === null) proc.kill();
}
