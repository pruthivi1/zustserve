import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempSync, readFileSync, readdirSync, writeFileSync} from 'node:fs';
import http from 'node:http';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const dir = mkdtempSync(join(tmpdir(), 'relaydesk-monitor-'));
let status = 200, payload = '{"ok":true}', delivery = 204;
const events = [];
const server = http.createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === '/ready') {
    res.writeHead(status, {'content-type':'application/json', location:'/unexpected'});
    res.end(payload);
    return;
  }
  assert.equal(req.method,'POST');
  assert.equal(req.url,'/alert/private-hook-token');
  assert.equal(req.headers['content-type'],'application/json');
  let body = '';
  for await (const chunk of req) body += chunk;
  const event = JSON.parse(body);
  assert.deepEqual(Object.keys(event),['text']);
  assert(!/private-hook-token|sample-private-data/.test(body));
  events.push(event.text);
  res.writeHead(delivery, {location:'/unexpected'});
  res.end('sample-private-data');
});
await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
const origin = 'http://127.0.0.1:' + server.address().port;
const script = fileURLToPath(new URL('../scripts/check-readiness.mjs', import.meta.url));
async function run(expected, extra={}) {
  const p = spawn(process.execPath,[script],{env:{
    SystemRoot:process.env.SystemRoot, RELAYDESK_MONITOR_ORIGIN:origin,
    RELAYDESK_ALERT_WEBHOOK:origin+'/alert/private-hook-token',
    RELAYDESK_MONITOR_LOCAL:'true', RELAYDESK_MONITOR_STATE_DIR:dir, ...extra
  }, stdio:['ignore','pipe','pipe']});
  let output = '';
  for (const pipe of [p.stdout,p.stderr]) pipe.on('data', chunk => output+=chunk);
  const [code] = await once(p,'close');
  assert.doesNotMatch(output,/private-hook-token|sample-private-data/);
  assert.equal(code,expected,output);
}
try {
  await run(0);
  await run(2,{RELAYDESK_ALERT_WEBHOOK:'http://example.org/secret'});
  await run(2,{RELAYDESK_MONITOR_STATE_DIR:'relative'});
  assert.equal(events.length,0);
  status = 503;
  payload = 'sample-private-data';
  delivery = 500;
  await run(2);
  assert.deepEqual(readdirSync(dir),[]);
  delivery = 204;
  await run(1);
  await run(1);
  assert.equal(events.length,2);
  assert.match(events[1],/FAILED/);
  const files = readdirSync(dir);
  assert.equal(files.length,1);
  const state = join(dir,files[0]);
  assert(!readFileSync(state,'utf8').includes('private-hook-token'));
  writeFileSync(state,JSON.stringify({lastFailure:Date.now()-7*3600000}));
  status = 302;
  await run(1);
  assert.match(events[2],/STILL UNHEALTHY/);
  status = 200;
  for (payload of ['invalid','{"ok":false}', ' '.repeat(5000)+'{"ok":true}']) await run(1);
  assert.equal(events.length,3);
  payload = '{"ok":true}';
  delivery = 307;
  await run(2);
  delivery = 204;
  await run(0);
  await run(0);
  assert.equal(events.length,5);
  assert.match(events[4],/RECOVERED/);
  assert.equal(JSON.parse(readFileSync(state,'utf8')).lastFailure,0);
  console.log('PASS offline failure alerts, retries, deduplication, reminders, recovery, redirects and secret handling');
} finally { server.close(); }
