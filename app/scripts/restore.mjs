import {DatabaseSync} from 'node:sqlite';
import {mkdirSync,copyFileSync,constants,statSync,mkdtempSync,unlinkSync,rmdirSync,existsSync} from 'node:fs';
import {resolve,join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

export function restore(source,target){
if(!source||!target)throw Error('Usage: npm run restore -- <snapshot.db> <new-directory>');
function verify(db){
  if(db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok' ||
     db.prepare('PRAGMA foreign_key_check').get() ||
     db.prepare('PRAGMA user_version').get().user_version!==2)
    throw Error('Expected an intact Relaydesk version 2 snapshot');
  for(const table of ['spaces','contacts','messages','campaigns','users','sessions','invites','codes','booking_links','inbox_link'])
    db.prepare('SELECT 1 FROM '+table+' LIMIT 1').get();
}
if(!statSync(source).isFile())throw Error('Choose a snapshot file.');
const original=new DatabaseSync(resolve(source),{readOnly:true});
const counts=db=>['spaces','users','contacts','messages','campaigns'].map(table=>db.prepare('SELECT count(*) n FROM '+table).get().n).join(',');
let before;
try{ verify(original); before=counts(original); }finally{original.close();}
const dest=resolve(target);
mkdirSync(dest,{mode:0o700});
const copy=join(dest,'relay.db');
copyFileSync(resolve(source),copy,constants.COPYFILE_EXCL);
const db=new DatabaseSync(copy);
try{
  db.exec("PRAGMA secure_delete=ON; BEGIN IMMEDIATE");
  // Never revive old sessions, guest links, OAuth grants, or pending deliveries.
  for(const table of ['sessions','invites','codes','booking_links','inbox_link'])
    db.exec('DELETE FROM '+table);
  db.exec("UPDATE spaces SET data=json_set(data,'$.paused',json('true'),'$.rev',json_extract(data,'$.rev')+1)");
  db.exec("UPDATE spaces SET data=json_remove(data,'$.reportTime') WHERE json_type(data,'$.reportTime') IS NOT NULL");
  db.exec("UPDATE spaces SET data=json_remove(data,'$.deletionRequest') WHERE json_type(data,'$.deletionRequest') IS NOT NULL");
  db.exec("UPDATE spaces SET data=json_set(data,'$.automation.enabled',json('false'),'$.automation.status','Paused after restore') WHERE json_type(data,'$.automation')='object'");
  db.exec("UPDATE spaces SET data=json_remove(data,'$.formCode','$.connector') WHERE json_type(data,'$.formCode') IS NOT NULL OR json_type(data,'$.connector') IS NOT NULL");
  db.exec("UPDATE messages SET data=json_set(data,'$.status',CASE status WHEN 'Sending' THEN 'Uncertain' ELSE 'Review' END,'$.liveApproved',json('false')) WHERE status IN ('Sending','Scheduled')");
  // Recovered instances must never inherit authority to prune the original snapshots.
  for(const table of ['snapshot_status','snapshot_inventory'])
    if(db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(table))db.exec('DELETE FROM '+table);
  db.exec('COMMIT');
  verify(db);
  if(counts(db)!==before ||
    db.prepare("SELECT 1 FROM spaces WHERE json_extract(data,'$.paused') IS NOT 1 LIMIT 1").get() ||
    db.prepare("SELECT 1 FROM messages WHERE status IN ('Sending','Scheduled') LIMIT 1").get() ||
    ['sessions','invites','codes','booking_links','inbox_link'].some(t=>db.prepare('SELECT 1 FROM '+t+' LIMIT 1').get()))
    throw Error('Recovery checks failed');
  return copy;
}finally{db.close();}
}

export function drill(source){
  const folder=mkdtempSync(join(dirname(resolve(source)),'.recovery-'));
  const dest=join(folder,'copy');
  try{restore(source,dest);}
  finally{
    for(const suffix of ['','-wal','-shm','-journal']){
      const file=join(dest,'relay.db'+suffix);
      if(existsSync(file))unlinkSync(file);
    }
    if(existsSync(dest))rmdirSync(dest);
    rmdirSync(folder);
  }
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  console.log('Restored and verified paused copy at '+restore(...process.argv.slice(2)));
}
