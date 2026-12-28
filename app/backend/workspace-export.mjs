// A versioned business-record export, deliberately excluding access grants,
// credentials, provider settings, sessions, invitations and account secrets.
export function businessExport(s){
  const messages=(s.mail||[]).map(m=>{
    const row={};
    for(const k of ['id','pid','cid','step','body','subject','status','at','due','intent',
      'parentId','jobId','handled','real','waitDays','external','providerId','reference'])
      if(m[k]!==undefined)row[k]=m[k];
    return row;
  });
  return {
    format:'relaydesk-business-records',version:1,exported:new Date().toISOString(),
    workspace:{name:s.name,offer:s.offer,address:s.address},
    currency:{salesJobs:'INR',contactPipeline:s.pipelineCurrency || 'USD'},
    contacts:s.people||[],jobs:s.jobs||[],quotes:s.quotes||[],campaigns:s.campaigns||[],
    messages,whatsappMessages:s.waMessages||[],enquiries:s.enquiries||[],
    finder:s.finder||null,finds:s.emailFinds||[],verifications:s.verifications||[],
    buyerProfile:s.buyerProfile||null,activity:s.history||[]
  };
}
