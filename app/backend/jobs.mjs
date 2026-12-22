import {randomUUID} from 'node:crypto';
export const phoneKey = v => String(v || '').replace(/\D/g,'').replace(/^91(?=\d{10}$)/,'');
export const validPhone = v => /^\+?[\d ().-]+$/.test(v) && /^\d{7,15}$/.test(phoneKey(v));
export function linkReply(s,b,actor,check){
  const j=s.jobs?.find(x=>x.id===b.id);
  check(j&&!['Won','Lost'].includes(j.stage),'Choose an open job.');
  const m=s.mail.find(x=>x.id===b.replyId&&x.pid===j.pid&&x.status==='Received');
  check(m&&['Interested','Question','Needs review'].includes(m.intent)&&s.people.some(p=>p.id===j.pid&&!p.blocked),'Choose a matching enquiry.');
  check(!m.jobId&&!s.jobs.some(x=>x.replyId===m.id),'Reply already linked.');
  m.jobId=j.id;
  (j.replyLinks??=[]).push({id:m.id,at:Date.now(),actor});
  return j.title;
}
export function saveJob(s,b,actor,check,member) {
  const jobs = s.jobs ??= [];
  const old = jobs.find(j=>j.id===b.id);
  check(!b.id || old, 'Job not found');
  const p = s.people.find(x=>x.id===(old?.pid || b.pid));
  check(p,'Choose a prospect');
  let inbound;
  if(b.replyId){
    inbound=s.mail.find(m=>m.id===b.replyId && m.pid===p.id && m.status==='Received');
    check(!old && !p.blocked && inbound && ['Interested','Question','Needs review'].includes(inbound.intent),
      'Choose an active buyer enquiry');
    check(!inbound.jobId&&!jobs.some(j=>j.replyId===inbound.id),'This reply already has a sales job.');
  }
  check(member(b.assignee),'Choose a current team member');
  const text = (v,max) => {
    check(typeof v==='string' && v.length<=max,'Check field length');
    return v.trim();
  };
  const title=text(b.title,120), note=text(b.note || '',500);
  check(title,'Enter a job name');
  const stage=b.stage;
  check(['Enquiry','Trial scheduled','Trial passed','Retry trial','Quote sent','Won','Lost'].includes(stage));
  const closed = ['Won','Lost'].includes(stage);
  check(!p.blocked || closed,'Suppressed prospect. Close the job without contacting them.');
  const next=closed?'':text(b.next || '',180), due=closed?'':b.due;
  if(!closed) {
    check(next && typeof due==='string' && /^\d{4}-\d\d-\d\d$/.test(due) &&
      Number.isFinite(Date.parse(due)) && new Date(due).toISOString().slice(0,10)===due,
      'Open jobs need a next action and valid date');
  }
  const ref=text(b.ref || '',80);
  const amount=String(b.amount ?? '').trim();
  check(!amount || /^\d{1,10}(\.\d{1,2})?$/.test(amount),'Use a non-negative INR amount with up to two decimals');
  check(stage!=='Quote sent' || (ref && amount),'Enter a quote reference and amount');
  check(stage!=='Won' || amount,'Enter the order value');
  check(stage!=='Lost' || note,'Record why the job was lost');
  const at=Date.now();
  const reorder=stage==='Won' && !p.blocked ? text(b.reorder||'',10) : '';
  check(!reorder || (/^\d{4}-\d\d-\d\d$/.test(reorder) && Number.isFinite(Date.parse(reorder)) &&
    new Date(reorder).toISOString().slice(0,10)===reorder),'Choose a valid reorder date.');
  const wonAt=stage==='Won' ? (old?.stage==='Won' ? old.wonAt||old.at : at) : null;
  const data={title,stage,reorder,wonAt,next,due,ref,amount,assignee:b.assignee,note,actor,at};
  if(old?.order) check(stage==='Won' && Number(amount)===Number(old.amount),'Tracked orders must retain their won stage and value.');
  const done=!!old?.next && b.completed==='yes';
  if(old) {
    const {history,order,orderHistory,replyLinks,...previous}=old;
    history.unshift({...previous,completedAt:done?at:null});
    Object.assign(old,data);
  } else {
    jobs.unshift({id:randomUUID(),pid:p.id,history:[],...data});
    if(inbound)Object.assign(jobs[0],{replyId:inbound.id,source:'Email reply'});
  }
  return title+' · '+stage;
}
