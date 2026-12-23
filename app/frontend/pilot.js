function clientGuide(){
  if(s.demo||s.guideHidden)return '';
  const jobs=s.jobs||[];
  const step=!people.length?0:!jobs.length?1:!jobs.some(j=>j.history.length || jobClosed(j))?2:3;
  if(step===3)return '';
  const tasks=[
    ['Add your first buyer','A name, company and phone or email are enough. Preview a CSV before importing a list.',btn('Add prospect','add','primary')+btn('Import CSV','csv')],
    ['Give your first enquiry a next step','Choose a buyer, name the job and set a responsible team member and due date.',btn('New job','jobNew','primary')],
    ['Review your first follow-up','In Today, open a job to record progress, set the next action or mark it Won or Lost.',btn('Review jobs','Today','primary')]
  ];
  const [title,text,buttons]=tasks[step];
  return '<section class="clientGuide"><div class="row"><b class="push">Workspace setup · Step '+(step+1)+' of 3</b>'+
    (s.owner?btn('Hide for team','pilotHide','link'):'')+'</div><progress max="3" value="'+step+'"></progress><h2>'+title+'</h2><p>'+text+'</p><div class="actions">'+buttons+'</div></section>';
}
function dailyReportPanel(){
  const delivery=s.reportDelivery;
  if(!delivery)return '';
  const last=delivery.last;
  const disabled=!delivery.available||s.deletionRequest;
  return '<section><h2>Daily sales report</h2><p>Send yesterday’s sales, collections and today’s follow-ups to '+esc(s.email)+'.</p>'+
    (last?'<p>Last attempt · '+esc(last.day)+' · '+esc(last.status)+'</p>':'')+
    (disabled?'<p>'+(s.deletionRequest?'Paused during deletion review.':'Configure account mail to enable delivery.')+'</p>':'')+
    (disabled&&!s.reportTime?'':form('dailyReport',
      '<label><input type="checkbox" name="enabled" '+(s.reportTime?'checked':'')+'> Email me every day</label>'+
      field('Delivery time (IST)','time',s.reportTime||'08:00','time','required')+
      '<p>If the selected time has passed, the first report goes out within a minute.</p>'+
      submit('Save daily report')) )+'</section>';
}
function pilotPanel(){
  if(s.demo)return '';
  const state=s.pilotStatus;
  const backup=state?.backup;
  const status=!backup?.enabled?'Off':backup.cleanupFailed?'Cleanup failed · contact operator':
    backup.busy||backup.storage==='checking'?'Checking…':backup.failed?'Check with operator':
    backup.last?((Date.now()-backup.last>26*3600000?'Overdue · ':'Restore tested · ')+new Date(backup.last).toLocaleString()):'Waiting';
  const checks=[['Access',state?.pilot?'Private pilot':'Standard'],['HTTPS origin',state?.secure?'Configured':'Local or HTTP'],
    ['New email verification',state?.verify?'Required':'Optional'],['Daily database backup',status]];
  if(backup?.enabled)checks.push(
    ['Separate backup copy',backup.copyRequired?(backup.last?'Checked':'Awaiting verification'):'Not configured'],
    ['Local snapshot cleanup',backup.retentionDays?'After '+backup.retentionDays+' days':'Off'],
    ['Free space check',({off:'Off',checking:'Checking…',low:'Low · contact operator',unknown:'Unavailable · contact operator',ok:'Passed'})[backup.storage]||'Off']);
  return dailyReportPanel()+'<section class="clientGuide"><div class="row"><h2 class="push">Account access</h2>'+
    btn('Sign out other sessions','pilotSignout')+'</div><p>'+s.sessionCount+' active sign-in(s) for your account, including this one.</p>'+
    (state?'<h3>Workspace checks</h3><p>These reflect server settings. Confirm provider access and recovery separately.</p>'+
    '<div class="pilotChecks">'+checks.map(([a,b])=>'<div><small>'+a+'</small><b>'+esc(b)+'</b></div>').join('')+'</div>'+
    '<div class="actions">'+btn('Refresh','pilotRefresh')+btn('Export sales records','pilotExport')+btn('Export business records','pilotBusinessExport')+(s.guideHidden?btn('Show setup guide','pilotShow','link'):'')+'</div>'+deletionPanel():'')+'</section>';
}
function deletionPanel(){
  const request=s.deletionRequest;
  if(!request)return '<hr>'+btn('Request workspace deletion','pilotDelete','link');
  const expired=Date.now()>=request.expires;
  return '<hr><h3>'+(expired?'Deletion request expired':'Workspace deletion requested')+'</h3>'+
    '<p>Delivery and automation are paused. The team still has access. New records will also be deleted.</p>'+
    (expired?'<p>Cancel this request before submitting another.</p>':
      '<p>Send these details privately to your operator. They can delete this workspace between '+
      esc(new Date(request.eligible).toLocaleString())+' and '+esc(new Date(request.expires).toLocaleString())+'.</p>'+
      '<p style="overflow-wrap:anywhere">Workspace ID <code>'+esc(s.id)+'</code><br>Request reference <code>'+esc(request.reference)+'</code></p>')+
    btn('Cancel deletion request','pilotCancelDeletion');
}
function teamInvite(){
  if(!s.owner||s.demo)return '';
  const pending=s.openInvite;
  return btn(pending?'Replace invite':'Invite teammate','pilotInvite','link')+
    (pending?'<p>Pending · '+esc(pending.recipient||'Unbound legacy code')+' · expires '+esc(new Date(pending.expires).toLocaleString())+'</p>'+btn('Revoke invitation','pilotRevoke','link'):'');
}
async function pilotAction(action){
  if(action==='pilotDelete')return modal('Request workspace deletion',form('requestDeletion',
    '<p>Deleting <b>'+esc(s.name)+'</b> removes all team accounts, conversations and sales records from the active database. Export your records first.</p>'+
    '<p>This request pauses email delivery and automation. It does not cancel billing or remove backups. Your operator must complete deletion after 24 hours and within seven days. You can cancel until then.</p>'+
    '<input type="hidden" name="workspace" value="'+esc(s.id)+'">'+
    field('Type DELETE to confirm','confirm')+field('Current password','current','','password','required autocomplete="current-password"')+
    submit('Pause and request deletion')));
  if(action==='pilotCancelDeletion' && s.deletionRequest && confirm('Cancel deletion? Delivery and automation will stay paused.'))
    return api('cancelDeletion',{workspace:s.id,reference:s.deletionRequest.reference});
  if(action==='pilotRefresh')return api('state');
  if(action==='pilotInvite')return modal('Invite a teammate',form('invite',
    '<p>Members share contacts, messages, jobs and deals. The code works only with the email entered here. Creating a new code replaces the previous one.</p>'+
    field('Teammate email','recipient','','email')+submit('Create one-use code')));
  if(action==='pilotSignout' && confirm('End every other session for your account?'))return api('endOtherSessions');
  if(action==='pilotRevoke' && confirm('Invalidate the current invitation?'))return api('cancelInvite');
  if(action==='pilotHide'||action==='pilotShow')return api('setupGuide',{hidden:action==='pilotHide'});
  if(action==='pilotBusinessExport' && confirm('Download business records including customer conversations and private notes? Store this file securely.')){
    const session=s.context,workspace=s.id;
    const response=await postData('businessExport',{rev:s.rev,context:session});
    if(response.format!=='relaydesk-business-records' || session!==s.context || workspace!==s.id){location.reload();return;}
    s.rev=Math.max(s.rev,response.rev);
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([JSON.stringify(response,null,2)],{type:'application/json'}));
    link.download='zustserve-business-records-'+jobDay()+'.json';
    link.click();setTimeout(()=>URL.revokeObjectURL(link.href),3000);
  }
  if(action==='pilotExport' && confirm('Download this workspace’s contact and job records, including private notes? Store the file securely.')){
    const session=s.context;
    const response=await postData('salesExport',{rev:s.rev});
    if(!response.contacts || session!==s.context){location.reload();return;}
    s.rev=Math.max(s.rev,response.rev);
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([JSON.stringify(response,null,2)],{type:'application/json'}));
    link.download='zustserve-sales-'+jobDay()+'.json';
    link.click();setTimeout(()=>URL.revokeObjectURL(link.href),3000);
  }
}
