import {execFile} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {resolve,join} from 'node:path';
import {lstat, stat} from 'node:fs/promises';
import {minimumSpace, watchSpace} from './storage-check.mjs';
import {isIP} from 'node:net';
import {accountMailConfig} from './account-mail.mjs';
import {configureSnapshots, compareFiles, day, retentionDays, verifiedStamp} from './snapshot-policy.mjs';

export function deployment(env){
  const pilot=env.CLIENT_PILOT==='true';
  const owners=new Set((env.PILOT_OWNERS||'').split(',').map(v=>v.toLowerCase().trim()).filter(Boolean));
  const secure=(()=>{
    try{
      const url=new URL(env.ORIGIN);
      return url.protocol==='https:' && url.origin===env.ORIGIN && !['localhost','127.0.0.1','[::1]'].includes(url.hostname);
    }catch{return false;}
  })();
  const checks=[
    [secure,'Set ORIGIN to the public HTTPS origin without a trailing slash'],
    [env.VERIFY_SIGNUPS==='true' && accountMailConfig(env).enabled,'Enable VERIFY_SIGNUPS and configure Resend or authenticated SMTP account email'],
    [env.ALLOW_SIGNUPS==='false','Disable public signup with ALLOW_SIGNUPS=false'],
    [env.ALLOW_DEMO==='false','Set ALLOW_DEMO=false'],
    [env.LEAD_RESEARCH!=='true','Disable server website research for the client pilot'],
    [env.LOCAL_KEY_SETUP!=='true','Use managed keys for hosted deployments'],
    [[...owners].every(v=>/^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/.test(v)),'Check addresses in PILOT_OWNERS'],
  ];
  const production=env.NODE_ENV==='production';
  if(production){
    const valid=fn=>{try{return !!fn();}catch{return false;}};
    checks.push(
      [pilot,'Production requires CLIENT_PILOT=true'],
      [secure && valid(()=>{const host=new URL(env.ORIGIN).hostname;
        return host.includes('.') && !isIP(host) && !host.includes(':') && !/(^|\.)(localhost|local|invalid|example|test|example\.(com|net|org))$/.test(host);
      }),'Use a public production hostname'],
      [(env.TRUSTED_PROXIES||'').split(',').every(ip=>isIP(ip.trim()) && !['0.0.0.0','::'].includes(ip.trim())),'Set exact TRUSTED_PROXIES IP addresses'],
      [!!env.BACKUP_COPY_DIR && valid(()=>retentionDays(env.BACKUP_RETENTION_DAYS)) &&
        valid(()=>minimumSpace(env.BACKUP_MIN_FREE_MIB)),'Configure separate backups, retention and disk alerts']
    );
  }
  return {pilot,production,owners,secure,issues:checks.filter(([ok])=>!ok).map(([,message])=>message)};
}

export function configureInvites(db){
  if(!db.prepare('PRAGMA table_info(invites)').all().some(c=>c.name==='recipient'))
    db.exec('ALTER TABLE invites ADD COLUMN recipient TEXT');
}

export function startSnapshots(env,db,pilot,stopping=()=>false){
  const enabled=pilot||env.AUTO_BACKUP==='true';
  if(!enabled)return ()=>({enabled:false});
  const days = retentionDays(env.BACKUP_RETENTION_DAYS);
  configureSnapshots(db);
  const dir = resolve(env.DATA_DIR || 'data');
  const folder = resolve(env.BACKUP_DIR || join(dir,'backups'));
  const destination = env.BACKUP_COPY_DIR && resolve(env.BACKUP_COPY_DIR);
  const space = watchSpace([dir, folder, destination], minimumSpace(env.BACKUP_MIN_FREE_MIB));
  const current = () => db.prepare('SELECT * FROM snapshot_status WHERE id=1').get();
  let busy = false, failed = false, checking = false, remote = null, previous;
  // A child can publish a new row while it is still pruning old files. Continue
  // checking the prior verified snapshot until the entire job finishes.
  const published = () => busy ? previous : current();

  // Limit remote I/O to a single background check, even when a mounted drive hangs.
  async function refreshCopy() {
    const row = published();
    if (!destination || checking || !row?.remote || !verifiedStamp(folder, row)) return;
    checking = true;
    const started = Date.now();
    try {
      const local = await lstat(join(folder, row.filename));
      const directory = await stat(destination);
      const target = await lstat(join(destination, row.filename));
      if (compareFiles(local, directory, target) !== row.remote) throw Error();
      if (published()?.filename === row.filename) remote = {filename:row.filename, checked:started};
    } catch {
      if (remote?.filename === row.filename) remote = null;
    } finally {
      checking = false;
    }
  }

  function status() {
    const row = published();
    let last = verifiedStamp(folder, row);
    if (last && destination && (remote?.filename !== row.filename || Date.now() - remote.checked > 90000))
      last = null;
    const cleanupFailed = !!row?.cleanup_failed;
    const storage = space.status();
    return {enabled:true, busy, failed:failed || cleanupFailed || !['ok','off'].includes(storage),
      last, copyRequired:!!destination, retentionDays:days, cleanupFailed, storage};
  }

  function tick() {
    if (stopping()) return;
    const {last} = status();
    if (busy || (last && Date.now() - last < day)) return;
    previous = current();
    busy = true;
    const args = [fileURLToPath(new URL('../scripts/backup.mjs',import.meta.url)), '--scheduled'];
    execFile(process.execPath, args, {windowsHide:true, timeout:600000, env:{
      DATA_DIR:dir, BACKUP_DIR:folder, BACKUP_RETENTION_DAYS:String(days),
      ...(destination ? {BACKUP_COPY_DIR:destination} : {}),
      ...(env.SystemRoot ? {SystemRoot:env.SystemRoot} : {}),
    }}, (err, out) => {
      busy = false;
      previous = undefined;
      space.refresh();
      const row = current();
      failed = !!err || row?.filename !== out.trim() || !verifiedStamp(folder,row);
      if (failed) {
        console.error(row?.cleanup_failed ? 'Scheduled backup cleanup failed. Review local retention and disk space.' :
          'Scheduled backup failed. Check the backup destinations, permissions and available disk space.');
      } else if (destination) {
        remote = {filename:row.filename, checked:Date.now()};
      }
    });
  }
  if (destination) {
    refreshCopy().then(tick);
    setInterval(refreshCopy, 30000).unref();
  } else tick();
  setInterval(tick, 15*60000).unref();
  return status;
}
