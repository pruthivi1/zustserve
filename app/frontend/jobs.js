const jobStages=['Enquiry','Trial scheduled','Trial passed','Retry trial','Quote sent','Won','Lost'];
const jobClosed=j=>['Won','Lost'].includes(j.stage);
const jobDay=()=>new Intl.DateTimeFormat('sv-SE').format(new Date());
const jobMoney=n=>Number(n).toLocaleString('en-IN',{style:'currency',currency:'INR'});
const jobDate=d=>new Date(d+'T12:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'});
let jobFilter='Open', jobsWorkspace;
function jobsView(){
  if(jobsWorkspace!==s.id){jobsWorkspace=s.id;jobFilter='Open';}
  const jobs=s.jobs||[], active=jobs.filter(j=>!jobClosed(j)), today=jobDay();
  const groups={
    Open:active,
    Mine:active.filter(j=>j.assignee===s.email),
    Overdue:active.filter(j=>j.due<today),
    'Due today':active.filter(j=>j.due===today),
    Quotes:active.filter(j=>j.stage==='Quote sent'),
    Closed:jobs.filter(jobClosed)
  };
  const rows=groups[jobFilter].sort((a,b)=>a.due.localeCompare(b.due)||b.at-a.at);
  const won=jobs.filter(j=>j.stage==='Won');
  const total=list=>jobMoney(list.reduce((n,j)=>n+Number(j.amount),0));
  return head('Today','Sales jobs · '+jobDate(today)+' · Dates use your local calendar',
    btn('Add prospect','add')+(jobs.length?btn('Export jobs','jobExport'):'')+btn('New job','jobNew','primary','plus'))+
    orderReminder()+reorderList(jobs,today)+marketPanel()+
    '<section class="jobs"><div class="jobStats">'+
    [['Overdue',groups.Overdue.length],['Due today',groups['Due today'].length],['Quotes outstanding',total(groups.Quotes)],['Orders won',total(won)]]
    .map(([label,v])=>'<div><small>'+label+'</small><strong>'+v+'</strong></div>').join('')+
    '</div><div class="actions">'+Object.keys(groups).map(k=>btn(k+' · '+groups[k].length,'jobFilter',k===jobFilter?'primary':'','',k)).join('')+'</div>'+
    (rows.length?rows.map(j=>{
      const p=by[j.pid];
      const when=!j.due?j.stage:j.due<today?'Overdue':j.due===today?'Today':'Upcoming';
      return '<div class="jobRow"><div class="'+(when==='Overdue'?'late':'')+'"><b>'+when+'</b><small>'+(j.due?jobDate(j.due):date(j.at))+'</small></div>'+
        '<div><b>'+esc(j.title)+'</b><small>'+esc(p.company+' · '+p.name)+'</small>'+pill(j.stage)+'</div>'+
        '<div>'+esc(p.blocked?'Suppressed · close only':j.next||j.note)+'<small>'+esc(j.assignee===s.email?'You':j.assignee)+'</small></div>'+
        '<div>'+(j.amount?jobMoney(j.amount):'')+'<small>'+esc(j.ref)+'</small></div>'+
        '<div class="actions">'+btn('Open','jobEdit','','',j.id)+(j.stage==='Won'?btn('Order','orderEdit','','',j.id):'')+quoteJobButton(j,p)+btn('Contact','person','link','',p.id)+'</div></div>';
    }).join(''):'<div class="empty"><h3>'+(jobs.length?'No jobs in this view':'Start with a customer waiting for a quote')+'</h3><p>'+(jobs.length?'Try another filter.':'Add a prospect with a phone or email, then create a job with a next action.')+'</p></div>')+
    jobWeek(jobs)+'<p>Job totals are in INR and separate from the original USD pipeline. No messages are sent by these tasks.</p></section>';
}
function jobContact(p){
  const jobs=(s.jobs||[]).filter(j=>j.pid===p.id);
  return waTools(p)+'<div class="actions">'+(!p.blocked?btn('New job','jobNew','','plus',p.id):'')+
    jobs.map(j=>btn(esc(j.title),'jobEdit','link','',j.id)).join('')+'</div>'+
    (s.owner && !s.demo && p.email && !p.blocked ?
      (p.optIn?'<small>Sales email opt-in · '+esc(p.optIn.source)+' · '+date(p.optIn.at)+'</small>'+btn('Remove permission','jobRemove','link','',p.id):
      btn('Record sales email opt-in','jobPermission','link','',p.id)):'');
}
function jobRevisionMatches(f){return String(s.rev)===f.dataset.revision;}
function jobAction(action,id){
  if(action==='jobFilter'){jobFilter=id;render();return;}
  if(action==='jobExport'||action==='jobOrderExport'){
    const orders=action==='jobOrderExport';
    const rows=orders?orderGroups()[orderFilter]:s.jobs;
    const keys=orders?['company','contact','title','ref','assignee','amount','delivery','deliveryDue','received','balance','paymentDue','updated','memo']:
      ['company','contact','title','stage','assignee','next','due','ref','amount','reorder','source','note'];
    const cell=x=>'"'+String(x??'').replace(/^([\s]*[=+@-])/,"'$1").replaceAll('"','""')+'"';
    const csv=[keys.join(','),...rows.map(j=>{
      const row={...j,company:by[j.pid].company,contact:by[j.pid].name};
      const o=j.order;
      if(orders)Object.assign(row,o?{delivery:o.delivery,deliveryDue:o.deliveryDue,received:(o.received/100).toFixed(2),
        balance:(orderBalance(j)/100).toFixed(2),paymentDue:o.paymentDue,updated:new Date(o.at).toISOString(),memo:o.memo}:{delivery:'Untracked'});
      return keys.map(k=>cell(row[k])).join(',');
    })].join('\r\n');
    const a=document.createElement('a');
    a.download=orders?'zustserve-orders-'+orderFilter+'-'+jobDay()+'-INR.csv':'zustserve-jobs-INR.csv';
    a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);return;
  }
  if(action==='jobRemove'){
    if(confirm('Remove email permission and return scheduled messages to review?'))return api('permission',{id,remove:'yes'});
    return;
  }
  if(action==='jobPermission')return modal('Sales email permission',form('permission',
    '<p>'+esc(by[id].email)+' · Only record permission the recipient actually gave. Public addresses and domain checks do not qualify.</p>'+
    field('When and how they opted in','source','','text','required maxlength="250"')+
    '<label class="jobCheck"><input type="checkbox" name="confirm" value="yes" required> This person explicitly opted in to our sales emails and follow-ups.</label>'+submit('Record permission'),id));
  const j=action==='jobEdit'?s.jobs.find(x=>x.id===id):null;
  const contacts=people.filter(x=>!x.blocked);
  if(!j&&!contacts.length)return go('add');
  const choices=arr=>arr.map(x=>[x,x]);
  const events=(j?.history||[]).map(v=>'<p><b>'+esc(v.stage)+'</b> · '+date(v.at)+' · '+esc(v.actor)+'<br>'+
    esc([v.title,v.assignee,v.next,v.due,v.ref,v.amount?jobMoney(v.amount):'',v.note,v.completedAt?'Completed '+date(v.completedAt):''].filter(Boolean).join(' · '))+'</p>').join('');
  const stages=j?.order?['Won']:by[j?.pid]?.blocked?['Won','Lost']:jobStages;
  modal(j?'Update job':'New sales job',form('saveJob',
    (j?'<p>'+esc(by[j.pid].company+' · '+by[j.pid].name)+'</p>'+btn('Customer history','buyerHistory','link','',j.pid):select('Prospect','pid',contacts.map(p=>[p.id,p.company+' · '+p.name+' · '+(p.phone||p.email)]),id))+
    field('Product or job','title',j?.title,'text','required maxlength="120"')+
    select('Stage','stage',choices(stages),j?.stage)+
    select('Responsible team member','assignee',s.members.map(m=>[esc(m.email),m.email===s.email?'You':m.email]),j?.assignee||s.email)+
    (j?.next?'<label class="jobCheck"><input type="checkbox" name="completed" value="yes"> Completed · '+esc(j.next)+'</label>':'')+
    '<div class="jobNext">'+field('Next action','next',j?.next,'text','maxlength="180"')+field('Due date','due',j?.due||jobDay(),'date','')+'</div>'+
    field('Quote reference / revision','ref',j?.ref,'text','maxlength="80"')+
    field('Quote or order amount (INR)','amount',j?.amount,'number','min="0" step="0.01"')+
    area('Trial result, notes or loss reason','note',j?.note,'maxlength="500" rows="2"')+
    '<div class="jobReorder">'+field('Repeat order reminder (optional)','reorder',j?.reorder,'date','')+'<small>Appears in Today. No automatic messages.</small></div>'+
    (s.ai && !by[j?.pid]?.blocked ? '<div class="jobAdvice"><p>Only the note above goes to your AI provider. Review suggestions before use.</p>'+btn('Suggest next action','salesSuggest','link')+'<div class="advice"></div></div>':'')+
    submit('Save job')+(events?'<details><summary>Previous versions · '+j.history.length+'</summary>'+events+'</details>':''),j?.id));
  const f=dlg.querySelector('form'), fields=f.elements;
  if(j?.order) fields.amount.readOnly=true;
  f.dataset.revision=s.rev;
  const update=()=>{
    const closed=jobClosed({stage:fields.stage.value});
    f.querySelector('.jobNext').hidden=closed;
    f.querySelector('.jobReorder').hidden=fields.stage.value!=='Won'||!!by[j?.pid]?.blocked;
    if(f.querySelector('.jobAdvice'))f.querySelector('.jobAdvice').hidden=closed;
    fields.next.required=fields.due.required=!closed;
    fields.ref.required=fields.stage.value==='Quote sent';
    fields.amount.required=fields.ref.required||fields.stage.value==='Won';
    fields.note.required=fields.stage.value==='Lost';
  };
  fields.stage.onchange=update;
  if(fields.completed)fields.completed.onchange=()=>{
    fields.next.value=fields.completed.checked?'':j.next;
    fields.due.value=fields.completed.checked?jobDay():j.due;
  };
  update();
}

