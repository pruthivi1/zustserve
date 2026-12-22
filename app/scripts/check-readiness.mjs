// Run one non-overlapping check at a time from an independent monitoring host.
import {createHash, randomUUID} from 'node:crypto';
import {readFileSync, renameSync, statSync, writeFileSync} from 'node:fs';
import {isAbsolute, join} from 'node:path';

const env = process.env;
const reminder = 6 * 3600000;
const request = () => ({redirect:'error', signal:AbortSignal.timeout(10000)});

function endpoint(raw) {
  const url = new URL(raw);
  const local = env.RELAYDESK_MONITOR_LOCAL === 'true' && url.protocol === 'http:' &&
    ['127.0.0.1','localhost','[::1]'].includes(url.hostname);
  if (url.username || url.password || url.hash || !(url.protocol === 'https:' || local))
    throw Error();
  return url;
}

async function check(origin) {
  const response = await fetch(new URL('/ready', origin), request());
  if (response.status !== 200) {
    await response.body?.cancel();
    return false;
  }
  let size = 0;
  const pieces = [];
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > 4096) return false;
    pieces.push(chunk);
  }
  return JSON.parse(Buffer.concat(pieces).toString('utf8'))?.ok === true;
}

async function notify(origin, ready) {
  const hook = endpoint(env.RELAYDESK_ALERT_WEBHOOK);
  const dir = env.RELAYDESK_MONITOR_STATE_DIR;
  if (!isAbsolute(dir) || !statSync(dir).isDirectory()) throw Error();
  const key = createHash('sha256').update(origin.origin + '\n' + hook.href).digest('hex');
  const path = join(dir, 'relaydesk-' + key + '.json');
  let lastFailure = 0;
  try {
    lastFailure = JSON.parse(readFileSync(path,'utf8')).lastFailure;
    if (!Number.isSafeInteger(lastFailure) || lastFailure < 0) throw Error();
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const elapsed = Date.now() - lastFailure;
  if (ready ? !lastFailure : lastFailure && elapsed >= 0 && elapsed < reminder) return;
  const status = ready ? 'RECOVERED' : lastFailure ? 'STILL UNHEALTHY' : 'FAILED';
  const text = 'Relaydesk readiness ' + status + ' at ' + origin.origin + ' on ' + new Date().toISOString();
  const response = await fetch(hook, {...request(), method:'POST',
    headers:{'content-type':'application/json'}, body:JSON.stringify({text})});
  await response.body?.cancel();
  if (!response.ok) throw Error();

  // Record only accepted events. Failed deliveries must be retried on the next run.
  const temp = path + '.' + randomUUID() + '.tmp';
  writeFileSync(temp, JSON.stringify({lastFailure:ready ? 0 : Date.now()}), {flag:'wx',mode:0o600,flush:true});
  renameSync(temp, path);
  console.log('Relaydesk alert accepted');
}

async function run() {
  let origin;
  try {
    origin = endpoint(env.RELAYDESK_MONITOR_ORIGIN);
    if (origin.origin !== env.RELAYDESK_MONITOR_ORIGIN) throw Error();
  } catch {
    console.error('Set RELAYDESK_MONITOR_ORIGIN to the exact HTTPS origin without credentials or a path.');
    return 1;
  }
  const ready = await check(origin).catch(() => false);
  if (ready) console.log('Relaydesk readiness OK');
  else console.error('Relaydesk readiness FAILED');
  if (env.RELAYDESK_ALERT_WEBHOOK) {
    try {
      await notify(origin, ready);
    } catch {
      // Never print webhook URLs, secrets, response bodies or raw fetch errors.
      console.error('Relaydesk alert failed. Check the webhook and private monitor state directory.');
      return 2;
    }
  }
  return ready ? 0 : 1;
}
process.exitCode = await run();
