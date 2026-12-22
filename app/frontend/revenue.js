function enquirySettings(){
  if(!s.owner||s.demo)return '';
  const url=s.enquiryUrl;
  return '<section class="jobs"><h2>Website enquiries</h2><p>Link your website’s “Request a quote” button to a form for this workspace. Review submissions in Today before creating a job.</p>'+
    (url?'<label>Public form URL<input readonly value="'+esc(url)+'"></label>'+
      (url.startsWith('https://')?'':'<p>Local testing only. Configure a public HTTPS address before sharing.</p>')+
      '<div class="actions"><a target="_blank" rel="noopener" href="'+esc(url)+'">Preview form</a>'+btn('Disable link','salesDisable')+'</div>':
      btn('Enable enquiry form','salesEnable','primary'))+'</section>';
}
let salesGroup='Source';
function salesOutcomes(){
  const rows=s.revenueRows||[], today=jobDay(), month=today.slice(0,7);
  const day=new Intl.DateTimeFormat('sv-SE');
  const groups=new Map(),wins=new Map(),attention=[];
  let collected=0,outstanding=0,overdue=0,untracked=0;
  for(const r of rows){
    const [id,name]={
      Source:[r.source,r.source],Buyer:[r.pid,r.buyer],Salesperson:[r.assignee,r.assignee||'Unassigned'],
      Campaign:[JSON.stringify([r.cid,r.simulated]),r.campaign+(r.simulated?' · simulated':'')]
    }[salesGroup];
    const g=groups.get(id)||{name,buyers:new Set(),meetings:new Set(),jobs:0,quotes:0,wins:0,lost:0,booked:0,received:0,balance:0,missing:0};
    groups.set(id,g);
    g.buyers.add(r.pid);
    if(r.meeting)g.meetings.add(r.pid);
    g.jobs++;
    if(r.quoted)g.quotes++;
    if(r.stage==='Lost')g.lost++;
    if(r.stage!=='Won')continue;
    wins.set(r.pid,(wins.get(r.pid)||0)+1);
    g.wins++;
    g.booked+=r.booked;
    if(r.received===null){
      g.missing++;untracked++;attention.push(r);continue;
    }
    g.received+=r.received;
    outstanding+=r.balance;
    g.balance+=r.balance;
    if(r.balance>0&&r.due&&r.due<today){
      overdue+=r.balance;attention.push(r);
    }
    for(const event of r.receipts)if(day.format(event.at).startsWith(month))collected+=event.delta;
  }
  const columns=[salesGroup,'Jobs','Quoted','Won','Lost','Win rate','Booked','Collected','Balance','Untracked','Meetings / buyers','Quote rate'];
  const data=[...groups.values()].sort((a,b)=>b.booked-a.booked||b.jobs-a.jobs).map(g=>[
    g.name,g.jobs,g.quotes,g.wins,g.lost,g.wins+g.lost?Math.round(100*g.wins/(g.wins+g.lost))+'%':'—',
    ...[g.booked,g.received,g.balance].map(v=>(v/100).toFixed(2)),g.missing,g.meetings.size+' / '+g.buyers.size,Math.round(100*g.quotes/g.jobs)+'%']);
  attention.sort((a,b)=>(a.due||'z').localeCompare(b.due||'z'));
  return {columns,data,attention,collected,outstanding,overdue,untracked,repeat:[...wins.values()].filter(n=>n>1).length};
}
function revenueInsights(){
  const {columns,data,attention,collected,outstanding,overdue,untracked,repeat}=salesOutcomes();
  const money=n=>jobMoney(n/100);
  const stats=[['Net collected this month',money(collected)],['Tracked balance',money(outstanding)],['Overdue',money(overdue)],['Repeat buyers',repeat]];
  return '<section class="jobs"><div class="head"><h2>Sales outcomes</h2>'+
    (data.length?btn('Export INR CSV','salesExport'):'')+'</div>'+
    '<div class="jobStats">'+stats.map(([k,v])=>'<div><small>'+k+'</small><strong>'+v+'</strong></div>').join('')+'</div>'+
    '<p>Monthly collections include corrections and payments on older orders. Repeat buyers have at least two won jobs.</p>'+
    (attention.length?'<details><summary>Review '+(attention.length-untracked)+' overdue and '+untracked+' untracked orders</summary>'+
      table(['Buyer','Order','Due','Balance',''],attention.map(r=>'<tr><td>'+esc(r.buyer)+'</td><td>'+esc(r.title)+'</td><td>'+
        (r.due?jobDate(r.due):'Untracked')+'</td><td>'+(r.balance===null?'—':money(r.balance))+'</td><td>'+btn('Order','orderEdit','','',r.id)+'</td></tr>'))+'</details>':'')+
    '<div class="actions">'+['Source','Campaign','Salesperson','Buyer'].map(k=>btn(k,'salesGroup',k===salesGroup?'primary':'','',k)).join('')+'</div>'+
    '<p>All time · Win rate = won ÷ closed jobs. Each buyer with a meeting counts once per group. Quote rate uses all jobs, counting revisions once. Collections and balances exclude untracked orders. '+
    ({Campaign:'Estimated from the originating or first linked reply and a preceding campaign send.',Salesperson:'Grouped by current assignee.',Buyer:'Each contact counts separately.',Source:'Job source takes precedence over the buyer’s source.'})[salesGroup]+'</p>'+
    (data.length?table(columns,data.map(row=>'<tr>'+row.map((v,i)=>'<td>'+(i>=6&&i<=8?jobMoney(v):esc(String(v)))+'</td>').join('')+'</tr>')):
      '<p>Create your first job in Today to start tracking conversions.</p>')+'</section>';
}
function exportOutcomes(){
  const {columns,data}=salesOutcomes();
  const cell=v=>'"'+String(v).replace(/^(\s*[=+@-])/,"'$1").replaceAll('"','""')+'"';
  const csv=[columns,...data].map(row=>row.map(cell).join(',')).join('\r\n');
  const a=document.createElement('a');
  a.download='relaydesk-'+salesGroup+'-'+jobDay()+'-INR.csv';
  a.href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}));
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
