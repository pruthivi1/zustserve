let monthOffset = 0,
  focusDate = '';
function localInput(t) {
  const d = new Date(t);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
function personDetails(p = {}) {
  return (
    field('Job title', 'role', p.role, 'text', '') +
    field('Industry', 'industry', p.industry, 'text', '') +
    field(
      'Recipient time zone',
      'timezone',
      p.timezone,
      'text',
      'list="tzs" placeholder="Use workspace time zone"',
    ) +
    zones()
  );
}
function zones() {
  return (
    '<datalist id="tzs">' +
    (Intl.supportedValuesOf?.('timeZone') || ['UTC'])
      .map((z) => `<option value="${z}"></option>`)
      .join('') +
    '</datalist>'
  );
}
function fitBadge(p) {
  return `<span class="pill ${p.fit.score >= 70 ? 'good' : p.fit.score < 35 ? 'dim' : ''}" title="${esc(p.fit.tags.join(', ') || 'No matching criteria')}">${p.fit.score} / 100</span>`;
}
function profileOptions() {
  return (
    `<section><h2>Prospect fit</h2><p>Matching a role or market earns 35 points each. A verified email adds 20 and an opening line adds 10.</p>` +
    form(
      'target',
      field(
        'Target roles, separated by commas',
        'roles',
        s.target?.roles,
        'text',
        'placeholder="Founder, Operations"',
      ) +
        field(
          'Industries or companies',
          'markets',
          s.target?.markets,
          'text',
          'placeholder="Software, Design"',
        ) +
        submit('Save criteria'),
    ) +
    '</section>'
  );
}
function deliveryOptions() {
  const hours = s.hours || {};
  const box = (key, text, state) =>
    `<label><input type="checkbox" name="${key}" ${state ? 'checked' : ''}>${text}</label>`;
  return (
    `<section><h2>Sending schedule</h2><p>Follow the recipient’s time zone for campaign steps. Replies can go out at any hour.</p>` +
    form(
      'hours',
      box('enabled', 'Limit campaign sends to these hours', hours.enabled) +
        field(
          'Workspace time zone',
          'zone',
          hours.zone || Intl.DateTimeFormat().resolvedOptions().timeZone,
          'text',
          'required list="tzs"',
        ) +
        zones() +
        '<div class="pair">' +
        field('From', 'start', hours.start || '09:00', 'time') +
        field('Until', 'end', hours.end || '17:00', 'time') +
        '</div>' +
        box('weekdays', 'Weekdays only during scheduled hours', hours.weekdays ?? true) +
        box('stopCompany', 'Stop company outreach after a reply or meeting', s.stopCompany) +
        '<p>Company matching uses the exact company name, ignoring case. Enabling it cancels affected drafts and scheduled steps.</p><br>' +
        submit('Save schedule'),
    ) +
    '</section>'
  );
}
function inboxStatus() {
  const box = s.mailbox;
  if (!box?.address) return '';
  return `<div class="syncbar ${box.held ? 'hold' : ''}">${ic('Inbox')}<div class="push"><b>${esc(box.address)}</b><br>${box.held ? 'Live sending held until the inbox syncs.' : box.busy ? 'Checking inbox…' : 'Last sync ' + date(box.last)}</div>${s.owner ? btn('Sync now', 'syncInbox') : ''}</div>`;
}
function deliveryBanner(p){
  const route=s.deliveryRoute;
  const mode=route?'Live · '+esc(route.name)+' · From '+esc(route.sender):'Simulation · No email leaves Zustserve';
  return '<div class="help"><b>'+mode+'</b>'+(p?'<br>To '+esc(p.email):'')+
    (s.paused?'<br>Sending paused. Resume in Outbox.':'')+
    (s.live&&s.mailbox.held?'<br>Waiting for mailbox sync.':'')+
    (p?'<br>Queue for review saves a draft. '+(s.live?'An owner must approve it in Outbox.':'Approval runs a simulation only.'):'')+'</div>';
}
function mailStatus(m){
  if(m.status==='Sent')return m.real?'Provider accepted':'Simulated · no email sent';
  if(m.status==='Uncertain')return 'Outcome unknown · check provider before resending';
  if(m.status==='Failed')return 'Failed · check sender and permissions';
  if(m.status==='Scheduled')return 'Scheduled · '+date(m.due);
  return m.status==='Review'?'Awaiting approval':m.status;
}
function nativeSetup(box){
  if(s.demo||!s.owner)return '';
  const active=box.outbound==='live',tested=box.outbound==='tested';
  let part='';
  if(!box.outbound){
    part=s.readiness.liveFlag?'Turn off Resend live delivery before switching senders.':
      box.available.filter(k=>!box.kind||box.kind===k).map(k=>btn('Connect '+(k==='google'?'Gmail':'Microsoft 365')+' for sending','nativeConnect','','',k)).join('');
  }else if(active)part=btn('Disable mailbox sending','nativeDisable');
  else if(box.held||box.busy)part='Wait for a successful sync before testing.';
  else part=btn('Send test to myself','nativeTest')+(tested?(s.address?btn('Enable live sending','nativeEnable','primary'):'Save a postal address to continue.'):'');
  if(!part)return '';
  return '<div class="help"><b>'+(!box.outbound?'1 · Connect for sending':active?'Live mailbox sending':tested?'3 · Confirm receipt and enable':'2 · Test your connected mailbox')+'</b><p>'+
    (!box.outbound?'Read-only connections stay available. Connecting for sending pauses delivery and returns scheduled messages to review.':
     active?'Review each draft in Outbox.':'The test sends a real message only to '+esc(box.address)+'. Check your inbox and spam folder.')+
    '</p><div class="actions">'+part+'</div></div>';
}
function connectionsPanel() {
  const box = s.mailbox;
  let controls = box.address
    ? inboxStatus() + (s.owner ? btn('Disconnect mailbox', 'unlinkPrompt', 'link') : '')
    : '';
  if (!box.address) {
    controls += `<p>${s.bridge ? 'Custom inbound bridge enabled.' : s.demo ? 'The sample inbox uses simulated replies.' : box.available.length ? 'Connect an inbox to match new replies to contacts.' : 'Set up Gmail or Microsoft 365 on the server to connect a mailbox.'}</p>`;
    if (s.owner && box.available.length) {
      controls +=
        '<p>Connecting imports new mail from saved contacts into the shared workspace. Sending pauses and scheduled mail returns to review.</p><div class="actions space">' +
        box.available
          .map((kind) =>
            btn(
              'Connect ' + (kind === 'google' ? 'Gmail' : 'Microsoft 365'),
              'linkInbox',
              '',
              null,
              kind,
            ),
          )
          .join('') +
        '</div>';
    }
  }
  return '<section><h2>Mailbox</h2>' + controls + nativeSetup(box) + '</section>';
}
function accountOptions() {
  return s.demo
    ? ''
    : '<section><h2>Account</h2><p>' +
        esc(s.email) +
        '</p>' +
        btn('Change password', 'changePasswordDialog', 'link') +
        '</section>';
}
function verificationForm(purpose) {
  return `<div class="code-row">${field('Email code', 'code', '', 'text', 'required pattern="[0-9]{8}" maxlength="8" inputmode="numeric" autocomplete="one-time-code"')}${btn('Send code', 'sendCode', '', null, purpose)}</div><p class="notice"></p>`;
}
function recovery() {
  modal(
    'Reset password',
    form(
      'resetPassword',
      '<p>Enter your account email and select Send code. The eight-digit code expires in 10 minutes. Resetting your password signs you out on all devices.</p>'+
      field('Email', 'email', root.querySelector('[name=email]')?.value||'', 'email') +
        verificationForm('reset') +
        field(
          'New password',
          'password',
          '',
          'password',
          'required minlength="10" maxlength="128" autocomplete="new-password"',
        ) +
        submit('Reset password'),
    ),
  );
}
async function sendCode(purpose) {
  const scope = purpose === 'reset' ? dlg : root,
    addr = scope.querySelector('[name=email]');
  if (!addr.reportValidity()) return;
  const form=addr.form, button=form.querySelector('[data-do=sendCode]'), notice=form.querySelector('.notice');
  const email=addr.value;
  button.textContent='Sending…';
  notice.setAttribute('role','status');
  notice.textContent='';
  form.querySelector('.err').textContent='';
  try{
    const data = await postData('sendCode', { email, purpose });
    if(!button.isConnected || addr.value!==email)return;
    notice.textContent = data.notice + ' Codes expire after 10 minutes. Check spam. If a resend fails, your previous unexpired code still works. ' +
      (purpose === 'reset' ? 'Use the address you registered with.' :
        'Already registered? Sign in or reset your password.');
    const until = Date.now() + 60000;
    button.dataset.cooldown = 'true';
    const clear = () => {
      clearInterval(timer);
      addr.removeEventListener('input', changed);
      delete button.dataset.cooldown;
      button.disabled = false;
      button.textContent = 'Send again';
    };
    const changed = () => {
      if (addr.value.trim().toLowerCase() === email.trim().toLowerCase()) return;
      clear();
      notice.textContent = '';
      form.elements.code.value = '';
      button.textContent = 'Send code';
    };
    const tick = () => {
      const seconds = Math.ceil((until - Date.now()) / 1000);
      if (!button.isConnected || seconds <= 0) return clear();
      button.textContent = 'Resend in ' + seconds + 's';
    };
    const timer = setInterval(tick, 1000);
    addr.addEventListener('input', changed);
    tick();
    form.elements.code.focus();
  }finally{
    if (!button.dataset.cooldown) button.textContent='Send again';
  }
}
async function postData(action, obj) {
  let res = await fetch('/api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...obj, context:s.context }),
  });
  let data = await res.json();
  if (data.error) throw Error(data.error);
  return data;
}
function bookDialog(id) {
  const p = by[id];
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(10, 0, 0, 0);
  const proposed = [0, 1, 2]
    .map((i) =>
      field(
        'Option ' + (i + 1),
        'slot',
        localInput(d.getTime() + i * 86400000),
        'datetime-local',
        i ? '' : 'required',
      ),
    )
    .join('');
  modal(
    'Offer meeting times',
    form(
      'bookingLink',
      `<p>Choose 30-minute slots for ${esc(p.name)}. Times shown in ${esc(Intl.DateTimeFormat().resolvedOptions().timeZone)}. Only the first confirmed slot is booked.</p>` +
        proposed +
        '<p>A new link replaces any old link and expires in seven days or after the last slot. Anyone with the link can book once.</p><br>' +
        submit('Create booking link') +
        (p.offered ? btn('Revoke link', 'revokeBooking', 'link', null, id) : ''),
      id,
    ),
  );
}
function linkResult(url) {
  modal(
    'Booking link ready',
    `<p>No message has been sent. Share this private link only with the intended recipient.</p><label>Link<input id="booking-url" readonly value="${esc(url)}"></label>` +
      (location.hostname === '127.0.0.1' || location.hostname === 'localhost'
        ? '<div class="help">This local link only works on this computer. Use a hosted origin before sharing externally.</div>'
        : '') +
      `<div class="actions">${btn('Copy link', 'copyLink', 'primary')}<a target="_blank" rel="noopener" href="${esc(url)}">Open booking page ↗</a></div>`,
  );
}
function exportMeeting(t, name) {
  const stamp = (ms) => new Date(ms).toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const summary = name.replace(/[\r\n,;\\]/g, ' ').slice(0, 45);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Zustserve//Meetings//EN',
    'BEGIN:VEVENT',
    'UID:' + String(t) + '@relaydesk.local',
    'DTSTAMP:' + stamp(Date.now()),
    'DTSTART:' + stamp(t),
    'DTEND:' + stamp(t + 1800000),
    'SUMMARY:Meeting with ' + summary,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ];
  const a = document.createElement('a');
  a.href = URL.createObjectURL(
    new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' }),
  );
  a.download = 'meeting.ics';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
