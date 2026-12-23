import {deployment} from '../backend/pilot.mjs';
import {copyStamp, retentionDays, verifiedStamp} from '../backend/snapshot-policy.mjs';
import {digest} from './offsite-copy.mjs';
import {minimumSpace, checkSpace} from '../backend/storage-check.mjs';
import {existsSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
process.chdir(fileURLToPath(new URL('../../',import.meta.url)));
const env=process.env;
const {pilot,owners,issues}=deployment(env);
if(process.argv.includes('--production') && env.NODE_ENV!=='production')
  issues.push('Production preflight requires NODE_ENV=production');
if(!pilot)issues.push('Set CLIENT_PILOT=true in a dedicated pilot configuration');
if(!owners.size)console.log('No new workspace owners enabled. Existing owners can invite team members.');
const dir=resolve(env.DATA_DIR||'data');
const path=join(dir,'relay.db');
const folder=resolve(env.BACKUP_DIR||join(dir,'backups'));
try {
  const days=retentionDays(env.BACKUP_RETENTION_DAYS);
  console.log(days ? 'Local snapshot retention in days = '+days : 'Automatic local snapshot cleanup is disabled.');
  const space=await checkSpace([dir,folder,env.BACKUP_COPY_DIR], minimumSpace(env.BACKUP_MIN_FREE_MIB));
  if(space==='off')console.log('Backup storage warning threshold is disabled.');
  if(space==='low')issues.push('Storage below BACKUP_MIN_FREE_MIB. Check database and backup volumes.');
  if(space==='unknown')issues.push('Cannot check free space on a configured volume.');
}catch(error){issues.push(error.message);}
if(!existsSync(path))issues.push('Database has not been initialised. Start the configured server, then recheck.');
else {
  const db=new DatabaseSync(path,{readOnly:true});
  try{
    if(db.prepare('PRAGMA quick_check').get().quick_check!=='ok')issues.push('Database check failed');
    const hasTable=db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='snapshot_status'").get();
    if(!hasTable)issues.push('Scheduled backups have not been initialized for this database.');
    const row=hasTable ? db.prepare('SELECT * FROM snapshot_status WHERE id=1').get() : null;
    if(row?.cleanup_failed)issues.push('Local backup cleanup failed. Inspect disk space and file permissions.');
    const stamp=verifiedStamp(folder,row);
    if(!stamp || Date.now()-stamp>26*3600000)
      issues.push('Missing, changed or overdue scheduled backup. Check the scheduled restore test.');
    else {
      const source=join(folder,row.filename);
      const hash=digest(source);
      if(row.digest && row.digest!==hash)issues.push('Local snapshot differs from the verified original.');
      if(env.BACKUP_COPY_DIR){
        try{
          if(!row.remote || copyStamp(source,env.BACKUP_COPY_DIR,row.filename)!==row.remote ||
             digest(join(env.BACKUP_COPY_DIR,row.filename))!==hash)throw Error();
        }catch{issues.push('Missing or invalid copy on the separate backup filesystem.');}
      }
      const snapshot=new DatabaseSync(source,{readOnly:true});
      try{
        if(snapshot.prepare('PRAGMA integrity_check').get().integrity_check!=='ok' ||
            snapshot.prepare('PRAGMA foreign_key_check').get() ||
            snapshot.prepare('PRAGMA user_version').get().user_version!==2)
          issues.push('Snapshot integrity check failed');
        snapshot.prepare('SELECT 1 FROM spaces LIMIT 1').get();
      }finally{snapshot.close();}
    }
  }catch{issues.push('Cannot verify database and scheduled backup metadata. Check the running server.');}
  finally{db.close();}
}
for(const message of issues)console.error('CHECK  '+message);
console.log(issues.length?'Pilot checks incomplete':'Local pilot checks passed');
console.log('Separately verify proxy TLS, rate limits, account mail, off-host storage, restore, provider access and client permissions.');
console.log('Check account mail separately with node scripts/check-account-mail.mjs. Use --inbox only for an authorised test.');
process.exitCode=issues.length?1:0;
