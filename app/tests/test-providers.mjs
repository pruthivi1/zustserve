import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { day, classify, nextStatus, prepareSequence } from '../backend/workflow.mjs';

const now = Date.now();
const previous = { pid: 't', cid: 'one', step: 1, status: 'Sent', at: now };
const follow = { pid: 't', cid: 'one', step: 2, status: 'Scheduled', due: now, waitDays: 3 };
const space = {
  campaigns: [],
  people: [{ id: 't', stage: 'New', verdict: 'valid' }],
  mail: [previous, follow],
  address: 'Test only',
};
assert.equal(nextStatus(space, follow, false, now + day), 'Wait');
assert.equal(nextStatus(space, follow, false, now + day * 3), 'Ready');
assert.equal(
  nextStatus(space, { ...follow, liveApproved: true }, true, now + day * 4),
  'Cancelled',
);
assert.equal(nextStatus({ ...space, paused: true }, follow, false, now + day * 4), 'Wait');
assert.equal(nextStatus(space, follow, true, now + day * 4), 'Review');
assert.equal(classify('Yes, send pricing.\n> Reply unsubscribe to opt out.'), 'Interested');
assert.equal(classify('Remove me'), 'Opt out');
assert.equal(
  prepareSequence({ name: 'Rowan Chen', company: 'Wave' }, 'Offer', {
    step1: 'Hello {{first}} at {{company}}!',
  })[0].body,
  'Hello Rowan at Wave!',
);

