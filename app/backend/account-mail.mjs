import nodemailer from 'nodemailer';
import {randomUUID} from 'node:crypto';

const address=/^[^\s@,;:<>"]+@[^\s@,;:<>"]+\.[^\s@,;:<>"]+$/;
export async function resendReceipt(response){
  if (!response.ok) throw Object.assign(Error('Email submission failed'), {status:response.status});
  const id=(await response.json())?.id;
  if(typeof id!=='string'||!id.trim())throw Error('Email submission not confirmed');
  return id;
}
export function accountMailConfig(env){
  const provider=env.AUTH_MAIL_PROVIDER || 'resend';
  const from=env.AUTH_FROM || '';
  const port=Number(env.AUTH_SMTP_PORT || 587);
  const smtp=provider==='smtp';
  const enabled=address.test(from) && (smtp ?
    !!env.AUTH_SMTP_HOST && /^[a-z0-9.-]+$/i.test(env.AUTH_SMTP_HOST) &&
    Number.isInteger(port) && port>=1 && port<=65535 &&
    !!env.AUTH_SMTP_USER?.trim() && !!env.AUTH_SMTP_PASS :
    provider==='resend' && !!env.AUTH_MAIL_KEY?.trim() &&
    (env.NODE_ENV!=='production' || /^re_[a-zA-Z0-9_-]{13,}$/.test(env.AUTH_MAIL_KEY)));
  return {enabled,provider,from,port};
}

function smtpTransport(env,port){
  return nodemailer.createTransport({
    host:env.AUTH_SMTP_HOST,port,secure:port===465,requireTLS:true,
    tls:{rejectUnauthorized:true,minVersion:'TLSv1.2'},
    auth:{user:env.AUTH_SMTP_USER,pass:env.AUTH_SMTP_PASS},
    connectionTimeout:10000,greetingTimeout:10000,socketTimeout:15000,
    disableFileAccess:true,disableUrlAccess:true
  });
}

export async function verifyAccountSMTP(env){
  const {enabled,provider,port}=accountMailConfig(env);
  if(!enabled || provider!=='smtp')throw Error('SMTP is not configured');
  const transport=smtpTransport(env,port);
  try{await transport.verify();}finally{transport.close();}
}

export function accountMailer(env){
  const {enabled,provider,from,port}=accountMailConfig(env);
  if(!enabled)return null;
  const transport=provider==='smtp' ? smtpTransport(env,port) : null;
  return async (email,subject,text)=>{
    if(!address.test(email))throw Error('Invalid recipient');
    const message={from,to:[email],subject,text};
    if(transport){
      const submit=()=>transport.sendMail({...message,envelope:{from,to:[email]}});
      let result;
      try {
        result=await submit();
      } catch (error) {
        // Only retry explicit temporary SMTP rejections. A timeout after DATA
        // can mean the original email was already accepted.
        const status=error?.responseCode;
        if (!Number.isInteger(status) || status<400 || status>=500 || error.code==='EAUTH') throw error;
        await new Promise(resolve=>setTimeout(resolve,1500));
        result=await submit();
      }
      if(result.accepted?.length!==1 || result.rejected?.length || !/^2\d\d/.test(result.response))
        throw Error('SMTP submission not accepted');
      return;
    }
    const r=await fetch('https://api.resend.com/emails',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),
      headers:{Authorization:'Bearer '+env.AUTH_MAIL_KEY,'Content-Type':'application/json',
        'Idempotency-Key':randomUUID()},
      body:JSON.stringify(message)
    });
    await resendReceipt(r);
  };
}