async function bookingPage(time) {
  const code = location.hash.substring(6);
  const wrap = (body) =>
    (root.innerHTML =
      '<div class="booking-wrap"><section class="book-card">' + logo + body + '</section></div>');
  wrap('<p>Checking availability…</p>');
  try {
    const data = await postData(time ? 'bookTime' : 'bookTimes', { code, time });
    if (data.confirmed) {
      wrap(
        `<h1>Meeting confirmed</h1><p>${esc(data.name)} · ${new Date(data.confirmed).toLocaleString()} · 30 minutes</p><div class="actions space">${btn('Add to calendar', 'saveGuest', 'primary', 'calendar')}</div>`,
      );
      root.querySelector('[data-do=saveGuest]').onclick = () =>
        exportMeeting(data.confirmed, data.name);
      return;
    }
    wrap(
      `<h1>Meet with ${esc(data.name)}</h1><p>30 minutes · ${esc(Intl.DateTimeFormat().resolvedOptions().timeZone)}</p>` +
        (data.choices.length
          ? `<form id="pick">${data.choices.map((t) => `<label class="slot"><input type="radio" required name="time" value="${t}">${new Date(t).toLocaleString(undefined, { weekday: 'long', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</label>`).join('')}${submit('Confirm meeting')}</form>`
          : '<p>No available times. Request a new link.</p>'),
    );
    const pick = $('#pick');
    if (pick)
      pick.onsubmit = (e) => {
        e.preventDefault();
        e.stopPropagation();
        bookingPage(Number(new FormData(pick).get('time')));
      };
  } catch (err) {
    wrap('<h2>Booking unavailable</h2><p>' + esc(err.message) + '</p>');
  }
}
function calendarView() {
  const now = new Date(),
    base = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
  const first = (base.getDay() + 6) % 7;
  const events = people
    .filter((p) => p.meeting)
    .map((p) => ({ p, t: p.meetingAt || Date.parse(p.meeting) }))
    .filter((x) => Number.isFinite(x.t))
    .sort((a, b) => a.t - b.t);
  const cells = Array.from({ length: 42 }, (_, i) => {
    const d = new Date(base.getFullYear(), base.getMonth(), 1 - first + i),
      key = localInput(d).slice(0, 10);
    let n = events.filter((x) => new Date(x.t).toDateString() === d.toDateString()).length;
    return `<button class="cell ${base.getMonth() !== d.getMonth() ? 'faint' : ''} ${key === focusDate ? 'picked' : ''} ${now.toDateString() === d.toDateString() ? 'today' : ''}" data-do="day" data-id="${key}"><strong>${d.getDate()}</strong>${n ? `<span>${n} <i>${n === 1 ? 'meeting' : 'meetings'}</i></span>` : ''}</button>`;
  }).join('');
  const list = events.filter((x) =>
    focusDate
      ? localInput(x.t).startsWith(focusDate)
      : localInput(x.t).slice(0, 7) === localInput(base).slice(0, 7),
  );
  return (
    head(
      'Calendar',
      'Meetings in ' + esc(Intl.DateTimeFormat().resolvedOptions().timeZone) + ' · 30 minutes each',
      btn('Offer times', 'chooseInvite', 'primary', 'calendar'),
    ) +
    `<div class="calendar-grid"><section><div class="row title"><h2 class="push">${base.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</h2>${btn('‹', 'month', '', '', '-1')}${btn('Today', 'month', '', '', '0')}${btn('›', 'month', '', '', '1')}</div><div class="month">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => '<b>' + d + '</b>').join('')}${cells}</div></section><section><div class="row"><h2 class="push">${focusDate || 'This month'}</h2>${focusDate ? btn('Show month', 'day', 'link') : ''}</div>` +
    (list.length
      ? list
          .map(
            ({ t, p }) =>
              `<div class="event"><small>${date(t)}</small>${btn(who(p), 'person', 'ghost', null, p.id)}${btn('Download .ics', 'saveIcs', 'link', null, p.id)}</div>`,
          )
          .join('')
      : '<p>No meetings scheduled.</p>') +
    '</section></div>'
  );
}
function reports() {
  const rows = s.campaigns.map((c) => {
    const messages = s.mail.filter((m) => m.cid === c.id);
    const contacted = new Set(messages.filter((x) => x.status === 'Sent').map((x) => x.pid));
    const inbound = messages.filter(
      (x) => x.status === 'Received' && contacted.has(x.pid) && x.intent !== 'Bounced',
    );
    const replies = new Set(inbound.map((x) => x.pid)).size;
    const interested = new Set(inbound.filter((m) => m.intent === 'Interested').map((x) => x.pid))
      .size;
    const rate = contacted.size ? (100 * replies) / contacted.size : 0;
    return tr('detail', c.id, [
      esc(c.name),
      contacted.size,
      replies,
      interested,
      contacted.size
        ? `<div class="rate"><progress max="100" value="${rate}"></progress> ${rate.toFixed(1)}%</div>`
        : '—',
    ]);
  });
  return (
    head('Reports', 'All-time campaign results and recent workspace changes.') +
    revenueInsights() + revenueView() +
    '<section><h2 class="title">Campaign performance</h2>' +
    table(['Campaign', 'Contacted', 'Replied', 'Interested', 'Reply rate'], rows) +
    '<p>Counts unique recipients per campaign. Bounces are excluded from replies.</p></section>' +
    '<section><div class="row title"><h2 class="push">Activity</h2><small>Latest 300 events</small></div>' +
    filter +
    table(
      ['When', 'Event', 'Details', 'By'],
      (s.history || []).map(
        (entry) =>
          `<tr><td>${date(entry.at)}</td><td><b>${esc(entry.title)}</b></td><td><div class="cut">${esc(entry.detail)}</div></td><td>${esc(entry.actor === 'Relaydesk' ? 'Zustserve' : entry.actor)}</td></tr>`,
      ),
    ) +
    '</section>'
  );
}
function launchChecklist() {
  const a = s.readiness;
  const rows = [
    ['Account verification', a.proof, 'Enable VERIFY_SIGNUPS with the account email settings.'],
    ['Password recovery', a.recovery, 'Configure AUTH_MAIL_KEY and AUTH_FROM.'],
    [
      'Mailbox sync',
      (s.mailbox.address && !s.mailbox.held) || s.bridge,
      'Connect Gmail or Microsoft 365, or configure the inbound bridge.',
    ],
    ['Outbound email', a.mail||s.mailbox.outbound==='live', 'Connect a mailbox for sending or set up Resend.'],
    ['Recipient verification · ' + (s.verificationMode === 'cold' ? 'Domain checks' : s.verificationMode === 'mailbox' ? 'Signed reply' : 'Hunter'), s.verificationMode === 'cold' || s.verificationMode === 'mailbox' || (s.verificationMode === 'hunter' && s.hunter), 'Set verification to mailbox in the server connection or configure Hunter.'],
    ['Postal address', s.address, 'Save the business address in Settings.'],
    [
      'Live sending',
      s.live && !s.paused && !s.mailbox.held,
      'Check provider settings and inbox status. Enable live and resume only when ready.',
    ],
    ['AI drafts', s.ai, 'Optional. Set the model provider and API key.'],
    ['Subscriptions', s.billing, 'Set Stripe keys and the recurring price ID.'],
    [
      'Hosted booking links',
      location.protocol === 'https:' && location.hostname !== 'localhost',
      'Serve the app over HTTPS on a reachable domain.',
    ],
  ];
  modal(
    'Launch checklist',
    '<p>These checks show local settings and inbox status. Confirm each external service separately.</p>' +
      rows
        .map(
          ([label, ok, note]) =>
            '<div class="checkrow"><div class="row"><b class="push">' +
            label +
            '</b>' +
            pill(ok ? 'Configured' : 'Pending') +
            '</div>' +
            (ok ? '' : '<p>' + note + '</p>') +
            '</div>',
        )
        .join(''),
  );
}

function keyPanel() {
  function item(id, title, saved, hint) {
    return `<div class="keyProvider">
 <div class="row"><h3 class="push">${title}</h3>${pill(saved ? 'Saved' : id === 'hunter' ? 'Optional' : 'No key')}</div>
 <p>${hint}</p>
 <div class="actions">${btn(saved ? 'Replace' : `Add ${title} key`, 'editLocalKey', !saved && id === 'openai' ? 'primary' : '', null, id)}
 ${saved ? btn('Remove', 'deleteLocalKey', 'link', null, id) : ''}</div></div>`;
  }
  return `<section><h2>API keys</h2><p>Only you can change keys. Your team can use the connected services.</p><div class="keyGrid">
 ${item('openai', 'OpenAI', s.ai, 'Generate email drafts and suggest replies with ' + esc(s.localKeySetup.model) + '.')}
 ${item('indiamart','IndiaMART',s.indiaReady,'Pull recent enquiries from Today using a seller CRM key.')}
 ${item('hunter', 'Hunter', s.hunter, s.hunter ? 'Find company contacts and verify addresses.' : 'Optional for discovery. Signed replies can verify recipients without Hunter.')}
 </div></section>`;
}
function openProviderDialog(id, remove) {
  const ai = id === 'openai',
    name = ai ? 'OpenAI' : id==='indiamart' ? 'IndiaMART' : 'Hunter';
  const saved = ai ? s.ai : id==='indiamart'?s.indiaReady:s.hunter;
  const title = remove ? 'Remove ' + name + ' key?' : (saved ? 'Replace ' : 'Add ') + name + ' key';
  const input = remove
    ? '<input type="hidden" name="remove" value="yes"><p>Removes the saved key for this workspace. You can revoke the key separately in your provider account.</p><br>'
    : `<p>${ai ? 'Use a new project key with API billing enabled.' : id==='indiamart' ? 'Use your IndiaMART seller CRM pull key.' : 'Hunter is optional. Only add a real key from your account.'}</p>
 <label>${name} API key<input name="secret" type="password" autocomplete="off" spellcheck="false" autocapitalize="none" minlength="16" maxlength="512" required placeholder="${ai ? 'sk-…' : 'Paste your key here'}"></label>
 <p class="help">Saving keeps the key on this computer. No request is sent to ${name} until you use a connected feature.</p>`;
  modal(
    title,
    form(
      'saveLocalKey',
      '<input type="hidden" name="provider" value="' +
        id +
        '">' +
        input +
        '<div class="actions">' +
        submit(remove ? 'Remove key' : 'Save key') +
        btn('Cancel', 'close', 'ghost') +
        '</div>',
    ),
  );
}

function deliveryPanel() {
  const a = s.readiness, inbox = s.mailbox, local = s.localKeySetup && inbox.outbound!=='live';
  const synced = (inbox.address && !inbox.held) || s.bridge;
  const action = (label, key, primary=false) => btn(label, 'deliveryOptions', primary ? 'primary' : '', '', key);
  const missing = [
    !a.mail && 'a Resend sender',
    !synced && 'a connected and synced inbox',
    !s.address && 'a postal address',
  ].filter(Boolean);
  const ready = people.filter(p => p.mailboxValidUntil > Date.now() && !p.blocked).length;
  return `<section class="rd-delivery"><div class="row"><h2 class="push">Delivery</h2>${pill(s.live ? (s.paused || inbox.held ? 'Live · paused' : 'Live') : 'Simulation')}</div>
  <div class="keyGrid">
  <div class="keyProvider"><h3>Recipient verification</h3>
  ${s.verificationMode === 'cold' ? `<p><b>Domain checks</b></p><p>A current domain check and explicit sales email opt-in are both required. Individual mailbox existence is unconfirmed.</p>${local ? action('Use signed reply instead','mailbox') : ''}` : s.verificationMode === 'mailbox' ? `<p><b>Signed reply</b> · ${ready} of ${people.length} prospects verified</p><p>Confirm the exact address in Email Verifier. A signed reply lasts 30 days. Domain checks alone do not enable delivery.</p>${btn('Mailbox confirmation','mcOpen','link')}${local ? action('Enable domain checks','cold') : ''}` : '<p>' + (s.verificationMode === 'hunter' && s.hunter ? 'Hunter verification is active.' : 'Ask the server operator to set verification to mailbox for signed replies.') + '</p>'}
  </div>
  ${inbox.outbound==='live'?'<div class="keyProvider"><h3>Connected sender</h3>'+deliveryBanner()+'</div></div></section>':
  `<div class="keyProvider"><h3>Resend</h3><p>${a.mail ? 'Sender · ' + esc(a.sender) : 'No sender saved.'}</p>
  <p>${missing.length ? 'Still needed for live sending · ' + missing.join(', ') : 'Review each draft in Outbox. Saved credentials are not tested here.'}</p>
  <div class="actions">${local ? action(a.mail?'Replace sender':'Set up Resend','setup',!a.mail) + (a.mail?action('Remove','remove'):'') +
   (a.liveFlag?action('Turn off live delivery','disable'):missing.length?'':action('Enable live delivery','enable',true)) : 'Managed by the server'}</div>
  </div></div></section>`}`;
}
function deliveryDialog(change) {
  const setup = change === 'setup', enable = change === 'enable', remove = change === 'remove', cold = change === 'cold', mailbox = change === 'mailbox';
  const label = setup ? 'Save in simulation' : enable ? 'Enable live delivery' : remove ? 'Remove sender' : cold ? 'Enable domain checks' : mailbox ? 'Use signed reply' : 'Turn off live delivery';
  const content = setup
    ? field('Verified Resend sender address','from',s.readiness.sender,'email','required maxlength="254"') +
      '<label>Resend API key<input type="password" name="secret" required autocomplete="off" placeholder="re_…" minlength="16" maxlength="512"></label><p>The key is stored encrypted on this computer. Saving does not send an email or test the key.</p>'
    : cold ? '<p>Routable means the domain has a mail server. It does not confirm this mailbox exists. Only email opted-in recipients. Owner approval is required for each message.</p><label class="mc-consent"><input type="checkbox" name="confirm" required>I understand the mailbox is unconfirmed.</label>'
    : mailbox ? '<p>Live approval will require a signed reply again.</p>'
    : enable ? '<p>Sender · '+esc(s.readiness.sender)+'</p><p>Replies · '+esc(s.mailbox.address)+'</p><label class="mc-consent"><input type="checkbox" name="confirm" required>I understand that approving a live message can send a real email.</label>'
    : '<p>Future approvals will be simulations.'+(remove?' The saved Resend key and sender will be removed from this workspace.':'')+'</p>';
  modal(setup ? 'Set up Resend' : label, form('deliverySettings',
    '<input type="hidden" name="change" value="'+esc(change)+'">'+content+
    '<div class="help">Changing delivery mode returns scheduled messages to review. Messages already handed off cannot be recalled.</div>'+submit(label)));
}
function canApprove(p) {
  return p && !p.blocked && (s.verificationMode === 'cold' ? p.domainCheck?.email === p.email && p.domainCheck?.status === 'Routable' && p.domainCheck.at <= Date.now() && p.domainCheck.at + 7*86400000 > Date.now() : s.verificationMode === 'mailbox' ? p.mailboxValidUntil > Date.now() : p.verdict === 'valid');
}
function deliveryReview(p) {
  if (s.demo || !p) return '';
  if (s.verificationMode === 'cold') return '<div class="help"><b>'+esc(p.email)+'</b><br>'+(canApprove(p) ? 'Routable domain. The individual mailbox is unconfirmed.' : 'Run Email Verifier on this prospect. A Routable result from the last 7 days is required.')+'</div>';
  if (s.verificationMode !== 'mailbox') return '';
  const verified = canApprove(p);
  return '<div class="help"><b>'+esc(p.email)+'</b><br>'+
    (p.blocked ? 'Suppressed' : verified ? 'Signed reply verified through '+esc(mcDate(p.mailboxValidUntil)) :
     'Live delivery needs a signed reply. Save any draft edits before starting a check. ' + mcInvite(p.email))+
    '</div>';
}
