import assert from 'node:assert/strict';
import { once } from 'node:events';
import { spawn,execFileSync,spawnSync } from 'node:child_process';
import {mkdtempSync,writeFileSync,readFileSync,readdirSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {deployment} from '../backend/pilot.mjs';
import {copyVerifiedSnapshot} from '../scripts/offsite-copy.mjs';
import {businessExport} from '../backend/workspace-export.mjs';

const dir=mkdtempSync(join(tmpdir(),'relaydesk-pilot-'));
const env={
  SystemRoot:process.env.SystemRoot, DATA_DIR:dir, PORT:'43471',
  CLIENT_PILOT:'true',ALLOW_DEMO:'false',ALLOW_SIGNUPS:'false',
  ORIGIN:'https://example.org',PILOT_OWNERS:'owner@example.org,partner@example.org',
  AUTH_FROM:'security@example.org',AUTH_MAIL_KEY:'mock',VERIFY_SIGNUPS:'true'
};
const script=name=>fileURLToPath(new URL('../'+name+'.mjs',import.meta.url));
assert.equal(deployment(env).issues.length,0);
assert(deployment({...env,ORIGIN:'http://localhost:1234',ALLOW_DEMO:'true'}).issues.length>=2);
const sampleExport=businessExport({name:'Test',people:[],mail:[{id:'m',body:'hello',accessToken:'secret-token'}],
  connector:{digest:'secret-digest'},formCode:'secret-form'});
assert.equal(sampleExport.messages[0].body,'hello');
assert(!JSON.stringify(sampleExport).includes('secret-'));
const fixture=join(dir,'fixture.mjs');
writeFileSync(fixture,`import {writeFileSync} from 'node:fs';
globalThis.fetch=async(url,opts)=>{
  if(new URL(url).hostname!=='api.resend.com')throw Error('Offline fixture');
  writeFileSync(process.env.DATA_DIR+'/pin',JSON.parse(opts.body).text.match(/[0-9]{8}/)[0]);
  return Response.json({id:'test'});
};`);
const proc=spawn(process.execPath,['--import',pathToFileURL(fixture).href,script('backend/server')],{env,stdio:['ignore','pipe','inherit']});
function client(){
  let cookie='',rev,context;
  return async(action,values={},failure=false)=>{
    const r=await fetch('http://127.0.0.1:'+env.PORT+'/api',{method:'POST',headers:{
      origin:env.ORIGIN,cookie,'content-type':'application/json'},body:JSON.stringify({action,rev,context,...values})});
    const result=await r.json();
    if(failure){assert(result.error,action+' should fail');return;}
    assert.equal(result.error,undefined,result.error);
    if(r.headers.get('set-cookie')){
      assert.match(r.headers.get('set-cookie'),/Secure/);
      cookie=r.headers.get('set-cookie').split(';')[0];
    }
    rev=result.rev??rev;
    context=result.context??context;
    return result;
  };
}
const password='only-test-password',owner=client(),member=client(),other=client(),second=client();
async function register(send,email,invite){
  await send('sendCode',{email,purpose:'signup'});
  const code=readFileSync(join(dir,'pin'),'utf8');
  return send('signup',{email,password,invite,code});
}
try{
  await Promise.race([once(proc.stdout,'data'),once(proc,'exit').then(()=>{throw Error('Pilot startup failed');})]);
  await owner('demo',{},true);
  await owner('signup',{email:'stranger@example.org',password},true);
  const skipped=await owner('sendCode',{email:'stranger@example.org',purpose:'signup'});
  assert.match(skipped.notice,/approved workspace owners/);
  assert(!readdirSync(dir).includes('pin'));
  const approved=await owner('sendCode',{email:'owner@example.org',purpose:'signup'});
  assert.deepEqual(approved,skipped);
  const first=await owner('signup',{email:'owner@example.org',password,code:readFileSync(join(dir,'pin'),'utf8')});
  assert(first.owner && first.pilotStatus.pilot);
  await owner('invite',{},true);
  const recipient='member@example.org';
  const old=(await owner('invite',{recipient})).invite;
  await owner('cancelInvite');
  await member('signup',{email:recipient,password,invite:old},true);
  const invite=(await owner('invite',{recipient})).invite;
  await member('signup',{email:'wrong@example.org',password,invite},true);
  const joined=await register(member,recipient,invite);
  assert(!joined.owner && joined.id===first.id && !joined.pilotStatus);
  await member('salesExport',{},true);
  await member('businessExport',{},true);
  await member('autoEnable',{},true);
  await member('cancelInvite',{},true);
  const separate=await register(other,'partner@example.org');
  assert.notEqual(separate.id,first.id);
  await other('import',{context:first.context,name:'Wrong',company:'Test',phone:'9988776655'},true);
  assert.equal((await other('state')).people.length,0);
  await second('login',{email:'owner@example.org',password});
  await owner('endOtherSessions');
  assert.equal((await second('state')).auth,false);
  await owner('setupGuide',{hidden:true});
  let s=await owner('import',{name:'Customer',company:'Tools',email:'contact@example.org'});
  assert(s.guideHidden);
  s=await owner('campaign',{name:'Example',offer:'Test',ids:[s.people[0].id]});
  const msg=s.mail[0];
  await owner('review',{id:msg.id,body:msg.body,subject:msg.subject,choice:'Approve'});
  const out=await owner('salesExport');
  assert.equal(out.contacts.length,1);
  await owner('formEnable');
  const access=await owner('connectorIssue',{mode:'suggest'});
  const business=await owner('businessExport');
  assert.equal(business.format,'relaydesk-business-records');
  assert.equal(business.version,1);
  assert.equal(business.contacts[0].email,'contact@example.org');
  assert(business.messages.some(m=>m.id===msg.id && m.body===msg.body));
  assert(!JSON.stringify(business).includes(access.connectorKey));
  assert(!JSON.stringify(business).includes(access.enquiryUrl));
  assert(!business.connector && !business.formCode && !business.members);
  const otherExport=await other('businessExport');
  assert.equal(otherExport.contacts.length,0);
  assert.equal(otherExport.messages.length,0);
  await owner('setupGuide',{hidden:false});
  assert(!out.context && !out.members && !out.mail);
  assert.equal((await other('salesExport')).contacts.length,0);
  for(let i=0;i<80;i++){
    s=await owner('state');
    if(s.pilotStatus.backup.last)break;
    await new Promise(r=>setTimeout(r,150));
  }
  assert(s.pilotStatus.backup.last,'Expected verified automatic snapshot');
  const ready=()=>fetch('http://127.0.0.1:'+env.PORT+'/ready');
  assert.equal((await ready()).status,200);
  const run=(name,args=[])=>execFileSync(process.execPath,[script('scripts/'+name),...args],{env,encoding:'utf8'});
  assert.match(run('preflight'),/Local pilot checks passed/);
  await owner('leadFile',{workspace:first.id,csv:'title,emails\nDemo,info@example.org'});
  await owner('state');
  await owner('autoSave',{source:'list',time:'23:59',sites:0,ai:0,minimum:0,limit:2,offer:'Example'});
  await owner('autoEnable');
  const snapshot=run('backup').trim().split('Verified snapshot saved at ')[1];
  assert(readdirSync(join(dir,'backups')).length>=2);
  const dest=join(dir,'recovery');
  assert(!readdirSync(join(dir,'backups')).some(n=>n.startsWith('.recovery-')));
  assert.match(run('restore',[snapshot,dest]),/verified paused copy/);
  assert.notEqual(spawnSync(process.execPath,[script('scripts/restore'),snapshot,dest],{env}).status,0);
  const db=new DatabaseSync(join(dest,'relay.db'),{readOnly:true});
  assert.equal(db.prepare('SELECT count(*) n FROM sessions').get().n,0);
  assert(db.prepare('SELECT data FROM spaces').all().every(row=>JSON.parse(row.data).paused));
  assert.equal(JSON.parse(db.prepare('SELECT data FROM spaces WHERE id=?').get(first.id).data).automation.enabled,false);
  assert.equal(db.prepare('SELECT count(*) n FROM contacts').get().n,1);
  assert.equal(db.prepare('SELECT status FROM messages WHERE id=?').get(msg.id).status,'Review');
  db.close();
  assert.equal((await owner('state')).mail.find(m=>m.id===msg.id).status,'Scheduled');
  const testFolder=join(dir,'backups');
  const badCopy=join(testFolder,readdirSync(testFolder).find(n=>n.startsWith('relay-auto-')));
  const mirror=join(dir,'mirror');
  mkdirSync(mirror);
  assert.throws(()=>copyVerifiedSnapshot(badCopy,mirror),/separate filesystem/);
  const copied=copyVerifiedSnapshot(badCopy,mirror,()=>true);
  assert.deepEqual(readFileSync(copied),readFileSync(badCopy));
  assert.throws(()=>copyVerifiedSnapshot(badCopy,mirror,()=>true),/already exists/);
  assert(!readdirSync(mirror).some(n=>n.startsWith('.recovery-')));
  const corrupt=join(testFolder,'relay-auto-2026-01-01T00-00-00-000Z.db');
  writeFileSync(corrupt,'damaged');
  assert.throws(()=>copyVerifiedSnapshot(corrupt,mirror,()=>true));
  assert(!readdirSync(mirror).includes('relay-auto-2026-01-01T00-00-00-000Z.db'));
  writeFileSync(badCopy,'invalid snapshot in private test directory');
  assert.equal((await ready()).status,503);
  assert.equal((await fetch('http://127.0.0.1:'+env.PORT+'/health')).status,200);
  assert.equal(spawnSync(process.execPath,[script('scripts/preflight')],{env}).status,1);
  console.log('PASS pilot registration, restricted invitations, session revocation, workspace exports, automatic backup, preflight and safe restore');
}finally{proc.kill();}
