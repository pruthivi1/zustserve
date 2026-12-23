import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const require=createRequire(import.meta.url);
const {chromium}=require('playwright'), {spawn,execFileSync}=require('node:child_process');
const {once}=require('node:events'), fs=require('node:fs'), net=require('node:net'), tls=require('node:tls');
const path=require('node:path'), assert=require('node:assert/strict');
(async()=>{
const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'rdmail-'));
const key=path.join(dir,'local-key.pem'),cert=path.join(dir,'local-cert.pem');
execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=localhost','-addext','subjectAltName=IP:127.0.0.1,DNS:localhost','-keyout',key,'-out',cert],{stdio:'ignore'});
const secureContext=tls.createSecureContext({key:fs.readFileSync(key),cert:fs.readFileSync(cert)});
fs.unlinkSync(key);
const messages=[];
function serve(socket,secure=false){
  let buffer='',inData=false,auth=false,recipient=false,content='';
  const reply=s=>socket.write(s+'\r\n');
  if(!secure)reply('220 localhost SMTP');
  socket.on('data',function handle(chunk){
    buffer+=chunk;
    while(buffer.includes('\r\n')){
      const cut=buffer.indexOf('\r\n'),line=buffer.slice(0,cut);buffer=buffer.slice(cut+2);
      if(inData){
        if(line!=='.'){content+=line+'\n';continue;}
        messages.push(content);reply('250 OK');inData=false;continue;
      }
      if(line.startsWith('EHLO'))reply(secure?'250-localhost\r\n250 AUTH PLAIN':'250-localhost\r\n250 STARTTLS');
      else if(line==='STARTTLS'&&!secure){
        socket.removeListener('data',handle);reply('220 TLS ready');
        serve(new tls.TLSSocket(socket,{isServer:true,secureContext}),true);return;
      }else if(secure&&line.startsWith('AUTH PLAIN ')){
        assert.equal(Buffer.from(line.slice(11),'base64').toString(),'\0test-user\0test-pass');
        auth=true;reply('235 OK');
      }else if(auth&&line==='MAIL FROM:<accounts@example.org>')reply('250 OK');
      else if(auth&&line==='RCPT TO:<owner@example.org>'){recipient=true;reply('250 OK');}
      else if(recipient&&line==='DATA'){inData=true;reply('354 Go');}
      else if(line==='QUIT')socket.end('221 Bye\r\n');
      else reply('550 rejected');
    }
  });
  socket.on('error',()=>{});
}
const smtp=net.createServer(s=>serve(s));
smtp.listen(0,'127.0.0.1');await once(smtp,'listening');
const origin='http://127.0.0.1:43596';
const env={
  SystemRoot:process.env.SystemRoot,DATA_DIR:dir,PORT:'43596',NODE_EXTRA_CA_CERTS:cert,VERIFY_SIGNUPS:'true',
  AUTH_FROM:'accounts@example.org',AUTH_MAIL_PROVIDER:'smtp',AUTH_SMTP_HOST:'127.0.0.1',
  AUTH_SMTP_PORT:String(smtp.address().port),AUTH_SMTP_USER:'test-user',AUTH_SMTP_PASS:'test-pass'
};
async function probe(args,answers,expected,pattern,extra={}){
  const child=spawn(process.execPath,[fileURLToPath(new URL('../scripts/check-account-mail.mjs',import.meta.url)),...args],
    {env:{...env,...extra},timeout:15000});
  let output='',index=0;
  child.stderr.on('data',chunk=>output+=chunk);
  child.stdout.on('data',chunk=>{
    output+=chunk;
    const step=answers[index];
    if(step && output.includes(step[0])){
      index++;
      child.stdin.write(step[1]()+'\n');
    }
  });
  const [status]=await once(child,'close');
  assert.equal(status,expected,output);
  assert.match(output,pattern);
  assert.equal(index,answers.length);
  assert.doesNotMatch(output,/test-pass|\d{8}/);
}
const server=spawn(process.execPath,[fileURLToPath(new URL('../backend/server.mjs',import.meta.url))],{env,stdio:['ignore','pipe','inherit']});
let browser;
try{
  await once(server.stdout,'data');
  await probe([],[],0,/TLS and login passed/);
  await probe([],[],1,/SMTP check failed/,{NODE_EXTRA_CA_CERTS:''});
  await probe([],[],1,/incomplete/,{AUTH_SMTP_PASS:''});
  await probe([],[],2,/unverified/,{AUTH_MAIL_PROVIDER:'resend',AUTH_MAIL_KEY:'fixture'});
  const inbox=['--inbox'],address=['you control:',()=> 'owner@example.org'];
  await probe(inbox,[['you control:',()=> 'a@example.org,b@example.org']],1,/single plain/);
  await probe(inbox,[address,['Type SEND',()=> 'NO']],1,/Cancelled/);
  assert.equal(messages.length,0);
  const confirm=[address,['Type SEND',()=> 'SEND']];
  await probe(inbox,[...confirm,['five minutes:',()=> '00000000']],1,/Code mismatch/);
  await probe(inbox,[...confirm,['five minutes:',()=>messages.at(-1).match(/test code is (\d{8})/)[1]]],0,/receipt confirmed/);
  assert.equal(messages.length,2);
  messages.length=0;
  console.log('PASS SMTP login, certificate refusal, missing settings, Resend status, cancellation and mailbox proof');
  browser=await chromium.launch({channel:'chrome',headless:true});
  const first=await browser.newPage(),second=await browser.newPage({viewport:{width:390,height:844}});
  const errors=[];
  for(const p of [first,second]){
    p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(10000);
    await p.goto(origin);
  }
  async function send(p,scope,subject){
    await p.click(scope+' [data-do=sendCode]');
    await p.locator(scope+' .notice').filter({hasText:'eligible'}).waitFor({timeout:20000}).catch(async e=>{console.log(errors,await p.locator(scope+' .err').allTextContents(),messages.length);throw e});
    const message=messages.at(-1)||'';
    assert(message.includes('Subject: '+subject));
    await p.fill(scope+' [name=code]',message.match(/code is (\d{8})/)[1]);
  }
  await first.click('[data-do=signup]');
  await first.fill('[name=name]','Fixture');
  await first.fill('[name=email]','owner@example.org');
  await first.fill('[name=password]','first-password');
  await send(first,'form','Confirm your Relaydesk email');
  await first.click('form button.primary');
  await first.getByText('Add your first buyer').waitFor();
  await first.click('a[href="#Settings"]');
  const report = first.locator('form[data-form=dailyReport]');
  await report.locator('[name=enabled]').check();
  await report.locator('[name=time]').fill('00:00');
  await report.locator('button').click();
  for(let i=0;i<100&&!messages.at(-1).includes('Relaydesk daily sales report');i++)
    await first.waitForTimeout(100);
  assert.match(messages.at(-1),/Relaydesk daily sales report/);
  assert.match(messages.at(-1),/To: owner@example.org/);
  await first.reload();
  await first.getByText(/Accepted by mail provider/).waitFor();
  await report.locator('[name=enabled]').uncheck();
  await report.locator('button').click();
  await first.getByText('Daily report disabled').waitFor();
  console.log('PASS daily report opt-in, SMTP submission to owner, status and opt-out');
  await second.fill('[name=email]','owner@example.org');
  await second.click('[data-do=recover]');
  assert.equal(await second.inputValue('dialog [name=email]'),'owner@example.org');
  await send(second,'dialog','Reset your Relaydesk password');
  await second.fill('dialog [name=password]','second-password');
  await second.click('dialog button.primary');
  await second.locator('dialog').waitFor({state:'hidden'});
  await first.reload();await first.locator('[data-do=recover]').waitFor();
  await second.fill('[name=password]','first-password');
  await second.click('form button.primary');await second.getByText('Invalid login').waitFor();
  await second.fill('[name=password]','second-password');
  await second.click('form button.primary');await second.getByText('Add your first buyer').waitFor();
  assert.equal(messages.length,3);assert.deepEqual(errors,[]);
  console.log('PASS real SMTP over loopback STARTTLS with authentication, signup, mobile reset, revoked session, old and new passwords');
}finally{await browser?.close();const closed=once(server,'close');server.kill();smtp.close();await closed;fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
