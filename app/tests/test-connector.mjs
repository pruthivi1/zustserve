import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const base = 'http://127.0.0.1:43586',
  dir = mkdtempSync(join(tmpdir(), 'relaydesk-test-'));
const proc = spawn(process.execPath, [fileURLToPath(new URL('../backend/server.mjs', import.meta.url))], {
  env: { PORT: '43586', DATA_DIR: dir, SystemRoot: process.env.SystemRoot },
  stdio: ['ignore', 'pipe', 'inherit'],
});
function client() {
  let cookie = '',
    rev;
  return async (action, data = {}, error = false) => {
    let r = await fetch(base + '/api', {
      method: 'POST',
      headers: { origin: base, cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ action, rev, ...data }),
    });
    let s = await r.json();
    if (error) {
      assert(s.error);
      return;
    }
    assert.equal(s.error, undefined, s.error);
    if (r.headers.get('set-cookie')) cookie = r.headers.get('set-cookie').split(';')[0];
    rev = s.rev;
    return s;
  };
}
try {
  await once(proc.stdout, 'data');
  let a = client(),
    b = client(),
    c = client(),
    password = 'test-password-91';

  const signup=email=>({email,password});
  await a('signup',signup('owner@example.org'));
  await b('signup',signup('other@example.org'));
  const incoming=async client=>{
    const p=(await client('import',{csv:'name,email,company\nBuyer,buyer@example.org,Sample'})).people[0];
    return (await client('reply',{id:p.id,body:'Please send a quote for confidential parts'})).salesQueue[0];
  };
  const x=await incoming(a),y=await incoming(b);
  const invite=(await a('invite')).invite;
  await c('signup',{...signup('member@example.org'),invite});
  await c('connectorIssue',{mode:'suggest'},true);
  await c('savePlay',{label:x.label,next:'Forbidden'},true);
  await a('state');
  await a('mention',{id:x.pid,to:'other@example.org',note:'Private'},true);
  await a('mention',{id:x.pid,to:'member@example.org',note:'Check specs'});
  const item=(await c('state')).mentions[0];
  assert.equal(item.note,'Check specs');
  assert.equal((await b('state')).mentions.length,0);
  await a('mentionDone',{id:item.id},true);
  await c('mentionDone',{id:item.id});
  assert.equal((await a('state')).mentions.length,0);
  assert.equal((await a('savePlay',{label:x.label,next:'Ask internal team'})).salesQueue[0].next,'Ask internal team');
  const issue=async mode=>(await a('connectorIssue',{mode})).connectorKey;
  const request=(key,data)=>fetch(base+'/connector',{method:'POST',headers:{authorization:'Bearer '+key,'content-type':'application/json'},body:JSON.stringify(data)});
  const read=await issue('summary'),summary={tool:'summary'};
  const question='Which material do you need?',draft={tool:'suggest',question,reference:x.id};
  const output=await (await request(read,summary)).json();
  assert.equal(output.requests[0].reference,x.id);
  assert.equal(output.categories['Quote request'],1);
  assert(!/Buyer|example|confidential|internal/.test(JSON.stringify(output)));
  assert.equal((await request(read,draft)).status,403);
  const key=await issue('suggest');
  assert.equal((await request(read,summary)).status,401);
  for(const data of [{...draft,reference:y.id},{...draft,question:'Can we guarantee the price?'},{...draft,action:'review'},{tool:'approve'},{tool:'send'}])
    assert.equal((await request(key,data)).status,403);
  const bridge=spawn(process.execPath,[fileURLToPath(new URL('../scripts/relaydesk-mcp.mjs',import.meta.url))],
    {env:{SystemRoot:process.env.SystemRoot,RELAYDESK_ORIGIN:base,RELAYDESK_KEY:key},stdio:['pipe','pipe','inherit']});
  let raw='';
  bridge.stdout.on('data',chunk=>raw+=chunk);
  const calls=[['initialize',{}],['tools/list'],['tools/call',{name:'relaydesk_summary'}],
    ['tools/call',{name:'relaydesk_suggest',arguments:{question,reference:x.id}}]];
  bridge.stdin.end(calls.map(([method,params],id)=>JSON.stringify({jsonrpc:'2.0',method,id,params})).join('\n')+'\n');
  await once(bridge,'close');
  const results=raw.trim().split('\n').map(l=>JSON.parse(l).result);
  assert.equal(results[1].tools.length,2);
  assert.equal(results[2].isError,false);
  assert.equal(results[3].isError,false);
  assert.equal((await request(key,draft)).status,403);
  const s=await a('state');
  assert(!JSON.stringify(s).includes(key)&&!s.connector);
  assert(s.salesQueue[0].external&&s.salesQueue[0].draft.includes(question));
  assert(s.mail.every(m=>m.status==='Received'));
  assert(s.connectorActivity.some(e=>e.event==='Suggested a question'));
  assert(!(await c('state')).connectorActivity);
  await a('answer',{id:x.pid,body:question});
  assert.equal((await request(key,draft)).status,403);
  await a('reply',{id:x.pid,body:'I need a refund'});
  const flagged=(await a('state')).salesQueue[0];
  assert(flagged.review);
  assert.equal((await request(key,{...draft,reference:flagged.id})).status,403);
  await a('reply',{id:x.pid,body:'Unsubscribe please'});
  assert.equal((await (await request(key,summary)).json()).total,0);
  assert.equal((await request(key,draft)).status,403);
  await a('connectorRevoke');
  assert.equal((await request(key,summary)).status,401);
  console.log('PASS MCP transport, least privilege, workspace isolation, mentions, playbooks, review and revocation');
}finally{proc.kill();}