function jobWeek(jobs){
  const since=Date.now()-7*86400000;
  const events=jobs.flatMap(j=>j.history.filter(v=>v.completedAt>=since));
  const touched=stage=>jobs.filter(j=>[j,...j.history].some(v=>v.at>=since && v.stage===stage)).length;
  return '<details><summary>Last 7 days · '+events.length+' completed actions</summary>'+
    '<p>Jobs recorded at each stage, counted once per stage · Trials passed '+touched('Trial passed')+
    ' · Quotes sent '+touched('Quote sent')+' · Won '+touched('Won')+' · Lost '+touched('Lost')+'</p>'+
    (events.length?table(['Job','Action','Due','Completed'],events.sort((a,b)=>b.completedAt-a.completedAt).map(v=>
      '<tr><td>'+esc(v.title)+'</td><td>'+esc(v.next)+'</td><td>'+jobDate(v.due)+'</td><td>'+date(v.completedAt)+'</td></tr>')):'')+'</details>';
}
async function previewContacts(csv){
  const rev=s.rev, workspace=s.id;
  const response=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({action:'previewContacts',rev,csv,context:s.context})});
  const data=await response.json();
  if(data.error)throw Error(data.error);
  if(!dlg.open || s.id!==workspace || !dlg.querySelector('[data-form=csv]'))return;
  modal('Review import','<p>'+data.count+' new contacts · '+data.duplicates+' duplicates skipped. Showing up to ten new contacts.</p>'+
    table(['Name','Company','Email','Phone'],data.rows.map(p=>'<tr>'+[p.name,p.company,p.email,p.phone].map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>'))+
    btn('Change file','csv')+(data.count?'<button class="primary" id="saveImport">Import '+data.count+' contacts</button>':''));
  const button=dlg.querySelector('#saveImport');
  if(button)button.onclick=async()=>{
    button.disabled=true;
    try{await api('import',{csv,rev});}catch(err){fail(err);}finally{button.disabled=false;}
  };
}

let orderFilter='All',orderSpace;
const orderBalance=j=>Math.round(Number(j.amount)*100)-j.order.received;
const orderDue=j=>[j.order?.deliveryDue,j.order?.paymentDue].filter(Boolean).sort()[0];
function orderGroups(){
  const all=(s.jobs||[]).filter(j=>j.stage==='Won').sort((a,b)=>(orderDue(a)||'z').localeCompare(orderDue(b)||'z'));
  const today=jobDay();
  return {All:all,Due:all.filter(j=>orderDue(j)<=today),Untracked:all.filter(j=>!j.order),
    Delivery:all.filter(j=>j.order?.deliveryDue),Unpaid:all.filter(j=>j.order?.paymentDue),
    Complete:all.filter(j=>j.order&&!orderDue(j))};
}
function orderReminder(){
  const count=orderGroups().Due.length;
  return count?'<section class="market"><div class="row"><b>Delivery or payment due on '+count+' order'+(count===1?'':'s')+'</b>'+btn('Review orders','orderFilter','primary','','Due')+'</div></section>':'';
}
function ordersView(){
  if(orderSpace!==s.id){orderSpace=s.id;orderFilter='All';}
  const groups=orderGroups(),today=jobDay();
  const balance=groups.Unpaid.reduce((n,j)=>n+orderBalance(j),0);
  const deadline=d=>d?'<small class="'+(d<today?'late':'')+'">'+(d<today?'Overdue':d===today?'Due today':'Due')+' · '+jobDate(d)+'</small>':'';
  return head('Orders','Delivery and payment for won jobs · '+jobDate(today),btn('Sales jobs','Today')+
    (groups[orderFilter].length?btn('Export '+orderFilter.toLowerCase()+' orders','jobOrderExport'):'') )+
    '<section class="jobs"><div class="jobStats">'+
    [['Due now',groups.Due.length],['Awaiting delivery',groups.Delivery.length],['Balance due',jobMoney(balance/100)],['Complete',groups.Complete.length]]
    .map(([k,v])=>'<div><small>'+k+'</small><strong>'+v+'</strong></div>').join('')+
    '</div><p>Totals exclude untracked orders. Add their delivery and payment details to include them.</p><div class="actions">'+
    Object.entries(groups).map(([k,v])=>btn(k+' · '+v.length,'orderFilter',orderFilter===k?'primary':'','',k)).join('')+'</div>'+
    (groups[orderFilter].map(j=>{
      const o=j.order,p=by[j.pid];
      return '<div class="jobRow"><div><b>'+esc(p.company||p.name)+'</b><small>'+esc(j.title)+'</small></div><div>'+jobMoney(j.amount)+'<small>'+esc(j.ref)+' · '+esc(j.assignee)+'</small></div><div>'+
        (o?esc(o.delivery)+deadline(o.deliveryDue):'Untracked')+'</div><div>'+
        (o?(orderBalance(j)?jobMoney(orderBalance(j)/100)+' left':'Paid in full')+deadline(o.paymentDue):'')+'</div><div class="actions">'+
        btn(o?'Update':'Start tracking','orderEdit','','',j.id)+btn('Job','jobEdit','link','',j.id)+'</div></div>';
    }).join('')||'<div class="empty">'+(groups.All.length?'No orders match this filter.':'Mark a sales job Won in Today to see it here.')+'</div>')+'</section>';
}
function orderEdit(id){
  const j=s.jobs.find(x=>x.id===id),o=j.order;
  const history=[o,...(j.orderHistory||[])].filter(Boolean).map(h=>'<p>'+date(h.at)+' · '+esc(h.actor)+'<br>'+esc(h.delivery)+' '+esc(h.deliveryDue)+' · Received '+jobMoney(h.received/100)+(h.paymentDue?' · Balance due '+esc(h.paymentDue):'')+'<br>'+esc(h.memo)+'</p>').join('');
  modal('Order details',form('updateOrder','<h3>'+esc(j.title)+' · '+jobMoney(j.amount)+'</h3><p>'+esc(by[j.pid].company||by[j.pid].name)+'</p>'+
    select('Delivery','delivery',['Pending','Dispatched','Delivered'].map(x=>[x,x]),o?.delivery)+
    '<div class="deliveryDate">'+field('Delivery due','deliveryDue',o?.deliveryDue,'date','')+'</div>'+
    field('Total received to date (INR)','received',o?(o.received/100).toFixed(2):'','number','required min="0" step="0.01" max="'+esc(j.amount)+'"')+
    '<p class="remaining"></p><div class="paymentDate">'+field('Balance due','paymentDue',o?.paymentDue,'date','')+'</div>'+
    field('Reference or reason for correction','memo','','text','maxlength="250"')+
    '<p>Tracking locks the won stage and order value. Payments are recorded manually.</p>'+submit('Save order')+
    (history?'<details><summary>Order history</summary>'+history+'</details>':''),id));
  const f=dlg.querySelector('form'),e=f.elements;
  f.dataset.revision=s.rev;
  function sync(){
    const left=Math.round(j.amount*100)-Math.round(e.received.value*100);
    f.querySelector('.remaining').textContent=left<0?'Received exceeds order value':'Remaining · '+jobMoney(left/100);
    f.querySelector('.deliveryDate').hidden=e.delivery.value==='Delivered';
    f.querySelector('.paymentDate').hidden=left===0;
    e.deliveryDue.required=e.delivery.value!=='Delivered';
    e.paymentDue.required=left>0;
    e.memo.required=!!o&&Math.round(e.received.value*100)<o.received;
  }
  f.oninput=sync;sync();
}
