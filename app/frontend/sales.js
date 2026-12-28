let revenueScope='all';
function revenueView(){
  const jobs=s.jobs||[], period=jobDay().slice(0,7);
  const month=t=>new Intl.DateTimeFormat('sv-SE').format(new Date(t)).slice(0,7);
  const wins=jobs.filter(j=>j.stage==='Won' && (revenueScope==='all'||month(j.wonAt||j.at)===period));
  const groups=new Map();
  let paise=0;
  for(const j of wins){
    const source=j.source||by[j.pid]?.source||'Unspecified';
    const g=groups.get(source)||{count:0,value:0};
    const value=Math.round(Number(j.amount)*100);
    paise+=value; g.value+=value; g.count++; groups.set(source,g);
  }
  return '<section class="jobs"><div class="head"><div><h2>Booked orders</h2><p>Won jobs in INR · excludes quotes and the separate deal pipeline</p></div><div class="actions">'+
    ['all','month'].map(k=>btn(k==='all'?'All time':'This month','salesPeriod',k===revenueScope?'primary':'','',k)).join('')+'</div></div>'+
    '<div class="jobStats">'+[['Order value',jobMoney(paise/100)],['Orders',wins.length],['Average order',wins.length?jobMoney(paise/100/wins.length):'—'],['Buyers',new Set(wins.map(j=>j.pid)).size]]
    .map(([k,v])=>'<div><small>'+k+'</small><strong>'+v+'</strong></div>').join('')+'</div>'+
    (wins.length?table(['Source','Orders','Value','Share'],[...groups].sort((a,b)=>b[1].value-a[1].value).map(([k,g])=>
      '<tr><td>'+esc(k)+'</td><td>'+g.count+'</td><td>'+jobMoney(g.value/100)+'</td><td>'+(paise?Math.round(g.value*100/paise)+'%':'—')+'</td></tr>')):'<p>Mark a job Won in Today to see order totals here.</p>')+'</section>';
}
function marketPanel(){
  if(!s.owner||s.demo)return '';
  const list=s.enquiries||[];
  return '<section class="market"><div class="row"><h2 class="push">Enquiries · '+list.length+' pending</h2>'+
    (s.indiaReady?btn('Pull IndiaMART','salesPull'):btn('Set up IndiaMART','salesSetup'))+'</div>'+
    '<p>IndiaMART · Last seven calendar days in India · '+(s.lastIndiaPull?'Last pull '+date(s.lastIndiaPull):'Review each buyer before adding a job')+'</p>'+
    list.map(e=>'<details><summary>'+esc((e.source||'IndiaMART')+' · '+e.title+' · '+e.company)+'</summary><p>'+esc([e.name,e.phone,e.email,e.time].filter(Boolean).join(' · '))+'</p><p>'+esc(e.note)+'</p><div class="actions">'+
      btn('Create job','salesAccept','primary','',e.query)+btn('Dismiss','salesDismiss','','',e.query)+'</div></details>').join('')+'</section>';
}
function reorderList(jobs,today){
  const list=jobs.filter(j=>j.stage==='Won'&&j.reorder&&!by[j.pid]?.blocked).sort((a,b)=>a.reorder.localeCompare(b.reorder));
  if(!list.length)return '';
  return '<section class="market"><h2>Repeat orders · '+list.filter(j=>j.reorder<=today).length+' due</h2>'+
    list.map(j=>'<div class="jobRow"><b class="'+(j.reorder<=today?'late':'')+'">'+jobDate(j.reorder)+'</b><span>'+esc(by[j.pid].company)+'</span><span>'+esc(j.title)+'</span>'+
      btn('Edit reminder','jobEdit','link','',j.id)+btn('Start repeat job','salesRepeat','','',j.id)+'</div>').join('')+'</section>';
}
function waTools(p){
  if(!s.whatsappEnabled||s.demo||!p.phone||p.blocked)return '';
  return '<div class="actions">'+(p.waConsent?
    btn('WhatsApp draft','salesCompose','','',p.id)+(s.owner?btn('Remove WhatsApp permission','salesRevoke','link','',p.id):''):
    s.owner?btn('Record WhatsApp opt-in','salesConsent','link','',p.id):'')+'</div>';
}
async function salesRequest(action,fields){
  const r=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,rev:s.rev,...fields,context:s.context})});
  const result=await r.json();
  if(result.error)throw Error(result.error);
  return result;
}
async function salesActionUI(action,id){
  const p=by[id];
  if(action==='salesEnable')return api('formEnable');
  if(action==='salesDisable'&&confirm('Disable this link? Re-enabling creates a different address.'))return api('formDisable');
  if(action==='salesGroup'){salesGroup=id;render();return;}
  if(action==='salesExport')return exportOutcomes();
  if(action==='salesPeriod'){revenueScope=id;render();return;}
  if(action==='salesSetup')return s.localKeySetup?openProviderDialog('indiamart',false):modal('IndiaMART setup','<p>Ask the server owner to configure indiaKey in this workspace’s managed connections file.</p>');
  if(action==='salesPull')return api('pullIndiaMart');
  if(action==='salesAccept'){jobFilter='Open';return api('acceptQuery',{query:id});}
  if(action==='salesDismiss' && confirm('Permanently dismiss this enquiry?'))return api('dismissQuery',{query:id});
  if(action==='salesRepeat'){
    if(confirm('Open a new enquiry for this buyer and clear the reminder?')){
      jobFilter='Open';return api('repeatJob',{id,due:jobDay()});
    }
    return;
  }
  if(action==='salesConsent')return modal('WhatsApp permission',form('waPermission',
    '<p>'+esc(p.name+' · '+p.phone)+'</p><p>Check the international number. Ten-digit Indian mobile numbers use +91. An enquiry alone does not grant permission.</p>'+
    field('How and when the buyer opted in','source','','text','required maxlength="160"')+
    '<label class="jobCheck"><input type="checkbox" required name="confirm" value="yes"> They agreed to receive our sales follow-ups on WhatsApp.</label>'+submit('Record permission'),p.id));
  if(action==='salesRevoke' && confirm('Remove WhatsApp permission?'))return api('waPermission',{id,remove:'yes'});
  if(action==='salesCompose'){
    modal('WhatsApp draft',form('waCompose','<p>'+esc(p.name+' · +'+p.waConsent.number)+'</p>'+
      area('Message','body','','required rows="5" maxlength="700"')+
      '<p>Review the text and number. WhatsApp receives both when you open the link, even during email simulation. Send manually from your business account.</p>'+submit('Check permission'),id));
    const f=dlg.querySelector('form');
    f.onsubmit=async e=>{
      e.preventDefault();e.stopPropagation();
      const body=f.elements.body.value;
      try{
        const data=await salesRequest('waDraft',{id,body});
        if(!f.isConnected||body!==f.elements.body.value)return;
        const a=document.createElement('a');
        a.href='https://wa.me/'+data.number+'?text='+encodeURIComponent(body);
        a.target='_blank';a.rel='noopener noreferrer';a.textContent='Open WhatsApp for +'+data.number;
        f.querySelector('.err').replaceChildren(a);
        f.elements.body.oninput=()=>a.remove();
        a.onclick=()=>dlg.close();
      }catch(err){fail(err);}
    };
  }
  if(action==='salesSuggest'){
    const f=dlg.querySelector('form'), note=f.elements.note.value;
    const output=f.querySelector('.advice');
    output.textContent='Preparing suggestion…';
    try{
      const data=await salesRequest('jobAdvice',{note});
      if(!f.isConnected||note!==f.elements.note.value){output.textContent='Note changed. Try again.';return;}
      output.innerHTML='<p><b>Suggested action</b><br>'+esc(data.next)+'</p><p><b>Draft for review</b><br>'+esc(data.draft)+'</p><button type="button">Use suggested action</button>';
      output.querySelector('button').onclick=()=>{f.elements.next.value=data.next;f.elements.next.focus();};
      f.elements.note.oninput=()=>output.replaceChildren();
    }catch(err){output.textContent=err.message;}
  }
}

function whatsAppInbox(){
  if(!s.whatsappEnabled || (!s.waConnected && !s.waMessages?.length))return '';
  return '<section class="market"><h2>WhatsApp replies</h2><p>Known buyers · Incoming text only. Replies open separately in WhatsApp.</p>'+
    ((s.waMessages||[]).map(m=>{
      const p=by[m.pid];
      if(!p)return '';
      return '<details><summary>'+esc(p.name+' · '+p.company)+' · '+date(m.at)+(m.stop?' · Opted out':'')+'</summary><p>'+esc(m.body)+'</p>'+
        btn('View contact','person','link','',m.pid)+waTools(p)+'</details>';
    }).join('')||'<p>No WhatsApp replies yet.</p>')+'</section>';
}
