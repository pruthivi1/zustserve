import { DatabaseSync } from 'node:sqlite';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { approve } from '../backend/upi.mjs';

const [id,plan,amount]=process.argv.slice(2);
if(!process.env.DATA_DIR || !id || !plan || !amount || !process.stdin.isTTY)
  throw Error('Set DATA_DIR and run interactively: node scripts/approve-upi.mjs WORKSPACE_ID starter|professional INR_AMOUNT');
const file=join(process.env.DATA_DIR,'relay.db');
if(!existsSync(file)) throw Error('Workspace database not found');
const db=new DatabaseSync(file);
const rl=createInterface({input:process.stdin,output:process.stdout});
try {
  db.exec('PRAGMA busy_timeout=5000');
  const owner=db.prepare('SELECT email FROM users WHERE owner=1 AND space=?').get(id);
  if(!owner) throw Error('No matching owner');
  console.log({workspace:id,owner:owner.email,plan,rupees:Number(amount)});
  const reference=(await rl.question('Check the settled bank credit. Enter the 12-digit UPI reference: ')).trim();
  if((await rl.question('Type APPROVE to confirm the credit and account: '))==='APPROVE')
    console.log('Access through',approve(db,id,plan,Number(amount),reference));
  else console.log('No changes.');
} finally {rl.close(); db.close();}
