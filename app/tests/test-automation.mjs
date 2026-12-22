import assert from 'node:assert/strict';
import {createAutomation} from '../backend/automation.mjs';
import {randomUUID} from 'node:crypto';

let time=Date.parse('2026-01-01T03:29:00Z');
const saved={id:'area',params:{city:'Bengaluru',category:'Dentists',radius:'5',count:'10'}};
const row=n=>({id:String(n),name:'',company:'Shop '+n,email:'team'+n+'@example.org',website:'https://example.org',industry:'Tools',address:'',phone:''});
const initial=()=>({rev:0,people:[{id:'buyer',company:'Buyer',email:'buyer@example.org',name:'Buyer'}],
  mail:[{id:'q',pid:'buyer',status:'Received',intent:'Question',body:'Please send a quote',at:time}],
  finderSearches:[saved],campaigns:[],finder:{rows:[row(7)]}});
const spaces={a:initial(),b:initial()};
const load=id=>structuredClone(spaces[id]);
const save=(id,s)=>{assert.equal(s.rev,spaces[id].rev);s.rev++;spaces[id]=structuredClone(s);};
let calls=0,visits=0,searches=0;
const deps={load,save,check:assert,env:{LEAD_RESEARCH:'true'},now:()=>time,
  provider:()=>({aiKey:'mock'}),generate:async()=>{calls++;return {question:'What dimensions do you need?',review:false}},
  search:async()=>{searches++;return {rows:[row(1),row(1),row(2),row(3)]}},
  visit:async()=>{visits++;return {pages:[{source:'https://example.org',text:'New plant',emails:[]}]};},
  person:(name,email,company)=>({id:randomUUID(),name,email,company}),
  draft:(p,c,step,body,subject)=>({status:'Review',pid:p.id,cid:c.id,step,body,subject})};
const worker=createAutomation(deps);
const config={source:'area',time:'09:00',limit:2,minimum:0,ai:1,sites:1,offer:'Offer'};
function command(action,args={},id='a',owner=true){
  const s=load(id);
  worker.command(s,{action,...args},{owner,email:'test@example.org'},id,false);
  save(id,s);
}
assert.throws(()=>command('autoSave',config,'a',false));
assert.throws(()=>command('autoSave',{...config,ai:6}));
command('autoSave',config);
command('autoEnable');
await worker.run('a');
assert.equal(searches,0);
time+=60000;
await Promise.all([worker.run('a'),worker.run('a')]);
const a=spaces.a.automation;
assert.equal(a.queue.length,2);
assert.equal(a.history[0].duplicates,1);
assert.equal(a.queue[0].insight.score,20);
assert.equal(spaces.a.mail.length,1);
assert.equal(spaces.a.finder.rows[0].company,'Shop 7');
assert.equal(spaces.b.automation,undefined);
assert.equal(calls,1);
assert.equal(visits,1);
await createAutomation(deps).run('a');
assert.equal(searches,1);
assert.throws(()=>command('autoRun'));
const entry={id:a.queue[0].id,body:'Reviewed introduction'};
command('autoAccept',entry);
assert.throws(()=>command('autoAccept',entry));
assert.equal(spaces.a.mail.at(-1).status,'Review');
command('autoDiscard',{id:a.queue[1].id});
time+=86400000;
await worker.run('a');
assert.deepEqual(spaces.a.automation.queue.map(r=>r.company),['Shop 3']);
assert.equal(calls,1);

command('autoSave',config,'b');
command('autoEnable',{},'b');
const broken=createAutomation({...deps,search:async()=>{throw Error('offline')}});
await broken.run('b');
assert.equal(spaces.b.automation.enabled,false);
assert.equal(spaces.b.automation.work.attempts,1);
command('autoEnable',{},'b');
const interrupted=createAutomation({...deps,visit:async()=>{
  command('autoPause',{},'b');
  return {pages:[]};
}});
await interrupted.run('b');
assert.equal(spaces.b.automation.queue.length,0);
assert.equal(spaces.b.automation.work.sites,1);
const previous=visits;
command('autoEnable',{},'b');
await createAutomation(deps).run('b');
assert.equal(visits,previous);
assert.equal(spaces.b.automation.queue.length,2);
assert.equal(spaces.b.automation.history.length,1);
assert.equal(spaces.b.automation.history[0].attempts,2);
console.log('PASS daily clock, duplicate workers, budgets, approval, isolation, failure, interruption and recovery');
