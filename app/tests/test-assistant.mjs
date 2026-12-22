import assert from 'node:assert/strict';
import {salesQueue,prepareReplies} from '../backend/assistant.mjs';
const people=['A','B','C'].map(id=>({id,name:id+' Smith',email:id+'@example.org'}));
const msg=(pid,body,at=10)=>({pid,body,at,id:pid+at,status:'Received',intent:'Question'});
const s={people,mail:[msg('A','Please quote 20 carbide inserts'),msg('B','Can we meet?'),msg('C','Too expensive. Please discount the quote.')],
  jobs:[{pid:'A',id:'first'},{pid:'B',id:'second'}],
  quotes:[{job:'first',sentAt:5,items:[{description:'Carbide inserts'}]},{job:'second',sentAt:8,items:[{description:'Private carbide inserts'}]},{job:'first',items:[{description:'Draft inserts'}]}]};
const get=id=>salesQueue(s).find(x=>x.pid===id);
assert(salesQueue({...s,mail:[msg('A','Interested. Please send a demo.')]})[0].draft);
assert(salesQueue({...s,mail:[msg('A','Please send a quote and a demo.')]})[0].review);
assert.equal(get('C').review,true);
assert.equal(get('C').draft,'');
assert.deepEqual(get('A').products.map(x=>x.name),['Carbide inserts']);
assert(!get('A').draft.includes('quantity'));
assert.equal(get('B').label,'Meeting request');
await assert.rejects(prepareReplies(s,['C10'],()=>assert.fail(),assert));
await assert.rejects(prepareReplies(s,['A10','A10'],()=>assert.fail(),assert));
const fallback=get('A').draft;
await prepareReplies(s,['A10'],async()=>{throw Error('offline')},assert);
assert.equal(get('A').draft,fallback);
await prepareReplies(s,['A10'],async()=>({review:false,question:'Will you accept ₹99 tomorrow?'}),assert);
assert.equal(get('A').draft,fallback);
const result=await prepareReplies(s,['A10','B10'],async input=>{
  assert.equal(input.thread.length,1);
  if(input.request==='Meeting request')return {review:true};
  assert.deepEqual(input.products,['Carbide inserts']);
  return {review:false,question:'Which insert grade do you require?'};
},assert);
assert.deepEqual(result,{prepared:1,flagged:1,local:0});
assert(get('B').review);
assert.match(get('A').draft,/grade/);
s.mail.push(msg('A','Please confirm delivery by Monday',11));
assert(get('A').review&&!get('A').draft);
s.mail.push(msg('A','Could we meet?\n> Last delivery was late',12));
assert.equal(get('A').label,'Meeting request');
s.mail.push({pid:'A',status:'Review',step:0,at:13});
assert.equal(get('A'),undefined);
for(const intent of ['Declined','Away','Bounced','Opt out']){
  s.mail.push({...msg('A','Please quote',14),intent});
  assert.equal(get('A'),undefined);
}
people[1].blocked=true;
assert.equal(get('B'),undefined);
console.log('PASS escalation, private buyer history, stale suggestions, safe fallback, AI review and suppression');
