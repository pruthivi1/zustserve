import assert from 'node:assert/strict';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
let ready=true,seen='';
const server=http.createServer((req,res)=>{
  seen=req.url;
  res.writeHead(ready?200:503,{'Content-Type':'application/json'});
  res.end(JSON.stringify({ok:ready}));
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
const run=async extra=>{
  const p=spawn(process.execPath,[fileURLToPath(new URL('../scripts/check-readiness.mjs',import.meta.url))],
    {env:{SystemRoot:process.env.SystemRoot,RELAYDESK_MONITOR_ORIGIN:origin,...extra},stdio:'ignore'});
  return (await once(p,'exit'))[0];
};
try{
  assert.equal(await run({}),1);
  assert.equal(await run({RELAYDESK_MONITOR_LOCAL:'true'}),0);
  assert.equal(seen,'/ready');
  ready=false;
  assert.equal(await run({RELAYDESK_MONITOR_LOCAL:'true'}),1);
  assert.equal(await run({RELAYDESK_MONITOR_LOCAL:'true',RELAYDESK_MONITOR_ORIGIN:origin+'/other'}),1);
  console.log('PASS external readiness monitor and unhealthy response');
}finally{server.close();}
