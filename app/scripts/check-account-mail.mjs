import {randomInt} from 'node:crypto';
import {createInterface} from 'node:readline/promises';
import {accountMailConfig, accountMailer, verifyAccountSMTP} from '../backend/account-mail.mjs';

async function run(args,env){
  if(args.length>1 || (args.length && args[0]!=='--inbox')){
    console.error('Usage: node scripts/check-account-mail.mjs [--inbox]');
    return 1;
  }
  const {enabled,provider}=accountMailConfig(env);
  if(!enabled){
    console.error('Account mail is incomplete. Check AUTH_FROM and the selected provider settings.');
    return 1;
  }
  if(!args.length){
    if(provider==='resend'){
      console.log('Resend settings present. Credentials and receipt remain unverified. Use --inbox for a delivery test.');
      return 2;
    }
    try{
      await verifyAccountSMTP(env);
      console.log('SMTP TLS and login passed. No message sent. Use --inbox to verify receipt.');
      return 0;
    }catch{
      console.error('SMTP check failed. Check network access, hostname, port, TLS and login.');
      return 1;
    }
  }
  const input=createInterface({input:process.stdin,output:process.stdout});
  const closed=new AbortController();
  input.once('close',()=>closed.abort());
  const ask=async prompt=>(await input.question(prompt,{
    signal:AbortSignal.any([closed.signal,AbortSignal.timeout(300000)])
  })).trim();
  try{
    const recipient=await ask('Enter one authorised test mailbox you control: ');
    if(!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(recipient)){
      console.error('Enter a single plain email address.');
      return 1;
    }
    if(await ask('Type SEND to send one test to '+recipient+': ')!=='SEND'){
      console.error('Cancelled. No message sent.');
      return 1;
    }
    const code=String(randomInt(10000000,100000000));
    try{
      await accountMailer(env)(recipient,'Relaydesk delivery test',
        'Your delivery test code is '+code+'. It expires in five minutes. It cannot reset a password.');
    }catch{
      console.error('Submission unconfirmed. Check provider activity before retrying.');
      return 1;
    }
    const answer=await ask('Provider accepted the message. Enter the test code within five minutes: ');
    if(answer!==code){
      console.error('Code mismatch. Receipt unverified.');
      return 1;
    }
    console.log('Test mailbox receipt confirmed. Account records were unchanged.');
    return 0;
  }finally{input.close();}
}
try{process.exitCode=await run(process.argv.slice(2),process.env);}
catch{console.error('Check interrupted or timed out. Receipt unverified.');process.exitCode=1;}
