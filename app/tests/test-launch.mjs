import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';

import {approve} from '../backend/upi.mjs';
import {trialPolicy,workspaceTrial,access} from '../backend/access.mjs';
const days=trialPolicy('2027-01-01',0);
const start=Date.parse('2027-01-01T00:00:00+05:30');
const cutoff=start+30*86400000;
assert.equal(days(start-1),0);
assert.equal(days(start),30);
assert.equal(days(cutoff-1),30);
assert.equal(days(cutoff),14);
assert.throws(()=>trialPolicy('2027-02-29',0));
const early=workspaceTrial(cutoff-1,days(cutoff-1));
const late=workspaceTrial(cutoff,days(cutoff));
assert.equal(late.trialEndsAt,cutoff+14*86400000);
assert.equal(access(early,false,late.trialEndsAt).trialActive,true);
assert.equal(access(late,false,late.trialEndsAt).readOnly,true);
assert.equal(access({},false).readOnly,false);
const dir=mkdtempSync(join(tmpdir(),'relaydesk-launch-'));
const origin='https://sales.fixture.org';
const endpoint='http://127.0.0.1:43581';
const server=spawn(process.execPath,[fileURLToPath(new URL('../backend/server.mjs',import.meta.url))],{
  env:{PORT:'43581',HOST:'127.0.0.1',ORIGIN:origin,DATA_DIR:dir,UPI_ID:'demo@example',TRIAL_DAYS:'30',SUPPORT_EMAIL:'help@example.org',SystemRoot:process.env.SystemRoot},
  stdio:['ignore','pipe','inherit']
});
const stop=once(server,'exit');
let cookie='',state={};
async function call(action,fields={},expected=200){
  const res=await fetch(endpoint+'/api',{method:'POST',headers:{origin,'content-type':'application/json',cookie},body:JSON.stringify({action,rev:state.rev,context:state.context,...fields})});
  const data=await res.json();
  assert.equal(res.status,expected,data.error);
  const next=res.headers.get('set-cookie');
  if(next)cookie=next.split(';')[0];
  if(data.auth)state=data;
  else if(data.rev!==undefined)state.rev=data.rev;
  return {res,data};
}
try{
  await Promise.race([once(server.stdout,'data'),stop.then(()=>{throw Error('Fixture failed to start');})]);
  for (const page of ['privacy','terms','support']) {
    const response = await fetch(endpoint+'/'+page);
    assert.equal(response.status,200);
    const html = await response.text();
    assert.match(html,/Zustserve/);
    if (page === 'support') assert.match(html,/mailto:help@example.org/);
  }
  const get=path=>fetch(endpoint+path,{redirect:'manual'});
  const xml=await (await get('/sitemap.xml')).text();
  const urls=[...xml.matchAll(/<loc>https:\/\/zustserve\.com([^<]+)<\/loc>/g)].map(m=>m[1]);
  assert.equal(new Set(urls).size,25);
  const titles=new Set(), descriptions=new Set(), links=new Set();
  for(const path of urls) {
    const response=await get(path);
    assert.equal(response.status,200,path);
    const html=await response.text();
    assert.ok(html.includes('rel="canonical" href="https://zustserve.com'+path+'"'),path);
    assert.equal((html.match(/<h1[ >]/g)||[]).length,1,path);
    const title=html.match(/<title>([^<]+)<\/title>/)[1];
    const desc=html.match(/name="description" content="([^"]+)"/)[1];
    assert.ok(!titles.has(title)&&!descriptions.has(desc),path);
    titles.add(title); descriptions.add(desc);
    const schema=JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    assert.ok(schema['@type']||schema['@graph']);
    for(const m of html.matchAll(/(?:href|src)="(\/[^"#]*)/g)) links.add(m[1]);
    if(path==='/pricing') assert.ok(html.includes('30 days free')&&html.includes('₹199')&&html.includes('₹499'));
  }
  for(const path of links) assert.equal((await get(path)).status,200,path);
  assert.ok((await (await get('/robots.txt')).text()).includes('Sitemap: https://zustserve.com/sitemap.xml'));
  for(const [path,target] of [['/login','/'],['/login/','/'],['/pricing/','/pricing']]){
    const r=await get(path);
    assert.equal(r.status,301);assert.equal(r.headers.get('location'),target);
  }
  assert.equal((await get('/missing-page')).status,404);
  for(const kind of ['trial_click','demo_click']){
    const url=endpoint+'/events/'+kind;
    assert.equal((await fetch(url,{method:'POST',headers:{origin}})).status,204);
    assert.equal((await fetch(url,{method:'POST',headers:{origin:'https://wrong.example'}})).status,403);
  }
  console.log('PASS 25 sitemap URLs, internal links, metadata, schema, redirects and click counters');
  const creds={email:'pilot@example.org',password:'launch-fixture-password'};
  const signup=await call('signup',creds);
  assert.equal(signup.res.headers.get('x-frame-options'),'DENY');
  assert.match(signup.res.headers.get('strict-transport-security'),/max-age=31536000/);
  assert.match(signup.res.headers.get('permissions-policy'),/camera=\(\)/);
  assert.match(signup.res.headers.get('set-cookie'),/Secure/);
  assert.equal(state.pipelineCurrency,'INR');
  assert.equal(state.whatsappEnabled,false);
  assert.equal(state.trialActive,true);
  assert.equal(state.paid,false);
  assert.equal(state.pro,true);
  assert.ok(Math.abs(state.trialEndsAt-Date.now()-30*86400000)<5000);
  const csv='name,email,company\n'+Array.from({length:101},(_,i)=>'Buyer '+i+',buyer'+i+'@example.org,Example').join('\n');
  await call('import',{csv});
  assert.equal(state.people.length,101);
  const id=state.id;
  await call('waDraft',{id:state.people[0].id},403);
  await call('waPermission',{id:state.people[0].id,confirm:'yes',source:'test'},403);
  assert.equal((await fetch(endpoint+'/whatsapp/12345678')).status,404);
  const db=new DatabaseSync(join(dir,'relay.db'));
  for(const event of ['workspace_created','demo_click','trial_click'])
    assert.equal(db.prepare('SELECT sum(total) n FROM conversion_counts WHERE event=?').get(event).n,1);
  // Force trial expiry; simulate a legacy workspace without currency metadata.
  db.prepare("UPDATE spaces SET data=json_remove(json_set(data,'$.trialEndsAt',1),'$.pipelineCurrency') WHERE id=?").run(id);
  db.close();
  await call('state');
  assert.equal(state.trialActive,false);
  assert.equal(state.pro,false);
  assert.equal(state.people.length,101);
  assert.equal(state.pipelineCurrency,'USD');
  await call('import',{csv:'name,email,company\nNew,new@example.org,Example'},402);
  assert.equal(state.readOnly,true);
  await call('invite',{recipient:'test@example.org'},402);
  await call('leadSearch',{paid:true},402);
  await call('settings',{paid:true},402);
  const exported=await call('salesExport');
  assert.equal(exported.data.pipelineCurrency,'USD');
  assert.equal(exported.data.contacts.length,101);
  await call('salesExport');
  await call('salesExport');
  await call('salesExport',{},429);
  const paidDb=new DatabaseSync(join(dir,'relay.db'));
  assert.equal(state.manualPayment.upi,'demo@example');
  assert.throws(()=>approve(paidDb,id,'professional',199,'100000000001'),/amount/);
  const at=Date.now();
  approve(paidDb,id,'starter',199,'100000000001',at);
  assert.throws(()=>approve(paidDb,id,'starter',199,'100000000001',at),/Already/);
  assert.throws(()=>approve(paidDb,id,'professional',499,'100000000002',at),/change plans/);
  await call('state');
  assert.equal(state.planName,'Starter');
  assert.equal(state.seatLimit,2);
  assert.equal(state.paidUntil,at+30*86400000);
  approve(paidDb,id,'starter',199,'100000000002',at+1);
  await call('state');
  assert.equal(state.paidUntil,at+60*86400000);
  paidDb.prepare("INSERT INTO users VALUES('teammate@example.org','test',?,0)").run(id);
  await call('invite',{recipient:'another@example.org'},400);
  paidDb.prepare('UPDATE manual_payments SET ends=1 WHERE space=?').run(id);
  await call('state');
  assert.equal(state.readOnly,true);
  approve(paidDb,id,'professional',499,'100000000003');
  await call('state');
  assert.equal(state.seatLimit,5);
  for(let i=0;i<3;i++) paidDb.prepare("INSERT INTO users VALUES(?,'test',?,0)").run('extra'+i+'@example.org',id);
  await call('invite',{recipient:'sixth@example.org'},400);
  assert.equal(state.planName,'Professional');
  paidDb.close();
  await call('state');
  assert.equal(state.readOnly,false);
  await call('import',{csv:'name,email,company\nNew,new@example.org,Example'});
  assert.equal(state.people.length,102);
  const loggedOut=await call('logout');
  assert.match(loggedOut.res.headers.get('set-cookie'),/Secure/);
  assert.equal((await call('login',creds)).data.auth,true);
  await call('logout');
  for(let i=0;i<9;i++)await call('login',{...creds,password:'wrong-password-fixture'},400);
  await call('login',creds,429);
  console.log('PASS launch trial, expiry, preserved contacts, currency, disabled WhatsApp, security headers, Secure logout, login/export limits');
}finally{
  server.kill();
  await stop;
  rmSync(dir,{recursive:true,force:true});
}
