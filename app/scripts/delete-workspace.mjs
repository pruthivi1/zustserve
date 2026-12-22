import {DatabaseSync} from 'node:sqlite';
import {existsSync, readFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {day} from '../backend/workflow.mjs';

process.chdir(fileURLToPath(new URL('../../',import.meta.url)));
const dir=resolve(process.env.DATA_DIR || 'data');
const path=join(dir,'relay.db');
const [id,flag,reference]=process.argv.slice(2);
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const execute=flag==='--confirm' && uuid.test(reference);
function requireCheck(ok,message){
  if(!ok)throw Error(message);
}
function hasConfig(file){
  const records=JSON.parse(readFileSync(file,'utf8').replace(/^\uFEFF/,''));
  requireCheck(records && typeof records==='object' && !Array.isArray(records),'Invalid provider configuration');
  return Object.hasOwn(records,id);
}
function review(db){
  const row=db.prepare('SELECT data,paid FROM spaces WHERE id=?').get(id);
  requireCheck(row,'Workspace not found');
  const s=JSON.parse(row.data), request=s.deletionRequest;
  requireCheck(!s.demo && request && uuid.test(request.reference) &&
    Number.isSafeInteger(request.requested) && request.eligible===request.requested+day &&
    request.expires===request.requested+7*day &&
    db.prepare('SELECT 1 FROM users WHERE space=? AND email=? AND owner=1').get(id,request.owner),
    'No valid owner request');
  const blockers=[];
  const now=Date.now();
  if(now<request.eligible)blockers.push('24-hour waiting period');
  if(now>=request.expires)blockers.push('Expired request');
  if(row.paid)blockers.push('Active paid subscription');
  if(!s.paused || s.automation?.enabled)blockers.push('Delivery or automation active');
  if(db.prepare("SELECT 1 FROM messages WHERE space=? AND status='Sending'").get(id))
    blockers.push('Send in progress');
  const local=join(dir,'local-providers.json');
  if(existsSync(local) && hasConfig(local))blockers.push('Local provider entry still present');
  if(process.env.CONNECTIONS_FILE && hasConfig(process.env.CONNECTIONS_FILE))
    blockers.push('Managed provider entry still present');
  const tables=['sessions','codes','booking_links','inbox_link','invites','connector_activity',
    'messages','campaigns','contacts','users','spaces'];
  const where=table=>['sessions','codes'].includes(table)
    ? 'email IN (SELECT email FROM users WHERE space=?)' : table==='spaces'?'id=?':'space=?';
  const counts=Object.fromEntries(tables.map(table=>[table,
    db.prepare('SELECT count(*) n FROM '+table+' WHERE '+where(table)).get(id).n]));
  if(!execute){
    console.log(JSON.stringify({preview:true,workspace:id,eligible:new Date(request.eligible),
      expires:new Date(request.expires),counts,blockers},null,2));
    return;
  }
  requireCheck(reference===request.reference,'Request reference does not match');
  requireCheck(!blockers.length,blockers.join(', '));
  // Delete email-scoped rows while the workspace membership is still available.
  for(const table of tables){
    const removed=db.prepare('DELETE FROM '+table+' WHERE '+where(table)).run(id).changes;
    requireCheck(removed===counts[table],'Unexpected record count. Rolling back.');
  }
  requireCheck(!db.prepare('PRAGMA foreign_key_check').get(),'Database consistency check failed');
}
function main(){
  requireCheck(uuid.test(id) && (process.argv.length===3 || (process.argv.length===5 && execute)),
    'Usage: npm run workspace:delete -- <workspace-id> [--confirm <request-reference>]');
  requireCheck(existsSync(path),'Database not found');
  const db=new DatabaseSync(path,{readOnly:!execute});
  try{
    if(execute){
      // Acquire exclusive access before the first read of the WAL database.
      db.exec('PRAGMA locking_mode=EXCLUSIVE; PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON; BEGIN EXCLUSIVE');
    }else db.exec('BEGIN');
    review(db);
    db.exec('COMMIT');
    if(execute)console.log(JSON.stringify({deleted:id,at:new Date(),scope:'active database only'}));
  }finally{
    if(db.isTransaction)db.exec('ROLLBACK');
    db.close();
  }
}
try{main();}catch(error){
  console.error(error.errcode===5?'Database busy. Stop Relaydesk before deletion.':
    error instanceof SyntaxError ? 'Invalid record or provider configuration' : error.message);
  process.exitCode=1;
}
