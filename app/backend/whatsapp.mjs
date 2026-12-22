import {createHmac, timingSafeEqual} from 'node:crypto';
import {waNumber} from './sales.mjs';
import {classify,cancelPending} from './workflow.mjs';
import {log} from './operations.mjs';

export function createWhatsApp(connections,load,save,check){
  const channels=new Map();
  for(const [id,c] of Object.entries(connections)){
    if(!c.waPhoneId)continue;
    if(!/^\d{5,30}$/.test(c.waPhoneId)||!id||typeof c.waVerifyToken!=='string'||c.waVerifyToken.length<32||
      typeof c.waAppSecret!=='string'||c.waAppSecret.length<16||channels.has(String(c.waPhoneId)))
      throw Error('Check WhatsApp settings. Each phone number ID must be unique and have both secrets.');
    channels.set(String(c.waPhoneId),{id,c});
  }
  return async function receive(req,res,phoneId){
    const channel=channels.get(phoneId);
    check(channel,'Unknown channel');
    const {id,c}=channel;
    if(req.method==='GET'){
      const params=new URL(req.url,'https://localhost').searchParams;
      check(params.get('hub.mode')==='subscribe' && params.get('hub.verify_token')===c.waVerifyToken);
      const challenge=params.get('hub.challenge');
      check(challenge && challenge.length<=256);
      res.writeHead(200,{'Content-Type':'text/plain'});
      res.end(challenge);
      return;
    }
    check(req.method==='POST');
    let size=0;
    const chunks=[];
    for await(const part of req){
      size+=part.length;
      check(size<=1000000);
      chunks.push(part);
    }
    const raw=Buffer.concat(chunks);
    const sig=req.headers['x-hub-signature-256'];
    check(/^sha256=[a-f0-9]{64}$/.test(sig) && timingSafeEqual(Buffer.from(sig.slice(7),'hex'),
      createHmac('sha256',c.waAppSecret).update(raw).digest()),'Invalid WhatsApp signature');
    const data=JSON.parse(raw);
    check(data.object==='whatsapp_business_account');
    const s=load(id);
    check(!s.demo);
    const inbox=s.waMessages??=[];
    const seen=new Set(inbox.map(m=>m.id));
    let dirty=false;
    for(const entry of data.entry||[])for(const change of entry.changes||[]){
      const value=change.value;
      if(change.field!=='messages'||value?.metadata?.phone_number_id!==phoneId)continue;
      for(const m of value.messages||[]){
        if(!m.id||seen.has(m.id)||!/^[1-9]\d{6,14}$/.test(m.from)||m.type!=='text'||typeof m.text?.body!=='string')continue;
        const matches=s.people.filter(p=>waNumber(p)===m.from);
        const body=m.text.body.trim().slice(0,4096);
        if(!body||!matches.length)continue;
        const stop=classify(body)==='Opt out'||/^(stop|unsubscribe|cancel|end|quit)\b/i.test(body);
        if(matches.length!==1&&!stop)continue;
        for(const p of matches){
          if(stop){
            delete p.waConsent;
            p.blocked=true;
            cancelPending(s,p);
          }else cancelPending(s,p,true);
        }
        seen.add(m.id);
        const p=matches[0];
        inbox.unshift({id:m.id,pid:p.id,body,at:Date.now(),stop});
        log(s,stop?'WhatsApp opt-out':'WhatsApp reply',p.name);
        dirty=true;
      }
    }
    if(dirty)save(id,s);
    res.writeHead(200,{'Content-Type':'text/plain'});
    res.end('OK');
  };
}
