import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createIdentity,passwordHash,matches} from '../backend/identity.mjs';
import {accountMailer,resendReceipt} from '../backend/account-mail.mjs';

for(const value of [null,{}, {id:' '},{id:1}])
  await assert.rejects(resendReceipt(Response.json(value)));
assert.equal(await resendReceipt(Response.json({id:'accepted'})),'accepted');
const email='buyer@example.org';
const env={AUTH_FROM:'accounts@example.org',AUTH_MAIL_KEY:'fixture',VERIFY_SIGNUPS:'true'};
const db=new DatabaseSync(':memory:');
db.exec('CREATE TABLE users(email TEXT PRIMARY KEY,hash TEXT);CREATE TABLE sessions(email TEXT,token TEXT)');
db.prepare('INSERT INTO users VALUES(?,?)').run(email,passwordHash('original-pass'));
for(const token of ['a','b'])db.prepare('INSERT INTO sessions VALUES(?,?)').run(email,token);
const auth=createIdentity({db,env,check:assert,limit:()=>{}});
const row=()=>db.prepare('SELECT * FROM codes WHERE email=?').get(email);
const reset=code=>auth.reset(email,code,'replacement-pass');
const send=()=>auth.send(email,'reset');
let code,mode='ok',calls=0,finish;
const original=globalThis.fetch;
globalThis.fetch=async(url,opts)=>{
  calls++;
  assert.equal(url,'https://api.resend.com/emails');
  assert.equal(opts.redirect,'error');
  const body=JSON.parse(opts.body);
  assert.deepEqual(body.to,[email]);
  code=body.text.match(/\d{8}/)[0];
  if(mode==='delayed')await new Promise(resolve=>finish=resolve);
  if(mode==='error')return new Response(null,{status:503});
  return Response.json(mode==='missing'?{}:{id:'accepted'});
};
try{
  const unknown=await auth.send('unknown@example.org','reset');
  assert.equal(calls,0);
  await assert.rejects(accountMailer(env)('a@example.org,b@example.org','Test','Test'));
  assert.equal(calls,0);
  mode='missing';
  assert.deepEqual(await send(),unknown);
  assert(!row());
  mode='ok';
  assert.deepEqual(await send(),unknown);
  assert(row());
  assert.throws(()=>auth.consume(email,'signup',code));
  for(let i=0;i<5;i++)assert.throws(()=>reset('00000000'));
  assert.throws(()=>reset(code));
  await send();
  db.exec('UPDATE codes SET expires=1');
  assert.throws(()=>reset(code));
  await send();
  const valid=code, previous=row();
  mode='error';
  assert.deepEqual(await send(),unknown);
  assert.deepEqual(row(),previous);
  db.exec("CREATE TRIGGER rollback_test BEFORE DELETE ON sessions BEGIN SELECT RAISE(ABORT,'rollback'); END");
  assert.throws(()=>reset(valid),/rollback/);
  assert(matches('original-pass',db.prepare('SELECT hash FROM users').get().hash));
  assert.equal(row().digest,previous.digest);
  db.exec('DROP TRIGGER rollback_test');
  mode='delayed';
  const waiting=send(), before=calls;
  await send();
  assert.equal(calls,before);
  reset(valid);
  finish();
  await waiting;
  assert(!row());
  assert.throws(()=>reset(valid));
  assert.equal(db.prepare('SELECT count(*) n FROM sessions').get().n,0);
  assert(matches('replacement-pass',db.prepare('SELECT hash FROM users').get().hash));
  console.log('PASS account mail acceptance, failed resend, privacy, expiry, attempt limit, rollback, delayed replies and session revocation');
}finally{globalThis.fetch=original;db.close();}

// Model Gmail responses locally. No connection to a real inbox.
const {default:nodemailer}=await import('nodemailer');

const originalTransport=nodemailer.createTransport;
try {
  let tries=0, failure;
  nodemailer.createTransport=()=>({async sendMail(msg){
    tries++;
    assert.equal(msg.text,'fixture');
    if (tries===1 || failure.always) throw failure;
    return {accepted:[email],rejected:[],response:'250 ok'};
  }});
  const smtp=accountMailer({AUTH_MAIL_PROVIDER:'smtp',AUTH_FROM:'accounts@example.org',
    AUTH_SMTP_HOST:'smtp.example.org',AUTH_SMTP_USER:'fixture',AUTH_SMTP_PASS:'fixture'});
  const submit=()=>smtp(email,'Test','fixture');
  failure={responseCode:451};
  await submit();
  assert.equal(tries,2);
  for (failure of [{responseCode:550},{code:'ETIMEDOUT'},{code:'EAUTH',responseCode:454},{responseCode:421,always:true}]) {
    tries=0;
    await assert.rejects(submit(),err=>err===failure);
    assert.equal(tries,failure.always?2:1);
  }
  console.log('PASS SMTP temporary rejection retry, permanent rejection, timeout and authentication handling');
} finally {nodemailer.createTransport=originalTransport;}
