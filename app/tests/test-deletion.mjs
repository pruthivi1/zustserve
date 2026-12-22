import assert from 'node:assert/strict';
import {once} from 'node:events';
import {spawn,spawnSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {restore} from '../scripts/restore.mjs';
import {createSnapshot} from '../scripts/scheduled-backup.mjs';
import {day} from '../backend/workflow.mjs';

const dir=mkdtempSync(join(tmpdir(),'relay-delete-'));
const env={SystemRoot:process.env.SystemRoot,DATA_DIR:dir,PORT:'43593'};
const origin='http://127.0.0.1:'+env.PORT;
const script=name=>fileURLToPath(new URL('../'+name+'.mjs',import.meta.url));
const server=spawn(process.execPath,[script('backend/server')],{env,stdio:['ignore','pipe','inherit']});
const password='only-a-fixture';
function client(){
  let cookie='',rev,context;
  return async(action,data={},fail=false)=>{
    const r=await fetch(origin+'/api',{method:'POST',headers:{cookie,origin,'content-type':'application/json'},
      body:JSON.stringify({action,context,rev,...data})});
    const result=await r.json();
    if(fail){assert(result.error,action);return;}
    assert(!result.error,result.error);
    if(r.headers.get('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];
    rev=result.rev;context=result.context;
    return result;
  };
}
const owner=client(),member=client(),other=client();
let id,otherId,reference;
const cli=(...args)=>spawnSync(process.execPath,[script('scripts/delete-workspace'),id,...args],{env,encoding:'utf8'});
const remove=()=>cli('--confirm',reference);
try{
  await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Startup failed');})]);
  id=(await owner('signup',{email:'one@example.org',password})).id;
  otherId=(await other('signup',{email:'two@example.org',password})).id;
  await other('import',{email:'keep@example.org',name:'Keep',company:'Test'});
  const recipient='member@example.org';
  const {invite}=await owner('invite',{recipient});
  await member('signup',{email:recipient,password,invite});
  const ask={workspace:id,confirm:'DELETE',current:password};
  await member('requestDeletion',ask,true);
  await other('requestDeletion',ask,true);
  await owner('state');
  await owner('requestDeletion',{...ask,current:'wrong'},true);
  await owner('requestDeletion',{...ask,confirm:'no'},true);
  await owner('requestDeletion',{...ask,rev:-1},true);
  const contact=await owner('import',{email:'drop@example.org',name:'Drop',company:'Test'});
  await owner('campaign',{ids:[contact.people[0].id],name:'Test',offer:'Test'});
  const first=await owner('requestDeletion',ask);
  assert(first.paused && first.deletionRequest);
  assert(!(await member('state')).deletionRequest);
  await owner('pause',{},true);
  await owner('autoEnable',{},true);
  const cancel={workspace:id,reference:first.deletionRequest.reference};
  await member('cancelDeletion',cancel,true);
  const cancelled=await owner('cancelDeletion',cancel);
  assert(cancelled.paused && !cancelled.deletionRequest);
  assert.match(cli().stderr,/No valid owner request/);
  reference=(await owner('requestDeletion',ask)).deletionRequest.reference;
  await owner('cancelDeletion',cancel,true);
  assert(JSON.parse(cli().stdout).blockers.includes('24-hour waiting period'));
  assert.match(remove().stderr,/busy|locked/i);
}finally{
  if(server.exitCode===null){const stopped=once(server,'exit');server.kill();await stopped;}
}
const open=()=>new DatabaseSync(join(dir,'relay.db'));
function edit(work){const db=open();try{work(db);}finally{db.close();}}
function age(days){
  edit(db=>{
    const at=Date.now()-days*day;
    db.prepare("UPDATE spaces SET data=json_set(data,'$.deletionRequest.requested',?,'$.deletionRequest.eligible',?,'$.deletionRequest.expires',?) WHERE id=?")
      .run(at,at+day,at+7*day,id);
  });
}
assert.match(remove().stderr,/waiting period/);
age(8);
assert.match(remove().stderr,/Expired/);
age(2);
assert.match(cli('--confirm',otherId).stderr,/does not match/);
edit(db=>{
  db.prepare('UPDATE spaces SET paid=1 WHERE id=?').run(id);
  db.exec("INSERT INTO codes VALUES('one@example.org','reset','test',1234,0)");
  db.prepare('INSERT INTO booking_links VALUES(?,?,?,?,?)').run('demo',id,'a','[]',123);
  db.prepare('INSERT INTO inbox_link(space,secret) VALUES(?,?)').run(id,'fixture');
  db.prepare('INSERT INTO connector_activity(space,event) VALUES(?,?)').run(id,'fixture');
  const path=join(dir,'test.db');
  createSnapshot(db,path);
  const recovered=new DatabaseSync(restore(path,join(dir,'copy')));
  assert(!JSON.parse(recovered.prepare('SELECT data FROM spaces WHERE id=?').get(id).data).deletionRequest);
  recovered.close();
});
assert.match(remove().stderr,/subscription/);
edit(db=>db.prepare('UPDATE spaces SET paid=0 WHERE id=?').run(id));
const keys=join(dir,'local-providers.json');
writeFileSync(keys,JSON.stringify({[id]:'fixture'}));
assert.match(remove().stderr,/provider entry/);
writeFileSync(keys,'{}');
edit(db=>db.exec("CREATE TRIGGER stop_delete BEFORE DELETE ON spaces BEGIN SELECT RAISE(ABORT,'fixture rollback'); END"));
const before=JSON.parse(cli().stdout);
assert.equal(before.counts.users,2);
assert.equal(before.counts.sessions,2);
assert.match(remove().stderr,/fixture rollback/);
assert.deepEqual(JSON.parse(cli().stdout),before);
edit(db=>db.exec('DROP TRIGGER stop_delete'));
assert.equal(JSON.parse(remove().stdout).deleted,id);
assert.equal(remove().status,1);
edit(db=>{
  for(const table of ['users','contacts','spaces','sessions']){
    assert.equal(db.prepare('SELECT count(*) n FROM '+table).get().n,1);
  }
  for(const table of ['codes','campaigns','messages','invites','booking_links','inbox_link','connector_activity'])
    assert.equal(db.prepare('SELECT count(*) n FROM '+table).get().n,0);
  assert.equal(db.prepare('SELECT space FROM contacts').get().space,otherId);
  assert.equal(db.prepare('SELECT email FROM sessions').get().email,'two@example.org');
});
console.log('PASS workspace owner request, cancellation, offline lock, expiry, restore, rollback and tenant isolation');
