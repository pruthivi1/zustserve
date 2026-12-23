function connectorSettings(){
  if(!s.owner||s.demo)return '';
  const active=s.access?.expires>Date.now(), events=s.connectorActivity||[];
  return '<section class="jobs"><h2>Assistant access</h2><p>Connect an MCP client to see queue counts, request categories and anonymous references. Customer details, messages and team notes stay private. Suggestions do not send email. Queue a response in Outbox and have an owner approve live delivery.</p>'+
    (active?'<div class="row"><b class="push">'+(s.access.mode==='summary'?'Summary only':'Summary and draft suggestions')+' · expires '+esc(date(s.access.expires))+'</b>'+btn('Revoke access','bridgeRevoke')+'</div>':
      '<p>'+(s.access?'Key expired':'Disconnected')+' · Keys last 30 days.</p>'+btn('Connect assistant','bridgeIssue','primary'))+
    '<details><summary>Connector activity · '+events.length+'</summary>'+
    (events.length?table(['When','Action'],events.map(e=>'<tr><td>'+esc(date(e.at))+'</td><td>'+esc(e.event)+'</td></tr>')):'<p>No connector requests yet.</p>')+
    '<small>Last 50 authenticated requests. Refresh to update.</small></details></section>'+
    '<section class="jobs"><h2>Sales playbooks</h2><p>Set the next step shown to your team in Inbox. Changes apply to open requests and never change customer messages or review requirements.</p>'+
    Object.keys(s.playDefaults).map(label=>'<div class="briefItem"><div><b>'+esc(label)+'</b><small>'+esc(s.plays?.[label]||s.playDefaults[label])+'</small></div>'+btn('Edit','bridgePlay','','',label)+'</div>').join('')+'</section>';
}
function showConnectorKey(key){
  modal('Save your assistant key','<div data-key-once><p>Shown once. Store it in your MCP client’s secret settings. Never paste it into a chat.</p>'+
    '<label>ZUSTSERVE_KEY<input readonly autocomplete="off" value="'+esc(key)+'"></label>'+
    '<p>Set ZUSTSERVE_ORIGIN to '+esc(location.origin)+' and run Node with app/scripts/zustserve-mcp.mjs. See the connector guide for setup.</p></div>');
}
function mentionButton(pid){
  if(s.demo||s.members.length<2)return '';
  return btn('@ Mention teammate','bridgeMention','','',pid);
}
function mentionPanel(){
  const items=s.mentions||[];
  if(!items.length)return '';
  return '<div class="assistPanel"><h2>Team mentions</h2>'+items.map(m=>{
    const mine=m.to===s.email;
    return '<div class="briefItem"><div><b>'+esc(by[m.pid]?.company||'Conversation')+'</b><small>'+
      esc((mine?'From '+m.from:'Sent to '+m.to)+' · '+date(m.at))+'</small><p>'+esc(m.note)+'</p></div><div>'+
      (by[m.pid]?btn('Open','thread','','',m.pid):'')+(mine?btn('Done','bridgeDone','','',m.id):'')+'</div></div>';
  }).join('')+'</div>';
}
function bridgeAction(a,id){
  if(a==='bridgeIssue')return modal('Choose assistant permissions',form('connectorIssue',
    '<label>Access<select name="mode"><option value="summary">Read summary only</option><option value="suggest">Read summary and suggest questions</option></select></label>'+
    '<p>Suggested questions appear in Inbox for review. Your external assistant provider may charge for its own usage.</p>'+submit('Create key')));
  if(a==='bridgeRevoke'&&confirm('Disconnect the assistant now? Existing suggestions will remain for review.'))return api('connectorRevoke',{workspace:s.id});
  if(a==='bridgePlay')return modal(esc(id),form('savePlay','<input type="hidden" name="label" value="'+esc(id)+'">'+
    '<label>Internal next step<textarea name="next" maxlength="180">'+esc(s.plays?.[id]||s.playDefaults[id])+'</textarea></label><p>Leave blank to restore default guidance.</p>'+submit('Save playbook')));
  if(a==='bridgeMention'){
    if(dlg.querySelector('form[data-form=answer] textarea')?.value.trim()&&!confirm('Discard the unsaved reply and write a team note?'))return;
    return modal('Mention a teammate',form('mention','<label>Teammate<select name="to">'+s.members.filter(m=>m.email!==s.email).map(m=>'<option>'+esc(m.email)+'</option>').join('')+
      '</select></label><label>Internal note<textarea name="note" maxlength="300" required></textarea></label><p>Visible to both of you in Inbox until your teammate marks it done. No email is sent.</p>'+submit('Add mention'),id));
  }
  if(a==='bridgeDone')return api('mentionDone',{id});
}
