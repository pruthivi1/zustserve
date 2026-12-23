function autoSources(){
  return [['list','Current Lead Finder list'],...(s.demo?[]:(s.finderSearches||[]).map(x=>{
    const v=x.params;
    return [x.id,[v.tag||v.category,v.city,v.radius+' km',v.count+' results'].join(' · ')];
  }))];
}
function autoOverview(){
  const a=s.automation;
  if(!a?.config)return '';
  return '<section class="clientGuide"><div class="row"><b class="push">Automation · '+esc(a.status)+'</b>'+
    btn(a.queue.length+' pending · Open automation','Automation','link')+'</div></section>';
}
function automationView(){
  const a=s.automation,c=a?.config;
  const header=head('Automation','Daily prospect research and draft preparation · India time',
    btn('Lead Finder','LeadFinder')+(s.owner&&!a?.work?btn(c?'Edit schedule':'Create schedule','autoEdit','primary'):''));
  if(!c)return header+'<section class="clientGuide"><h2>Start the day with prospects to review</h2><p>Choose a list or saved area search, set a minimum buyer fit and describe your offer. Zustserve checks for duplicates and prepares introductions. You choose what moves to Outbox.</p>'+
    (s.demo?'<p>Try a sample list in Lead Finder first. The demo uses only local data.</p>':'')+
    (!s.owner?'<p>The workspace owner manages schedules.</p>':'')+'</section>';
  const source=autoSources().find(x=>x[0]===c.source)?.[1]||'Saved search removed';
  const latest=a.history[0],day=new Date(Date.now()+19800000).toISOString().slice(0,10);
  let controls=btn('Refresh','autoRefresh','link');
  if(s.owner){
    controls+=a.enabled?btn('Pause','autoPause'):btn(a.work?'Resume run':'Enable daily','autoEnable','primary');
    if(!a.work&&a.done!==day)controls+=btn('Run now & enable daily','autoRun');
    if(a.work)controls+=btn('Cancel run','autoCancel','link');
  }
  const report=r=>'<div class="briefItem"><div><b>'+esc(r.day)+' · '+r.results+' added to review</b><small>'+
    r.index+' of '+r.found+' scanned · '+r.duplicates+' skipped · '+r.sites+' website checks · '+r.ai+' AI requests · '+r.drafts+' AI replies · '+r.flags+' flagged · '+r.failed+' checks incomplete</small></div></div>';
  return header+'<section class="clientGuide"><div class="row"><h2 class="push">'+esc(a.status)+'</h2>'+pill(a.enabled?'Active':'Paused')+'</div>'+
    '<p>'+esc(source)+' · Daily at '+esc(c.time)+' IST · Fit ≥ '+c.minimum+'</p>'+
    '<p>Daily limits · '+c.limit+' new reviews · '+c.sites+' websites · '+c.ai+' AI requests</p>'+
    (a.work?'<p>Current run · '+a.work.index+' scanned · '+a.work.results+' prepared · '+a.work.attempts+' of 3 search attempts used</p>':'')+
    '<div class="actions">'+controls+'</div><p>Runs while the server is on. Automation never sends email. Outbox sending has its own pause control.</p></section>'+
    '<section class="clientGuide"><div class="row"><h2 class="push">Review queue · '+a.queue.length+'/50</h2>'+btn('Open Outbox','Outbox','link')+'</div>'+
    (a.queue.map(r=>'<div class="briefItem"><div><b>'+esc(r.company)+'</b><small>'+esc(r.email||r.phone)+' · '+esc(r.day)+'</small><small>Fit '+r.insight.score+'/100 · '+esc(r.insight.reasons.map(x=>x.label).join(', ')||'Check company details')+'</small></div>'+
      btn(r.email?'Review draft':'Review contact','autoOpen','','',r.id)+'</div>').join('')||'<p>No pending prospects. Each business needs a phone or email and must meet the fit threshold.</p>')+'</section>'+
    '<section class="clientGuide"><div class="row"><h2 class="push">Daily activity</h2>'+btn('Review AI replies','Inbox','link')+'</div>'+
    (latest?report(latest)+(a.history.length>1?'<details><summary>Previous runs</summary>'+a.history.slice(1).map(report).join('')+'</details>':''):'<p>Your first completed run will appear here.</p>')+'</section>';
}
function automationAction(a,id){
  if(a==='autoRefresh')return api('state');
  if(a==='autoEdit'){
    const c=s.automation?.config||{};
    modal('Daily schedule',form('autoSave',
      select('Source', 'source',autoSources(),c.source)+
      field('Daily time in India','time',c.time||'09:00','time')+
      field('New prospects per day (1–10)','limit',c.limit??5,'number','required min="1" max="10"')+
      field('Minimum buyer fit (0–100)','minimum',c.minimum??0,'number','required min="0" max="100"')+
      field('Website checks per day (0–6)','sites',s.leadResearchEnabled?c.sites||0:0,'number','required min="0" max="'+(s.leadResearchEnabled?6:0)+'"')+
      '<small>'+(s.leadResearchEnabled?'Checks public business pages from the server.':'Website access is disabled. Leave at zero.')+'</small>'+
      field('AI reply requests per day (0–5)','ai',s.ai?c.ai||0:0,'number','required min="0" max="'+(s.ai?5:0)+'"')+
      '<small>'+(s.ai?'Above zero, each request shares one buyer’s recent conversation, related product names and workspace offer with your AI provider. Charges vary.':'AI unavailable. Local introductions still work.')+'</small>'+
      area('Offer for introduction drafts','offer',c.offer||s.offer,'required maxlength="800" rows="3"')+
      '<p>Saving pauses the schedule. Enable it separately. One completed run per India calendar day.</p>'+submit('Save schedule')));
  }else if(a==='autoOpen'){
    const r=s.automation.queue.find(x=>x.id===id);
    const details='<p>'+esc(r.email||r.phone)+' · '+esc(r.industry)+'</p>'+siteLink(r)+buyerEvidence(r.insight);
    modal(r.company,!s.owner?details+'<p>'+esc(r.body)+'</p>':form('autoAccept',details+
      (r.email?'<b>'+esc(r.subject)+'</b>'+area('Introduction','body',r.body,'required maxlength="3000" rows="6"')+'<p>Adds one draft to Outbox. Verify the address and permission separately.</p>':'<p>Phone only. No email draft will be created.</p>')+
      submit(r.email?'Add prospect and queue for review':'Add prospect')+btn('Discard','autoDiscard','link','',id),id));
  }else{
    if(a==='autoDiscard'&&!confirm('Discard this business and skip it on future runs?'))return;
    if(a==='autoCancel'&&!confirm('Stop this run and pause the schedule? Prepared items stay available. The next run can start tomorrow.'))return;
    if(['autoEnable','autoRun'].includes(a)&&!confirm('Enable daily automation? If the scheduled time has passed, work can begin immediately. Configured AI usage may incur charges.'))return;
    return api(a,{id,workspace:s.id});
  }
}
