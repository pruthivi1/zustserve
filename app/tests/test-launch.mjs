import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';

const dir=mkdtempSync(join(tmpdir(),'relaydesk-launch-'));
const origin='https://sales.fixture.org';
const endpoint='http://127.0.0.1:43581';
const server=spawn(process.execPath,[fileURLToPath(new URL('../backend/server.mjs',import.meta.url))],{
  env:{PORT:'43581',HOST:'127.0.0.1',ORIGIN:origin,DATA_DIR:dir,TRIAL_DAYS:'30',SUPPORT_EMAIL:'help@example.org',SystemRoot:process.env.SystemRoot},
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
  // Force trial expiry; simulate a legacy workspace without currency metadata.
  db.prepare("UPDATE spaces SET data=json_remove(json_set(data,'$.trialEndsAt',1),'$.pipelineCurrency') WHERE id=?").run(id);
  db.close();
  await call('state');
  assert.equal(state.trialActive,false);
  assert.equal(state.pro,false);
  assert.equal(state.people.length,101);
  assert.equal(state.pipelineCurrency,'USD');
  await call('import',{csv:'name,email,company\nNew,new@example.org,Example'},400);
  const exported=await call('salesExport');
  assert.equal(exported.data.pipelineCurrency,'USD');
  assert.equal(exported.data.contacts.length,101);
  await call('salesExport');
  await call('salesExport');
  await call('salesExport',{},429);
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
