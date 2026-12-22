function replyKind(m){
  const text=m.body.split(/^\s*(?:>|On .+wrote:|From:|---+\s*Original Message)/im)[0];
  if(/\b(quotation|quotes?|pricing|prices?|rfq|rates?|cost)\b/i.test(text))return ['Pricing mentioned','Confirm quantities and prepare a quote'];
  if(/\b(samples?|trials?|demo)\b/i.test(text))return ['Trial or sample mentioned','Confirm trial requirements and date'];
  if(/\b(meeting|meet|calendar|call)\b/i.test(text))return ['Meeting mentioned','Agree a time to talk'];
  return ['Buyer reply','Review and answer the enquiry'];
}
function canHandoff(m){
  return m?.status==='Received' && ['Interested','Question','Needs review'].includes(m.intent) && by[m.pid] && !by[m.pid].blocked;
}
function replyJobButton(p){
  const m=received.find(x=>x.pid===p.id);
  if(!canHandoff(m))return '';
  const job=s.jobs?.find(j=>j.replyId===m.id||j.id===m.jobId);
  if(job)return btn('Open linked job','jobEdit','','',job.id);
  return btn('Create job from reply','replyJob','','',m.id)+
    (s.jobs?.some(j=>j.pid===p.id&&!jobClosed(j))?btn('Link to existing job','chooseJob','','',m.id):'');
}
function chooseReplyJob(id){
  const m=s.mail.find(x=>x.id===id);
  if(!canHandoff(m))return;
  const jobs=s.jobs.filter(j=>j.pid===m.pid&&!jobClosed(j));
  modal('Link reply to a job',form('linkReply','<p>'+esc(m.body.slice(0,300))+'</p>'+
    '<input type="hidden" name="replyId" value="'+esc(id)+'">'+
    select('Open job','id',jobs.map(j=>[j.id,j.title+' · '+j.stage+' · '+j.due]))+
    '<p>This clears the reply from priorities and keeps the existing deadline.</p>'+submit('Link reply')));
  dlg.querySelector('form').dataset.revision=s.rev;
}
function startReplyJob(id){
  const m=s.mail.find(x=>x.id===id);
  if(!canHandoff(m))return toast('Reopen the conversation to check this reply.');
  jobAction('jobNew',m.pid);
  const f=dlg.querySelector('form'),e=f.elements;
  e.pid.closest('label').hidden=true;
  f.insertAdjacentHTML('afterbegin','<input type="hidden" name="replyId" value="'+esc(m.id)+'"><div class="briefSource"><b>'+esc(by[m.pid].company+' · '+by[m.pid].name)+'</b><p>'+esc(m.body.slice(0,350))+'</p></div>');
  e.title.value=(m.subject && m.subject!=='New conversation'?m.subject:'Enquiry from '+by[m.pid].company).slice(0,120);
  e.next.value=replyKind(m)[1];
  e.title.focus();
}
function priorities(){
  const jobs=s.jobs||[],linked=new Set(jobs.map(j=>j.replyId)),latest=new Map(),out=[];
  const day=jobDay(),{latest:versions,sent:quoted}=quoteReview();
  function add(rank,key,pid,why,action,label,id){
    out.push({rank,key,pid,why,action,label,id});
  }
  for(const m of s.mail){
    if(!['Received','Sent'].includes(m.status) && !(m.step===0 && ['Review','Scheduled','Sending','Uncertain'].includes(m.status)))continue;
    const previous=latest.get(m.pid);
    if(!previous || previous.at<=m.at)latest.set(m.pid,m);
  }
  for(const m of latest.values()){
    if(!canHandoff(m)||m.handled||m.jobId||linked.has(m.id))continue;
    const flagged=s.salesQueue?.find(x=>x.id===m.id&&x.review);
    if(flagged){add(1,m.at,m.pid,flagged.label+' · '+flagged.next,'thread','Review reply',m.pid);continue;}
    const [reason]=replyKind(m);
    add(reason==='Buyer reply'?3:1,m.at,m.pid,reason+' · '+m.body.slice(0,95),'thread','Review reply',m.pid);
  }
  for(const j of jobs){
    const p=by[j.pid];
    if(!p)continue;
    const push=(rank,due,why,a,label,id=j.id)=>add(rank,Date.parse(due)||j.at,j.pid,j.title+' · '+why,a,label,id);
    const o=j.order;
    if(j.stage==='Won'){
      const due=[];
      if(o?.paymentDue && o.paymentDue<=day)due.push(jobMoney(orderBalance(j)/100)+' due '+jobDate(o.paymentDue));
      if(o?.deliveryDue && o.deliveryDue<=day)due.push('Delivery due '+jobDate(o.deliveryDue));
      if(due.length)push(0,orderDue(j),due.join(' · '),'orderEdit','Update order');
      if(!p.blocked&&j.reorder&&j.reorder<=day)push(4,j.reorder,'Repeat order check · '+jobDate(j.reorder),'jobEdit','Review job');
      continue;
    }
    if(jobClosed(j)||p.blocked)continue;
    const q=versions.get(j.id);
    if(q && q.valid<qToday())push(1,q.valid,q.ref+' expired '+jobDate(q.valid),'qtView','Review quote',q.id);
    else if(j.stage==='Trial passed'&&!quoted.has(j.id))push(2,j.due,q?'Draft waiting for review':'Trial passed · quote needed',q?'qtView':'qtNew',q?'Review draft':'Prepare quote',q?.id||j.id);
    else if(j.due<=day)push(j.due<day?1:3,j.due,j.next+' · '+jobDate(j.due),'jobEdit','Open job');
  }
  return out.sort((a,b)=>a.rank-b.rank||a.key-b.key);
}
function dailyBrief(all=false){
  const list=priorities();
  if(!list.length)return '';
  return '<section class="clientGuide brief"><div class="row"><h2 class="push">Sales priorities · '+list.length+'</h2>'+
    (!all&&list.length>4?btn('View all','briefAll','link'):'')+'</div><small>Due orders first, then overdue work and buyer requests. Reply suggestions use keywords.</small>'+
    list.slice(0,all?list.length:4).map(x=>'<div class="briefItem"><div><b>'+esc(by[x.pid].company||by[x.pid].name)+'</b><small>'+esc(x.why)+'</small></div><div class="actions">'+btn(x.label,x.action,'','',x.id)+btn('History','buyerHistory','link','',x.pid)+'</div></div>').join('')+'</section>';
}
function buyerHistory(pid){
  const p=by[pid],events=[],jobs=(s.jobs||[]).filter(j=>j.pid===pid),ids=new Set(jobs.map(j=>j.id));
  const add=(at,title,body,action,label,id)=>events.push({at,title,body,action,label,id});
  for(const m of s.mail){
    if(m.pid!==pid||!['Received','Sent'].includes(m.status))continue;
    add(m.at,m.status==='Received'?'Reply · '+m.intent:'Email sent',m.body.slice(0,220),'thread','Conversation',pid);
  }
  for(const j of jobs){
    for(const l of j.replyLinks||[])add(l.at,'Reply linked · '+j.title,l.actor,'jobEdit','Open job',j.id);
    for(const v of [j,...j.history])add(v.at,v.title+' · '+v.stage,[v.source,v.ref,v.amount?jobMoney(v.amount):'',v.next,v.due,v.assignee].filter(Boolean).join(' · '),'jobEdit','Open job',j.id);
    for(const o of [j.order,...(j.orderHistory||[])])if(o)add(o.at,j.title+' · '+o.delivery,'Received '+jobMoney(o.received/100)+' · Balance '+jobMoney((Math.round(Number(j.amount)*100)-o.received)/100)+' '+o.memo,'orderEdit','Order',j.id);
  }
  for(const q of qList())if(ids.has(q.job)){
    add(q.at,q.ref+' · Saved',q.title+' · '+qMoney(q.total),'qtView','Quotation',q.id);
    if(q.sentAt)add(q.sentAt,q.ref+' · Marked sent',qMoney(q.total),'qtView','Quotation',q.id);
  }
  modal('Customer history', '<div class="brief"><h3>'+esc(p.company+' · '+p.name)+'</h3><p>'+esc(p.email||p.phone)+' · '+esc(p.stage)+'</p>'+
    btn('Contact','person','link','',pid)+replyJobButton(p)+
    (events.sort((a,b)=>b.at-a.at).map(x=>'<div class="briefItem"><div><small>'+date(x.at)+'</small><b>'+esc(x.title)+'</b><small>'+esc(x.body)+'</small></div>'+btn(x.label,x.action,'link','',x.id)+'</div>').join('')||'<p>No emails or sales jobs recorded yet.</p>')+'</div>');
}