const dir = mkdtempSync(join(tmpdir(), 'relaydesk-stub-'));
const origin = 'http://127.0.0.1:43183';
const file = join(dir, 'connections.json');
writeFileSync(file, '{}');
const fixture = join(dir, 'offline.mjs');
// Only the isolated test server loads this fixture. Never make external requests.
writeFileSync(
  fixture,
  `
globalThis.fetch=async (url,options)=>{
 let u=new URL(url)
 if(u.hostname==='api.hunter.io'&&u.searchParams.get('api_key')==='mock-search'){
  if(u.pathname.endsWith('domain-search'))return Response.json({data:{organization:'Wave',emails:[{first_name:'Rowan',last_name:'Chen',value:'rowan@example.com'}]}})
  if(u.pathname.endsWith('email-verifier'))return Response.json({data:{status:'valid'}})
 }

 if(u.hostname==='mapi.indiamart.com' && u.searchParams.get('glusr_crm_key')==='mock-india' && u.searchParams.get('start_time') && u.searchParams.get('end_time')){
  const row={UNIQUE_QUERY_ID:'101',SENDER_MOBILE:'+919876543210',SENDER_NAME:'Test',SENDER_COMPANY:'Factory',QUERY_PRODUCT_NAME:'Tool',QUERY_MESSAGE:'Please share a quote'};
  return Response.json({CODE:200,RESPONSE:[row,row,{...row,UNIQUE_QUERY_ID:'102'},{...row,UNIQUE_QUERY_ID:'103'},{}]})
 }
 let body=JSON.parse(options.body)
 if(u.hostname==='api.openai.com'&&options.headers.Authorization==='Bearer mock-ai'){
  const input=JSON.parse(body.messages[1].content)
  if(input.request==='Trial request')return Response.json({choices:[{message:{content:JSON.stringify({review:false,question:'Which application should the demo cover?'})}}]})
  const out=input.note?{next:'Call buyer',draft:'What quantity do you need?'}:input.people?{[input.people[0].id]:'Hello Rowan, short introduction.'}:{body:'Sure, I can send an example.'}
  return Response.json({choices:[{message:{content:JSON.stringify(out)}}]})
 }
 if(u.hostname==='api.resend.com'&&options.headers.Authorization==='Bearer mock-mail'&&body.to[0]==='rowan@example.com'&&body.text.includes('Reply unsubscribe')&&options.headers['Idempotency-Key']){
   return Response.json({id:'mock-delivery'})
 }
 throw Error('Unexpected external request')
}
`,
);
let server;
async function start() {
  const { pathToFileURL } = await import('node:url');
  server = spawn(process.execPath, ['--import', pathToFileURL(fixture).href, fileURLToPath(new URL('../backend/server.mjs', import.meta.url))], {
    env: {
      SystemRoot: process.env.SystemRoot,
      PORT: '43183', ENABLE_WHATSAPP: 'true',
      DATA_DIR: dir,
      CONNECTIONS_FILE: file,
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  await Promise.race([
    once(server.stdout, 'data'),
    once(server, 'exit').then(() => {
      throw Error('Test server stopped before startup');
    }),
  ]);
}
async function stop() {
  if (server?.exitCode === null && server.signalCode === null) {
    let exit = once(server, 'exit');
    server.kill();
    await exit;
  }
}
let cookie = '',
  rev = 0;
async function call(action, body = {}, error = false) {
  let r = await fetch(origin + '/api', {
    method: 'POST',
    headers: { origin, cookie, 'content-type': 'application/json' },
    body: JSON.stringify({ action, rev, ...body }),
  });
  let result = await r.json();
  if (error) {
    assert(result.error);
    return;
  }
  assert.equal(result.error, undefined, result.error);
  if (r.headers.get('set-cookie')) cookie = r.headers.get('set-cookie').split(';')[0];
  if (result.rev != null) rev = result.rev;
  return result;
}
try {
  await start();
  const a = await call('signup', { email: 'team@example.com', password: 'testPassword123' });
  await stop();
  const token = 'fixture-token-not-for-real-usage-only';
  writeFileSync(
    file,
    JSON.stringify({
      [a.id]: {
        live: true,
        from: 'sender@example.com',
        mailKey: 'mock-mail',
        aiKey: 'mock-ai',
        hunterKey: 'mock-search',
        indiaKey:'mock-india',
        waPhoneId:'12345678',
        waVerifyToken:'verification-key-test-only-123456789',
        waAppSecret:'mock-secret-test-only',
        inboundToken: token,
        enquiryToken:'mock-enquiry-key-for-testing-only-12345',
      },
    }),
  );
  await start();
  const state = await call('state');
  assert(state.live && state.ai && state.hunter);
  assert(!JSON.stringify(state).includes('mock-'));
  await call('settings', { name: 'Team', address: 'Test address', cap: 5 });
  let s = await call('discover', { domain: 'example.com' });
  const id = s.people[0].id;
  s = await call('campaign', {
    ai: true,
    ids: [id],
    name: 'Demo',
    offer: 'Improve your workflow.',
  });
  let m = s.mail[0];
  assert.equal(m.body, 'Hello Rowan, short introduction.');
  const approve = { id: m.id, body: m.body, subject: m.subject, choice: 'Approve' };
  await call('review', approve, true);
  await call('verify', { id });
  await call('review',approve,true);
  await call('permission',{id,source:'Test signup',confirm:'yes'});
  await call('review', approve);
  // Advance only this isolated fixture's due time instead of changing the system clock.
  const db = new DatabaseSync(join(dir, 'relay.db'));
  db.prepare(
    "UPDATE messages SET data=json_set(data,'$.due',1) WHERE space=? AND status='Scheduled'",
  ).run(a.id);
  db.close();
  for (let n = 0; n < 15; n++) {
    await new Promise((r) => setTimeout(r, 500));
    s = await call('state');
    if (s.mail[0].status === 'Sent') break;
  }
  assert.equal(s.mail[0].providerId, 'mock-delivery');
  const inbound = (id, body, key = token) =>
    fetch(origin + '/inbound', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, from: 'rowan@example.com', body }),
    });
  assert.equal((await inbound('a', 'Fail', 'wrong')).status, 400);
  for (let n = 0; n < 2; n++) assert((await inbound('a', 'Interested. Please send a demo.')).ok);
  s = await call('state');
  assert.equal(s.mail.filter((m) => m.status === 'Received').length, 1);
  assert.equal(s.mail.filter((m) => m.status === 'Cancelled').length, 2);
  assert.equal((await call('suggest', { id })).suggestion, 'Sure, I can send an example.');
  const request=s.salesQueue.find(x=>x.pid===id);
  assert.equal(request.label,'Trial request');
  const prepared=await call('assistantPrepare',{ids:[request.id]});
  assert.match(prepared.salesQueue[0].draft,/application should the demo/);
  assert.equal(prepared.mail.length,s.mail.length);
  await call('assistantPrepare',{ids:[request.id]},true);
  await call('assistantHandled',{id:request.id,handled:true});
  assert.equal((await call('state')).salesQueue.length,0);
  await call('assistantHandled',{id:request.id,handled:false});
  await inbound('b', 'unsubscribe');
  s = await call('state');
  assert(s.people[0].blocked);
  assert.equal(s.salesQueue.length,0);

  assert.deepEqual(await call('jobAdvice',{note:'Requested quote'}),{next:'Call buyer',draft:'What quantity do you need?'});
  await call('pullIndiaMart');
  await call('pullIndiaMart',{},true);
  s=await call('state');
  assert.equal(s.enquiries.length,3);
  assert.equal(s.people.length,1);
  await call('acceptQuery',{query:'101'});
  s=await call('state');
  const buyer=s.people[0];
  assert(!buyer.waConsent && !buyer.optIn);
  assert.equal(s.jobs[0].source,'IndiaMART');
  await call('acceptQuery',{query:'101'},true);
  await call('acceptQuery',{query:'102'});
  s=await call('state');
  assert.equal(s.people.length,2);
  assert.equal(s.jobs.length,2);
  await call('dismissQuery',{query:'103'});
  s=await call('state');
  assert.equal(s.enquiries.length,0);
  const wa={id:buyer.id,body:'Draft'};
  await call('waDraft',wa,true);
  await call('waPermission',{id:buyer.id,source:'Test signup',confirm:'yes'});
  await call('state');
  assert.equal((await call('waDraft',wa)).number,'919876543210');
  await call('waPermission',{id:buyer.id,remove:'yes'});
  await call('state');
  await call('waDraft',wa,true);
  const order={id:s.jobs[0].id,title:'Tool',stage:'Won',amount:'600.25',assignee:s.email,reorder:'2027-03-21'};
  await call('saveJob',{...order,reorder:'2027-02-30'},true);
  s=await call('saveJob',order);
  const booked=s.jobs[0].wonAt;
  s=await call('saveJob',{...order,note:'Edited'});
  assert.equal(s.jobs[0].wonAt,booked);
  const repeat={id:order.id,due:'2027-03-21'};
  s=await call('repeatJob',repeat);
  assert.equal(s.jobs[0].repeatOf,order.id);
  assert.equal(s.jobs[0].amount,'');
  assert.equal(s.jobs[1].reorder,'');
  assert.equal(s.jobs[1].amount,'600.25');
  await call('repeatJob',repeat,true);

  const {createHmac}=await import('node:crypto');
  const waURL=origin+'/whatsapp/12345678';
  const challenge=await fetch(waURL+'?hub.mode=subscribe&hub.verify_token=verification-key-test-only-123456789&hub.challenge=42');
  assert.equal(await challenge.text(),'42');
  const notify=async (text,secret='mock-secret-test-only',phone='12345678')=>{
    const body=JSON.stringify({object:'whatsapp_business_account',entry:[{changes:[{field:'messages',value:{
      metadata:{phone_number_id:phone},messages:[{id:'msg-'+text,from:'919876543210',type:'text',text:{body:text}}]}}]}]});
    return fetch(waURL,{method:'POST',body,headers:{'x-hub-signature-256':'sha256='+createHmac('sha256',secret).update(body).digest('hex')}});
  };
  assert.equal((await notify('bad','forged')).status,400);
  assert((await notify('wrong number',undefined,'11111111')).ok);
  assert((await notify('Pricing?')).ok);
  assert((await notify('Pricing?')).ok);
  assert.equal((await call('state')).waMessages.length,1);
  await call('waPermission',{id:buyer.id,source:'Test signup',confirm:'yes'});
  assert((await notify('STOP')).ok);
  s=await call('state');
  assert(s.people[0].blocked && !s.people[0].waConsent);
  assert.equal(s.waMessages.length,2);
  await call('waDraft',wa,true);
  console.log('PASS signed WhatsApp webhook, deduplication, number routing and STOP');
  console.log('PASS IndiaMART queue and deduplication, WhatsApp consent, AI note review and repeat orders');
  const data={eventId:'lead-123',name:'Ana',company:'Acme',email:'ana@example.org',title:'Pricing'};
  const intake=key=>fetch(origin+'/enquiries',{method:'POST',headers:{authorization:'Bearer '+key,'content-type':'application/json'},body:JSON.stringify(data)});
  assert.equal((await intake(token)).status,401);
  for(let i=0;i<2;i++)assert.equal((await intake('mock-enquiry-key-for-testing-only-12345')).status,200);
  const queue=(await call('state')).enquiries;
  assert.equal(queue.length,1);
  assert.equal(queue[0].source,'Integration');
  const b = await call('signup', { email: 'other@example.com', password: 'anotherPass123' });
  assert(!b.live && !b.ai && !b.hunter && !b.indiaReady && !b.jobs && !b.enquiries);
  await call('discover', { domain: 'example.com' }, true);
  console.log(
    'PASS scheduler, mode boundaries, domain search, verification, drafting, provider handoff, inbound deduplication, opt-out, tenant credentials (all mocked)',
  );
} finally {
  await stop();
}
