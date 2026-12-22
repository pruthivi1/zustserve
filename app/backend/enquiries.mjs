import {randomUUID,createHash} from 'node:crypto';
import {validPhone} from './jobs.mjs';
export function stageInbound(s,b,source,check){
  const field=(key,max)=>{
    const value=b[key]??'';
    check(typeof value==='string'&&value.length<=max,'Check field length.');
    return value.trim();
  };
  const id=field('eventId',100);
  check(/^[a-zA-Z0-9_.:-]{1,100}$/.test(id),'Supply a unique event ID.');
  const query=source+':'+createHash('sha256').update(id).digest('hex');
  const queue=s.enquiries??=[];
  if(queue.some(x=>x.query===query)||s.resolvedQueries?.includes(query))return false;
  check(queue.length<300,'The enquiry queue is full. Please try later.');
  const name=field('name',100),company=field('company',100),title=field('title',120),
    phone=field('phone',30),email=field('email',254).toLowerCase(),note=field('note',500);
  check(name&&company&&title,'Enter your name, company and request.');
  check((phone||email)&&(!phone||validPhone(phone))&&(!email||/^[^\s@,<>;]+@[^\s@,<>;]+\.[^\s@,<>;]+$/.test(email)),
    'Provide a valid email or phone number.');
  queue.unshift({name,company,title,email,phone,note,query,source,time:new Date().toISOString()});
  return true;
}
const esc=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export function enquiryPage(name,done=false,error='',input={}){
  const fields=[['name','Your name',100],['company','Company',100],['email','Email',254],['phone','Phone',30],['title','What do you need?',120]];
  const event=/^[a-f0-9-]{36}$/.test(input.eventId||'')?input.eventId:randomUUID();
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Enquiry · '+esc(name)+'</title><link rel="stylesheet" href="/enquiry.css"></head><body><main><b>'+esc(name)+'</b>'+
    (done?'<h1>Enquiry received</h1><p>Thank you. The sales team can now review your request.</p>':
    '<h1>Request a quote</h1><p>Include an email address or phone number so the team can respond.</p>'+
    (error?'<p role="alert">'+esc(error)+'</p>':'')+
    '<form method="post"><input type="hidden" name="eventId" value="'+event+'">'+fields.map(([k,title,n])=>
      '<label>'+title+'<input type="'+(k==='email'?'email':k==='phone'?'tel':'text')+'" name="'+k+'" maxlength="'+n+'" value="'+esc(input[k]||'')+'" '+(['phone','email'].includes(k)?'':'required')+'></label>').join('')+
    '<label>Details (optional)<textarea rows="3" name="note" maxlength="500">'+esc(input.note||'')+'</textarea></label><small>Your details go to this business for this enquiry. This form does not sign you up for marketing.</small><button>Submit enquiry</button></form>')+'</main></body></html>';
}
