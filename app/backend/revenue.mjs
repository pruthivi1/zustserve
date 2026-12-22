// One row per sales job. Money is in paise, receipt events are changes to cumulative balances.
export function revenue(s){
  const contacts=new Map(s.people.map(p=>[p.id,p]));
  const replies=new Map(s.mail.filter(m=>m.status==='Received').map(m=>[m.id,m]));
  const campaigns=new Map(s.campaigns.map(c=>[c.id,c]));
  const sent=new Map();
  for(const m of s.mail){
    if(m.status!=='Sent'||!m.cid)continue;
    const key=m.cid+'|'+m.pid;
    if(!sent.has(key))sent.set(key,[]);
    sent.get(key).push(m);
  }
  const quotes=new Set((s.quotes||[]).filter(q=>q.sentAt).map(q=>q.job));
  return (s.jobs||[]).map(j=>{
    const p=contacts.get(j.pid),reply=replies.get(j.replyId||j.replyLinks?.[0]?.id);
    const campaign=reply?.pid===j.pid&&campaigns.get(reply.cid);
    const origin=campaign&&(sent.get(campaign.id+'|'+j.pid)||[]).filter(m=>m.at<=reply.at).sort((a,b)=>b.at-a.at)[0];
    const won=j.stage==='Won',order=won?j.order:null;
    const booked=won?Math.round(Number(j.amount)*100):0;
    let previous=0;
    const receipts=[];
    if(order)for(const record of [...(j.orderHistory||[])].reverse().concat(order)){
      const delta=record.received-previous;
      if(delta)receipts.push({at:record.at,delta});
      previous=record.received;
    }
    const history=j.history||[];
    return {id:j.id,pid:j.pid,title:j.title,stage:j.stage,assignee:j.assignee,
      source:j.source||p?.source||'Unattributed',created:history.at(-1)?.at||j.at,
      buyer:p?.company||p?.name||'Unknown buyer',meeting:!!p?.meeting,
      campaign:origin?campaign.name:'Unattributed',cid:origin?campaign.id:null,
      simulated:origin?!origin.real:false,
      quoted:quotes.has(j.id)||[j,...history].some(v=>v.stage==='Quote sent'),
      wonAt:won?(j.wonAt||j.at):null,booked,received:order?.received??null,
      balance:order?booked-order.received:null,due:order?.paymentDue||'',receipts,
      repeat:!!j.repeatOf||j.source==='Repeat order'};
  });
}