function assistantPanel(){
  const queue=s.salesQueue||[];
  if(!queue.length)return '';
  const flagged=queue.filter(x=>x.review).length;
  return '<div class="assistPanel"><div class="row"><h2 class="push">Sales assistant</h2>'+
    (s.owner&&s.ai&&queue.some(x=>!x.review&&!x.ai)?btn('Prepare with AI','assistChoose'):'')+
    '</div><p>'+flagged+' need human review · '+(queue.length-flagged)+' suggested replies · Nothing sent</p>'+
    assistantRows(queue.slice(0,3))+(queue.length>3?btn('View all '+queue.length,'assistList','link'):'')+'</div>';
}
function assistantRows(queue){
  return queue.map(x=>'<div class="briefItem"><div><b>'+esc(by[x.pid].company||by[x.pid].name)+'</b> · '+esc(x.label)+
    '<small>'+esc(x.next)+'</small></div>'+btn(x.review?'Review request':x.external?'Connector draft':x.ai?'AI draft':'View draft','thread','','',x.pid)+'</div>').join('');
}
function assistantDetail(pid){
  const x=s.salesQueue?.find(item=>item.pid===pid);
  const last=received.find(m=>m.pid===pid);
  if(!x)return last?.handled&&!by[pid].blocked?btn('Reopen for review','assistReopen','link','',last.id):'';
  return '<div class="assistPanel"><small>'+(x.review?'Human review needed':x.external?'Connector draft · check before using':x.ai?'AI draft · check before using':'Local suggestion')+
    '</small><h3>'+esc(x.label)+'</h3><p>'+esc(x.evidence)+'</p><b>Next step</b><p>'+esc(x.next)+'</p>'+
    (x.products.length?'<b>Related items from this buyer’s sent quotes</b>'+x.products.map(item=>
      '<div>'+btn(esc(item.name+' · '+item.ref),'qtView','link','',item.id)+'<small>Matched '+esc(item.overlap.join(', '))+'</small></div>').join(''):'')+
    (x.review?'<p>'+esc(x.reason===x.next?'Write a response after checking the facts.':x.reason)+'</p>':'<div class="assistDraft">'+esc(x.draft)+'</div>')+
    '<div class="actions">'+(x.draft?btn('Use draft','assistUse','','',x.id):'')+btn('Mark handled','assistDone','link','',x.id)+'</div></div>';
}
function assistantAction(a,id){
  const queue=s.salesQueue||[];
  if(a==='assistList')return modal('Sales assistant',assistantRows(queue));
  if(a==='assistUse'){
    const entry=queue.find(x=>x.id===id),box=dlg.querySelector('form[data-form=answer] textarea');
    if(!entry?.draft||box?.form.dataset.id!==entry.pid)return;
    if(box.value.trim()&&!confirm('Replace the text you entered with this suggestion?'))return;
    box.value=entry.draft;box.focus();box.scrollIntoView({block:'center'});return;
  }
  if(a==='assistDone'||a==='assistReopen'){
    if(a==='assistDone'&&dlg.querySelector('textarea')?.value.trim()&&!confirm('Close this reply and discard your unsaved response?'))return;
    return api('assistantHandled',{id,handled:a==='assistDone'});
  }
  if(a==='assistChoose'){
    const candidates=queue.filter(x=>!x.review&&!x.ai);
    modal('Prepare AI replies','<p>Choose up to five buyers. Each request shares that buyer’s last six messages, related product names and your offer with the configured AI provider. Usage charges may apply.</p><p>Drafts stay in Inbox for review.</p>'+
      candidates.map(x=>'<label class="jobCheck"><input type="checkbox" value="'+esc(x.id)+'">'+esc(by[x.pid].name+' · '+by[x.pid].company+' · '+x.label)+'</label>').join('')+
      btn('Prepare drafts','assistRun','primary'));
    return;
  }
  if(a==='assistRun'){
    const ids=Array.from(dlg.querySelectorAll('input:checked'),el=>el.value);
    if(!ids.length||ids.length>5)return toast('Choose one to five buyers.');
    return api('assistantPrepare',{ids});
  }
}
