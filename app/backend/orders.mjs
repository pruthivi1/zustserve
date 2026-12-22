export function updateOrder(s,b,actor,check){
  const job=s.jobs?.find(j=>j.id===b.id);
  check(job?.stage==='Won','Choose a won job');
  const amount=String(b.received??'');
  check(/^\d{1,10}(\.\d{1,2})?$/.test(amount),'Enter total received in INR');
  const received=Math.round(Number(amount)*100), total=Math.round(Number(job.amount)*100);
  check(received<=total,'Received exceeds order value');
  const status=b.delivery;
  check(['Pending','Dispatched','Delivered'].includes(status),'Choose delivery status');
  function due(day){
    check(typeof day==='string' && /^\d{4}-\d\d-\d\d$/.test(day) &&
      Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0,10)===day,'Set a valid date for each outstanding task');
    return day;
  }
  const deliveryDue=status==='Delivered'?'':due(b.deliveryDue);
  const paymentDue=received===total?'':due(b.paymentDue);
  const memo=b.memo??'';
  check(typeof memo==='string' && memo.length<=250,'Keep the reference under 251 characters');
  check(received>=(job.order?.received||0)||memo.trim(),'Explain the payment correction');
  const entry={delivery:status,deliveryDue,paymentDue,received,memo:memo.trim(),actor,at:Date.now()};
  if(job.order) (job.orderHistory??=[]).unshift(job.order);
  job.order=entry;
  return job.title+' · '+status;
}
