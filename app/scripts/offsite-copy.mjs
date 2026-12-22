import {copyFileSync,constants,existsSync,openSync,closeSync,readSync,fsyncSync,statSync,lstatSync,unlinkSync} from 'node:fs';
import {basename,join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {drill} from './restore.mjs';

export function digest(path) {
  const hash=createHash('sha256'),fd=openSync(path,'r'),buffer=Buffer.allocUnsafe(1024*1024);
  try{let n;while((n=readSync(fd,buffer,0,buffer.length,null))>0)hash.update(buffer.subarray(0,n));}
  finally{closeSync(fd);}
  return hash.digest('hex');
}

// The destination is provisioned separately and must already be mounted.
export function copyVerifiedSnapshot(source,destination,verifyDevice=(a,b)=>a.dev!==b.dev){
  const target=resolve(destination);
  const src=resolve(source);
  const directory=statSync(target),input=lstatSync(src);
  if(!directory.isDirectory()||!input.isFile()||!verifyDevice(input,directory))
    throw Error('Backup destination must be an existing separate filesystem');
  const name=basename(src);
  if(!/^relay-auto-[\dT-Z-]+\.db$/.test(name))throw Error('Invalid scheduled snapshot name');
  const out=join(target,name);
  if(existsSync(out))throw Error('Offsite snapshot already exists');
  let created=false;
  try{
    copyFileSync(src,out,constants.COPYFILE_EXCL);
    created=true;
    const fd=openSync(out,'r+');
    try{fsyncSync(fd);}finally{closeSync(fd);}
    if(digest(src)!==digest(out))throw Error('Snapshot copy mismatch');
    drill(out);
    return out;
  }catch(error){
    if(created)try{unlinkSync(out);}catch{}
    throw error;
  }
}
