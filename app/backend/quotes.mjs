import {randomUUID} from 'node:crypto';
import {saveJob} from './jobs.mjs';
import {log} from './operations.mjs';

function dateOK(d){
  return typeof d==='string' && /^\d{4}-\d{2}-\d{2}$/.test(d) &&
    Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;
}
export function calculate(b,check){
  check(Array.isArray(b.items)&&b.items.length>0&&b.items.length<=30,'Use 1 to 30 lines.');
  function scaled(x,max){
    const value=String(x??'');
    check(/^\d{1,10}(\.\d{1,2})?$/.test(value),'Use non-negative amounts with up to two decimals.');
    const n=Math.round(Number(value)*100);
    check(n<=max,'Value exceeds limit.');
    return n;
  }
  const items=b.items.map(row=>{
    const description=String(row?.description||'').trim();
    check(description && description.length<=140,'Describe each item in 140 characters or less.');
    check(/^[1-9]\d{0,5}$/.test(String(row.qty)),'Enter a whole quantity from 1 to 999999.');
    const qty=Number(row.qty), price=scaled(row.price,999999999999);
    check(qty*price<=999999999999,'Line amount exceeds limit.');
    return {description,qty,price};
  });
  const subtotal=items.reduce((sum,i)=>sum+i.qty*i.price,0);
  const discount=scaled(b.discount??0,subtotal);
  const rate=scaled(b.rate??0,10000);
  const tax=Number((BigInt(subtotal-discount)*BigInt(rate)+5000n)/10000n);
  const total=subtotal-discount+tax;
  check(total>0 && total<=999999999999,'Quote total must be positive and under ₹10 billion.');
  return {items,subtotal,discount,rate,tax,total};
}
export function quotation(s,b,actor,check){
  const list=s.quotes??=[];
  const j=s.jobs?.find(x=>x.id===b.job);
  const p=s.people.find(x=>x.id===j?.pid);
  check(j&&p&&!p.blocked&&!['Won','Lost'].includes(j.stage),'Choose an open job with an active buyer.');
  const prev=list.find(q=>q.job===j.id);
  const at=Date.now();
  if(b.action==='quoteSent'){
    check(prev && prev.id===b.id && !prev.sentAt && b.confirm==='yes','Confirm the latest unsent version.');
    const today=new Date(at+19800000).toISOString().slice(0,10);
    check(prev.valid>=today,'This quote has expired. Create a revision.');
    check(dateOK(b.due)&&b.due>=today,'Choose today or later for follow-up (India time).');
    saveJob(s,{id:j.id,title:j.title,stage:'Quote sent',assignee:j.assignee,
      next:'Follow up on '+prev.ref,due:b.due,ref:prev.ref,amount:(prev.total/100).toFixed(2),note:j.note},
      actor,check,()=>true);
    prev.sentAt=at;
    prev.sentBy=actor;
    log(s,'Quote marked sent',prev.ref,actor);
    return {message:'Follow-up scheduled. No message was sent by Relaydesk.'};
  }
  check((prev?.id||'')===b.previous,'This quote changed. Open the latest version.');
  const terms=String(b.terms||'').trim();
  check(terms.length<=1000,'Shorten the customer terms.');
  const issued=new Date(at+19800000).toISOString().slice(0,10);
  check(dateOK(b.valid)&&b.valid>=issued,'Choose a valid expiry date from today onward (India time).');
  const version=(prev?.version||0)+1;
  const code=prev?.code||'Q-'+String((s.quoteSequence||0)+1).padStart(4,'0');
  const ref=code+'-R'+version;
  const quote={...calculate(b,check),id:randomUUID(),job:j.id,code,ref,version,
    seller:s.name,address:s.address,company:p.company,buyer:p.name,title:j.title,
    issued,valid:b.valid,terms,at,actor};
  if(!prev)s.quoteSequence=(s.quoteSequence||0)+1;
  list.unshift(quote);
  log(s,'Quote version saved',ref,actor);
  return {savedQuote:quote.id,message:'Quote saved for review'};
}
