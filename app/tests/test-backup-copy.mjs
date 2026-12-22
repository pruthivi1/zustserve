import assert from 'node:assert/strict';
import {once} from 'node:events';
import {spawn} from 'node:child_process';
import {mkdtempSync,mkdirSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const dir=mkdtempSync(join(tmpdir(),'relaydesk-copy-')), destination=join(dir,'copy');
mkdirSync(destination);
const proc=spawn(process.execPath,[fileURLToPath(new URL('../backend/server.mjs',import.meta.url))],{
  env:{SystemRoot:process.env.SystemRoot,PORT:'43587',DATA_DIR:dir,AUTO_BACKUP:'true',BACKUP_COPY_DIR:destination},
  stdio:['ignore','pipe','pipe']
});
let errors='';
proc.stderr.on('data',chunk=>errors+=chunk);
try{
  await once(proc.stdout,'data');
  for(let i=0;i<100&&!errors.includes('Scheduled backup failed');i++)
    await new Promise(r=>setTimeout(r,100));
  assert.match(errors,/Scheduled backup failed/);
  assert.equal((await fetch('http://127.0.0.1:43587/health')).status,200);
  assert.equal((await fetch('http://127.0.0.1:43587/ready')).status,503);
  assert.deepEqual(readdirSync(destination),[]);
  console.log('PASS rejected same-filesystem copy causes backup readiness failure');
}finally{proc.kill();}
