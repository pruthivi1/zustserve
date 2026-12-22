// Local fixture only. Exercise the authenticated API and restore the measured dataset.
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempSync,readdirSync,statSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {restore} from '../scripts/restore.mjs';

const dir=mkdtempSync(join(tmpdir(),'relaydesk-bench-'));
const origin='http://127.0.0.1:43652';
const file=name=>fileURLToPath(new URL('../'+name+'.mjs',import.meta.url));
const env={SystemRoot:process.env.SystemRoot,HOST:'127.0.0.1',PORT:'43652',DATA_DIR:dir};
const server=spawn(process.execPath,[file('backend/server')],{env,stdio:['ignore','pipe','inherit']});
const stopped=once(server,'exit');
let measured=false;
const samples={state:[],deal:[]};
let bytes=0;
function client(){
  let cookie='',rev;
  return async(action,data={})=>{
    const start=performance.now();
    const response=await fetch(origin+'/api',{method:'POST',headers:{origin,cookie,'content-type':'application/json'},
      body:JSON.stringify({action,rev,...data}),signal:AbortSignal.timeout(15000)});
    const raw=await response.text();
    const state=JSON.parse(raw);
    assert.equal(response.status,200,state.error);
    assert.ok(!state.error,state.error);
    rev=state.rev;
    cookie=response.headers.get('set-cookie')?.split(';')[0]??cookie;
    if(measured){samples[action].push(performance.now()-start);bytes+=Buffer.byteLength(raw);}
    return state;
  };
}
try{
  await Promise.race([once(server.stdout,'data'),stopped.then(()=>{throw Error('Fixture failed to start');})]);
  const actors=[];
  for(let i=0;i<8;i++){
    const call=client();
    const initial=await call('demo');
    const csv='name,email,company\n'+Array.from({length:500-initial.people.length},(_,j)=>
      'Buyer '+j+',buyer'+j+'@example.org,Example').join('\n');
    const state=await call('import',{csv});
    assert.equal(state.people.length,500);
    actors.push({call,id:state.people[0].id,space:state.id});
  }
  measured=true;
  const start=performance.now();
  await Promise.all(actors.map(async({call,id,space})=>{
    for(let i=0;i<50;i++){
      const response=i%5===0?await call('deal',{id,stage:'Meeting',value:100+i}):await call('state');
      assert.equal(response.id,space);
      assert.equal(response.people.length,500);
    }
  }));
  const seconds=(performance.now()-start)/1000;
  measured=false;
  const backupStart=performance.now();
  execFileSync(process.execPath,[file('scripts/backup')],{env,stdio:'pipe'});
  const backupMs=performance.now()-backupStart;
  const snapshots=join(dir,'backups');
  const snapshot=join(snapshots,readdirSync(snapshots).find(n=>n.endsWith('.db')));
  const restoreStart=performance.now();
  const db=new DatabaseSync(restore(snapshot,join(dir,'recovered')),{readOnly:true});
  try{
    assert.equal(db.prepare('SELECT count(*) n FROM contacts').get().n,4000);
    assert.equal(db.prepare('SELECT count(*) n FROM spaces').get().n,8);
    assert.equal(db.prepare('SELECT count(*) n FROM sessions').get().n,0);
    for(const {id} of actors)assert.equal(db.prepare('SELECT json_extract(data,\'$.value\') v FROM contacts WHERE id=?').get(id).v,145);
  }finally{db.close();}
  const metrics={};
  for(const [action,values] of Object.entries(samples)){
    values.sort((a,b)=>a-b);
    metrics[action]={requests:values.length,p95Ms:Math.ceil(values[Math.ceil(values.length*.95)-1]),maxMs:Math.ceil(values.at(-1))};
  }
  console.log(JSON.stringify({workspaces:8,contacts:4000,seconds,requestsPerSecond:400/seconds,
    avgResponseKiB:bytes/400/1024,metrics,snapshotBytes:statSync(snapshot).size,backupMs,restoreAndVerifyMs:performance.now()-restoreStart},null,2));
}finally{
  server.kill();await stopped;
  rmSync(dir,{recursive:true,force:true});
}
