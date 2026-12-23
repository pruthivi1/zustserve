import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {dailyReports} from '../backend/daily-report.mjs';

const db = new DatabaseSync(':memory:');
db.exec('CREATE TABLE spaces(id TEXT PRIMARY KEY,data TEXT); CREATE TABLE users(space TEXT,email TEXT,owner INTEGER)');
const morning = Date.parse('2026-12-22T08:00:00+05:30');
const midnight = morning - 8*3600000;
const state = {name:'Fixture', reportTime:'08:00', people:[], campaigns:[], mail:[],
  jobs:[{pid:'buyer',stage:'Won',amount:125,at:midnight-1,order:{received:10000,at:midnight-1}},
    {pid:'buyer',stage:'Enquiry',at:midnight,due:'2026-12-22'}]};
db.prepare('INSERT INTO spaces VALUES(?,?)').run('one',JSON.stringify(state));
db.exec("INSERT INTO users VALUES('one','member@example.org',0),('one','owner@example.org',1)");
const messages = [];
const start = () => dailyReports(db,()=>state,{},'https://example.org',async(...args)=>messages.push(args));
const reports = start();
await reports.tick(morning-1);
assert.equal(messages.length,0);
await Promise.all([reports.tick(morning),start().tick(morning)]);
assert.equal(messages.length,1);
assert.equal(messages[0][0],'owner@example.org');
assert.match(messages[0][2],/Net collections \(INR\): 100.00/);
assert.match(messages[0][2],/Follow-ups due today: 1/);
assert.match(messages[0][2],/New sales jobs: 1/);
await start().tick(morning+60000);
state.deletionRequest={};
await reports.tick(morning+86400000);
assert.equal(messages.length,1);
delete state.deletionRequest;
await reports.tick(morning+86400000);
assert.equal(messages.length,2);
db.close();
console.log('PASS owner address, IST day boundaries, totals, restart deduplication and deletion pause');
