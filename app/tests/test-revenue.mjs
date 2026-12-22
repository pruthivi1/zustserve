import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {revenue} from '../backend/revenue.mjs';
import assert from 'node:assert/strict';
const job={id:'j',pid:'p',stage:'Won',amount:'100.55',replyId:'r',at:99,history:[],
  orderHistory:[{at:60,received:5000},{at:50,received:5000}],order:{at:80,received:4000}};
const rows=revenue({people:[{id:'p',company:'A',meeting:'2026-12-18'}],campaigns:[{id:'c',name:'Spring'}],
  mail:[{id:'m',status:'Sent',real:true,pid:'p',cid:'c',at:1},{id:'r',status:'Received',pid:'p',cid:'c',at:5}],
  jobs:[job,{...job,id:'two',order:null,replyId:null,repeatOf:'j'},{...job,id:'three',pid:'other',stage:'Lost'}],
  quotes:[{job:'j',sentAt:2},{job:'j',sentAt:3}]});
assert.equal(rows.filter(r=>r.quoted).length,1);
assert.equal(rows[0].campaign,'Spring');
assert.equal(rows[0].balance,6055);
assert.deepEqual(rows[0].receipts,[{at:50,delta:5000},{at:80,delta:-1000}]);
assert.equal(rows[1].balance,null);
assert(rows[1].repeat);
assert.equal(rows[2].cid,null);
assert.equal(rows[2].booked,0);
const script=readFileSync(new URL('../frontend/revenue.js',import.meta.url),'utf8');
const report=runInNewContext(script+"\nsalesGroup='Buyer';salesOutcomes()",{
  s:{revenueRows:rows},jobDay:()=>'1970-01-03'
});
assert.equal(report.outstanding,6055);
assert.equal(report.untracked,1);
assert.equal(report.repeat,1);
assert.equal(report.data[0][report.columns.indexOf('Meetings / buyers')],'1 / 1');
assert.equal(report.data[0][report.columns.indexOf('Quote rate')],'50%');
console.log('PASS campaign, quote revisions, corrections and untracked repeats');
