const rules=[
  [/\b(refund|complaint|damaged|defective|wrong item|replacement|dispute|cancel|broken|late delivery|warranty)\b/i,'Service issue','Check the order and agree a resolution with the team'],
  [/\b(discounts?|too expensive|too high|cheaper|budget|best price|negotiate|lower price|price match|credit terms|objection)\b/i,'Price objection','Review the buyer’s objection and confirm approved terms'],
  [/\b(deliver\w*|dispatch\w*|ship\w*|in stock|availability|lead time|guarantee\w*|payment|invoice|bank|urgent|deadline|contract)\b/i,'Commitment requested','Verify dates, stock or payment details before replying'],
  [/\b(quotation|quotes?|pricing|prices?|rfq|rates?|cost)\b/i,'Quote request','Confirm specifications and prepare a quotation','Could you confirm the specification and quantity you need for the quote?'],
  [/\b(samples?|trials?|demo\w*)\b/i,'Trial request','Confirm the application and arrange a trial','What would you like to test, and which dates would suit your team?'],
  [/\b(meeting|meet|calendar|call|appointment)\b/i,'Meeting request','Check the calendar and agree a meeting time','Could you share two convenient times and your time zone for a call?'],
  [/\b(interested|brochure|catalogue|catalog|more information|more details|product details)\b/i,'Product interest','Confirm the application and recommend a product','Which application or product would you like more information about?']
];
export const validQuestion=q=>typeof q==='string'&&/^.{10,220}\?$/u.test(q)&&!/[\d@₹$€£%<>:]|www\.|\w\.\w|\b(guarantee|promise|will|confirmed|discount|available|delivery|ship|stock|price|cost|payment|bank|credit|approved|free)\b/i.test(q);
export const playDefaults=Object.fromEntries(rules.map(([,label,next])=>[label,next]));
const clean=text=>text.split(/^\s*(?:>|On .+wrote:|From:|---+\s*Original Message)/im)[0].trim();
const words=t=>new Set(t.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu)?.filter(x=>!['the','for','and','our','with','please','quote','from','this','that','need','price','your','you','can'].includes(x)));
function products(s,pid,text){
  const jobs=new Set((s.jobs||[]).filter(j=>j.pid===pid).map(j=>j.id));
  const tokens=words(text),found=new Map();
  for(const q of s.quotes||[]){
    if(!jobs.has(q.job)||!q.sentAt)continue;
    for(const item of q.items){
      const key=item.description.toLowerCase();
      const overlap=[...words(key)].filter(t=>tokens.has(t));
      if(overlap.length&&!found.has(key))found.set(key,{name:item.description,ref:q.ref,id:q.id,overlap});
    }
  }
  return [...found.values()].sort((a,b)=>b.overlap.length-a.overlap.length).slice(0,2);
}
export function salesQueue(s){
  const latest=new Map(),people=new Map(s.people.map(p=>[p.id,p]));
  for(const m of s.mail){
    if(m.status!=='Received' && m.status!=='Sent' && !(m.step===0&&['Review','Scheduled','Sending','Uncertain'].includes(m.status)))continue;
    if(!latest.has(m.pid)||latest.get(m.pid).at<=m.at)latest.set(m.pid,m);
  }
  const queue=[];
  for(const m of latest.values()){
    const p=people.get(m.pid);
    if(!p||p.blocked||!p.email||m.status!=='Received'||m.handled||!['Question','Interested','Needs review'].includes(m.intent))continue;
    const text=clean(m.body);
    const hits=rules.filter(([re])=>re.test(text));
    // Interest alone adds no second task to a specific request.
    if(hits.length>1&&hits.at(-1)[1]==='Product interest'&&
       !rules.at(-1)[0].test(text.replace(/\binterested\b/gi,'')))hits.pop();
    const [pattern,label,next,question]=hits[0]||[null,'Needs context','Read the conversation and clarify what the buyer needs'];
    const matched=pattern?.exec(text);
    const start=Math.max(0,(matched?.index||0)-45);
    const review=!question||hits.length>1||m.intent==='Needs review'||/\b(not|never|don.t|cannot|no|stop|remove|ignore|instead|avoid)\b/i.test(text)||m.assist?.review;
    const name=p.name?.split(/\s+/)[0];
    const greeting=name&&name!=='Team'?'Hi '+name+',':'Hello,';
    const ask=label==='Quote request'&&/\b\d+\s+[a-z]/i.test(text)?'Could you confirm the exact model or specification for the quote?':question;
    const play=s.plays?.[label];
    queue.push({pid:p.id,id:m.id,at:m.at,label,next:play||next,review:!!review,
      external:!!m.assist?.external,
      evidence:text.slice(start,start+150),reason:!question?next:hits.length>1?'Several requests in one message':review?'Check the wording before responding':'',
      products:products(s,p.id,text),ai:!!m.assist?.question,
      draft:review?'':greeting+'\n\nThanks for your enquiry. '+(m.assist?.question||ask)});
  }
  return queue.sort((a,b)=>Number(b.review)-Number(a.review)||a.at-b.at);
}
export async function prepareReplies(s,ids,generate,check){
  check(Array.isArray(ids)&&ids.length>0&&ids.length<=5&&new Set(ids).size===ids.length,'Choose one to five different replies.');
  const queue=salesQueue(s).filter(x=>ids.includes(x.id)&&!x.review&&!x.ai);
  check(queue.length===ids.length,'Reopen Inbox to review current requests.');
  let prepared=0,flagged=0;
  for(const x of queue){
    const message=s.mail.find(m=>m.id===x.id);
    const thread=s.mail.filter(m=>m.pid===x.pid&&['Sent','Received'].includes(m.status))
      .sort((a,b)=>a.at-b.at).slice(-6).map(m=>({direction:m.status,text:clean(m.body).slice(0,1500)}));
    try{
      const result=await generate({thread,request:x.label,products:x.products.map(p=>p.name),offer:s.offer});
      if(result?.review===true){message.assist={review:true};flagged++;continue;}
      const q=typeof result?.question==='string'?result.question.trim():'';
      if(result?.review!==false||!validQuestion(q))continue;
      message.assist={question:q};prepared++;
    }catch{break;}
  }
  return {prepared,flagged,local:queue.length-prepared-flagged};
}
