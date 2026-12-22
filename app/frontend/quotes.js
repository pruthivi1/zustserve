const qMoney=paise=>jobMoney(paise/100);
const qToday=()=>new Date(Date.now()+19800000).toISOString().slice(0,10);
const qJob=id=>(s.jobs||[]).find(j=>j.id===id);
const qList=()=>s.quotes||[];
let qFilter='All';
function quoteReview(){
  const latest=new Map(),sent=new Set(),missing=[],due=[];
  for(const q of qList()){
    if(!latest.has(q.job))latest.set(q.job,q);
    if(q.sentAt)sent.add(q.job);
  }
  let won=0,lost=0;
  for(const j of s.jobs||[]){
    if(sent.has(j.id)){
      if(j.stage==='Won')won++;
      if(j.stage==='Lost')lost++;
    }
    if(jobClosed(j)||by[j.pid]?.blocked)continue;
    const q=latest.get(j.id);
    if(j.stage==='Trial passed'&&!sent.has(j.id))missing.push(j);
    else if(q&&(q.valid<qToday()||j.due<=jobDay()))due.push(j);
  }
  return {latest,sent,won,lost,missing,due};
}
function reviewCards(){
  const {latest,sent,won,lost,missing,due}=quoteReview();
  const queue=[...missing,...due].sort((a,b)=>a.due.localeCompare(b.due));
  return '<section class="jobs"><div class="jobStats">'+
    [['Passed trials awaiting a quote',missing.length],['Quotes to review',due.length],['Jobs with a quote sent',sent.size],
     ['Win rate · '+(won+lost)+' decided jobs',won+lost?Math.round(won*100/(won+lost))+'%':'—']]
    .map(([name,n])=>'<div><small>'+name+'</small><strong>'+n+'</strong></div>').join('')+
    '</div>'+(queue.length?'<details open><summary>Action list · '+queue.length+'</summary>'+
    queue.map(j=>{
      const q=latest.get(j.id);
      const reason=!q?'Trial passed':q.valid<qToday()?'Quote expired':!q.sentAt?'Draft pending':'Follow-up due';
      return '<div class="jobRow"><b>'+reason+'</b><span>'+esc(by[j.pid].company)+'<small>'+esc(j.title)+'</small></span><span>'+esc(j.next)+'<small>'+esc(j.assignee===s.email?'You':j.assignee)+'</small></span><span>'+jobDate(j.due)+'</span>'+
        (q?btn('Review','qtView','','',q.id):btn('Prepare quote','qtNew','','',j.id))+'</div>';
    }).join('')+'</details>':'<p>No overdue quote actions. Passed trials will appear here until you record a sent quote.</p>')+
    '<small>Win rate counts won jobs among won and lost jobs with a recorded sent quotation.</small></section>';
}
function quoteCount(){
  const {missing,due}=quoteReview();
  return missing.length+due.length;
}
function quoteJobButton(j,p){
  const q=qList().find(x=>x.job===j.id);
  return q?btn('Quote','qtView','','',q.id):jobClosed(j)||p.blocked?'':btn('Quote','qtNew','','',j.id);
}
function qStatus(q){
  const j=qJob(q.job);
  if(jobClosed(j))return j.stage;
  if(by[j.pid]?.blocked)return 'Suppressed';
  if(q.valid<qToday())return 'Expired';
  if(!q.sentAt)return 'Draft';
  if(j.due<=jobDay())return 'Due';
  return 'Sent';
}
function quotesView(){
  const latest=[...new Map([...qList()].reverse().map(q=>[q.job,q])).values()].sort((a,b)=>b.at-a.at);
  const tabs=['All','Draft','Sent','Due','Expired','Won','Lost'];
  const visible=latest.filter(q=>qFilter==='All'||qStatus(q)===qFilter);
  const active=(s.jobs||[]).filter(j=>!jobClosed(j)&&!by[j.pid]?.blocked);
  const start=active.length?btn('Create quote','qtNew','primary','plus'):btn('New job','jobNew','primary','plus');
  return head('Quotations','One current version per job · INR · Validity uses India time',start)+
    reviewCards()+'<section class="quoteHub"><div class="actions">'+tabs.map(k=>btn(k+' · '+latest.filter(q=>k==='All'||qStatus(q)===k).length,'qtTab',k===qFilter?'primary':'','',k)).join('')+'</div>'+
    (visible.length?'<input id="filter" class="filter" aria-label="Search quotes" placeholder="Search by buyer, job or reference">'+
    table(['Buyer / job','Latest quote','Amount','Status','Valid until','Next action',''],visible.map(q=>{
      const j=qJob(q.job);
      return '<tr><td><b>'+esc(q.company)+'</b><small>'+esc(q.title)+'</small></td><td>'+esc(q.ref)+'</td><td>'+qMoney(q.total)+'</td><td>'+pill(qStatus(q))+'</td><td>'+jobDate(q.valid)+'</td><td>'+esc(j.next||j.stage)+'<small>'+(j.due?jobDate(j.due):'')+'</small></td><td>'+btn('View','qtView','','',q.id)+'</td></tr>';
    })):'<div class="empty"><h3>'+(latest.length?'No matching quotes':'Prepare a price for a buyer')+'</h3><p>'+(latest.length?'Choose a different status.':active.length?'Select a job, add items and preview a printable quote.':'Add a prospect and an open job to get started.')+'</p></div>')+
    '<p>Draft revisions leave previously sent amounts and follow-ups on the job until you mark the revision sent. Externally created quotes remain in Today.</p></section>';
}
function qtLine(item={}){
  return '<div class="qtLine">'+field('Item','description',item.description,'text','required maxlength="140"')+
    field('Qty','qty',item.qty??1,'number','required min="1" max="999999"')+
    field('Unit price (₹)','price',item.price==null?'':(item.price/100).toFixed(2),'number','required min="0" step="0.01"')+
    '<b></b><button type="button" aria-label="Remove item" class="ghost qtDelete">×</button></div>';
}
function qtEditor(j){
  const prev=qList().find(q=>q.job===j.id);
  const valid=prev?.valid>=qToday()?prev.valid:new Date(Date.now()+14*86400000+19800000).toISOString().slice(0,10);
  modal(prev?'Revise '+prev.ref:'Create quotation',form('saveQuote',
    '<p>'+esc(by[j.pid].company)+' · '+esc(j.title)+'</p><div class="qtRows">'+
    (prev?.items||[{description:j.title}]).map(qtLine).join('')+'</div>'+
    '<button type="button" class="link qtAdd">+ Add item</button><div class="qtInputs">'+
    field('Discount (₹)','discount',(prev?.discount||0)/100,'number','required step="0.01" min="0"')+
    field('Tax (%)','rate',(prev?.rate||0)/100,'number','required step="0.01" min="0" max="100"')+
    field('Valid through','valid',valid,'date','required min="'+qToday()+'"')+'</div>'+
    area('Customer terms and delivery details','terms',prev?.terms||'','maxlength="1000" rows="3"')+
    '<div class="qtCalc"></div><p>Tax applies after the discount. Confirm pricing and tax before sharing. Saving does not send anything.</p>'+
    submit(prev?'Save new revision':'Save and preview')));
  dlg.classList.add('qtWide');
  const f=dlg.querySelector('form'),rows=f.querySelector('.qtRows');
  const rev=s.rev, context=s.context;
  const recalc=()=>{
    let subtotal=0;
    for(const row of rows.children){
      const price=Math.round(Number(row.querySelector('[name=price]').value)*100);
      const amount=Number(row.querySelector('[name=qty]').value)*price;
      row.querySelector('b').textContent=qMoney(amount);
      subtotal+=amount;
    }
    const net=subtotal-Math.round(f.elements.discount.value*100);
    const tax=Math.round(net*Math.round(f.elements.rate.value*100)/10000);
    f.querySelector('.qtCalc').textContent=net<0?'Discount exceeds subtotal':'Subtotal '+qMoney(subtotal)+' · Tax '+qMoney(tax)+' · Total '+qMoney(net+tax);
  };
  f.oninput=recalc;
  f.querySelector('.qtAdd').onclick=()=>{
    if(rows.children.length>=30)return toast('Maximum 30 items');
    rows.insertAdjacentHTML('beforeend',qtLine());rows.lastElementChild.querySelector('input').focus();recalc();
  };
  rows.onclick=e=>{
    if(e.target.matches('.qtDelete')&&rows.children.length>1){e.target.parentElement.remove();recalc();}
  };
  recalc();
  f.onsubmit=async e=>{
    e.stopPropagation();e.preventDefault();
    const items=[...rows.children].map(row=>Object.fromEntries([...row.querySelectorAll('input')].map(el=>[el.name,el.value])));
    const {discount,rate,valid,terms}=Object.fromEntries(new FormData(f));
    e.submitter.disabled=true;
    try{
      if(context!==s.context)throw Error('Session changed. Reload before continuing.');
      const r=await postData('saveQuote',{items,discount,rate,valid,terms,job:j.id,previous:prev?.id||'',rev});
      if(!r.savedQuote)throw Error('Sign in again.');
      s=r; qFilter='All';render();qtView(r.savedQuote);
    }catch(err){fail(err);}finally{e.submitter.disabled=false;}
  };
}
function qtPaper(q){
  const line=(key,v)=>'<div><span>'+key+'</span><b>'+qMoney(v)+'</b></div>';
  return '<div class="qtPaper"><div class="qtTop"><div><strong>'+esc(q.seller)+'</strong><p>'+esc(q.address)+'</p></div><div>QUOTATION<h2>'+esc(q.ref)+'</h2></div></div>'+
   '<div class="qtTop"><div>Prepared for<h3>'+esc(q.company)+'</h3>'+esc(q.buyer)+'</div><div>Issued '+jobDate(q.issued)+'<br>Valid through '+jobDate(q.valid)+'</div></div>'+
   '<h3>'+esc(q.title)+'</h3><table><thead><tr><th>Item</th><th>Qty</th><th>Unit price</th><th>Amount</th></tr></thead><tbody>'+
   q.items.map(i=>'<tr><td>'+esc(i.description)+'</td><td>'+i.qty+'</td><td>'+qMoney(i.price)+'</td><td>'+qMoney(i.price*i.qty)+'</td></tr>').join('')+
   '</tbody></table><div class="qtSum">'+line('Subtotal',q.subtotal)+(q.discount?line('Discount',-q.discount):'')+
   line('Tax ('+q.rate/100+'%)',q.tax)+line('Total INR',q.total)+'</div>'+
   (q.terms?'<h3>Terms</h3><p>'+esc(q.terms)+'</p>':'')+'<small>Quotation only · No payment requested by this document</small></div>';
}
function qtView(id){
  const q=qList().find(x=>x.id===id),j=qJob(q.job);
  const versions=qList().filter(v=>v.job===j.id);
  const current=versions[0].id===id,editable=current&&!jobClosed(j)&&!by[j.pid].blocked;
  modal(current?'Quote · '+qStatus(q):'Previous version',
    '<div class="actions">'+(current?btn('Print / Save PDF','qtPrint','','',id):'')+
    (editable?btn('Revise','qtNew','','',j.id):'')+
    (editable&&!q.sentAt&&q.valid>=qToday()?btn('Mark sent','qtSent','primary','',id):'')+
    btn('Update job','jobEdit','','',j.id)+'</div>'+
    '<div class="qtHistory">'+versions.map(v=>btn(esc(v.ref)+(v.sentAt?' · sent':''),'qtView',v===q?'':'link','',v.id)).join('')+'</div>'+
    (q.sentAt?'<p>Recorded sent · '+date(q.sentAt)+'</p>':'')+qtPaper(q));
  dlg.classList.add('qtWide');
}
function quoteAction(a,id){
  if(a==='qtTab'){qFilter=id;render();return;}
  if(a==='qtView')return qtView(id);
  if(a==='qtNew'&&id)return qtEditor(qJob(id));
  if(a==='qtNew'){
    const jobs=(s.jobs||[]).filter(j=>!jobClosed(j)&&!by[j.pid].blocked);
    return modal('Choose a job',filter+table(['Buyer','Job',''],jobs.map(j=>'<tr><td>'+esc(by[j.pid].company)+'</td><td>'+esc(j.title)+'</td><td>'+btn('Select','qtNew','','',j.id)+'</td></tr>')));
  }
  const q=qList().find(x=>x.id===id);
  if(a==='qtPrint'){
    const node=document.createElement('div');
    node.id='quotePrint';node.innerHTML=qtPaper(q);
    document.body.append(node);
    const title=document.title;
    try{document.title=q.ref;window.print();}finally{node.remove();document.title=title;}
    return;
  }
  if(a==='qtSent')return modal('Record sent quote',form('quoteSent',
    '<p>'+esc(q.company)+' · '+q.ref+' · '+qMoney(q.total)+'</p>'+
    '<label class="jobCheck"><input type="checkbox" name="confirm" value="yes" required>I already sent this version outside Relaydesk.</label>'+
    field('Follow up on','due',[q.valid,new Date(Date.now()+19800000+2*86400000).toISOString().slice(0,10)].sort()[0],'date','required min="'+qToday()+'"')+
    '<p>This replaces the next action and quote amount on the job. No message will be sent.</p>'+
    '<input type="hidden" name="job" value="'+q.job+'">'+submit('Schedule follow-up'),id));
}
