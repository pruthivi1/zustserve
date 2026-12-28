const $ = (q) => document.querySelector(q),
  root = $('#root'),
  dlg = $('dialog');
let s = {},
  page = 'Overview',
  range = 14,
  timer,
  signup = false;
const icons = {
  Automation:'M4 12a8 8 0 1 0 8-8H5 M8 1L5 4l3 3 M12 8v5l3 2',
  Orders:'M3 7l9-4 9 4v10l-9 4-9-4z M3 7l9 4 9-4 M12 11v10',
  Quotes:'M5 3h14v18H5z M9 8h6M9 12h6M9 16h3',
  Today:'M4 4h16v16H4z M8 12l3 3 6-7',
  EmailVerifier:'M12 2 3.5 5v6c0 5.3 3.6 9.1 8.5 11 4.9-1.9 8.5-5.7 8.5-11V5L12 2ZM8 11l3 3 5-5',
  evDownload:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  EmailFinder:'M20 10V5H3v14h8M3 6l8.5 6L20 6M20 16a4 4 0 1 1-8 0 4 4 0 1 1 8 0M19 19l3 3',
  copy:'M9 9h12v12H9z M15 6V3H3v12h3',
  outside:'M14 3h7v7m0-7-10 10M9 5H4v15h15v-5',
  history:'M3 12a9 9 0 1 1 2 6M3 4v8h7M12 7v6l3 2',
  globe:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M3 12h18M12 3c5 5 5 13 0 18-5-5-5-13 0-18Z',
  LeadFinder:'M21 11a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M16 7l-2.7 5.3L8 15l2.7-5.3L16 7Z',
  pin:'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0Z M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  spark:'M11 3l2.6 6.4L20 12l-6.4 2.6L11 21l-2.6-6.4L2 12l6.4-2.6L11 3ZM19 2v5m-2.5-2.5h5',
  Calendar: 'M3 5h18v16H3z M7 3v4m10-4v4M3 10h18 M7 14h1m4 0h1m4 0h1M7 17h1m4 0h1',
  Reports: 'M3 3v18h18M8 16v-5m5 5V6m5 10v-3',
  Overview: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  Prospects:
    'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2 M12 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M16 4a4 4 0 0 1 0 7 M18 15q4 1 4 6',
  Campaigns: 'M22 2 9 15m13-13-8 20-5-7-7-5z',
  Outbox: 'M3 13h5l2 3h4l2-3h5M3 13l3-9h12l3 9v7H3z',
  Inbox: 'M3 5h18v14H3z M3 6l9 7 9-7',
  Pipeline: 'M3 4h18v16H3z M9 4v16m6-16v16',
  Settings: 'M4 6h16M4 18h16M8 3v6m8 6v6M4 12h16m-8-3v6',
  plus: 'M12 5v14M5 12h14',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6',
  close: 'M6 6l12 12M6 18 18 6',
  menu: 'M3 5h18M3 12h18M3 19h18',
  arrow: 'M9 6l6 6-6 6',
  dollar: 'M12 2v20M17 6H9a3 3 0 0 0 0 6h6a3 3 0 0 1 0 6H6',
  reply: 'M10 5 3 11l7 6v-4q8 0 11 6 0-11-11-11z',
  calendar: 'M3 5h18v16H3z M7 3v4m10-4v4M3 10h18',
  logout: 'M10 4H4v16h6m5-13 5 5-5 5m-7-5h12',
  upload: 'M4 15v5h16v-5M12 3v12m-5-7 5-5 5 5',
};
function ic(k, n = 18) {
  return (
    '<svg width="' +
    n +
    '" height="' +
    n +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="' +
    icons[k] +
    '"/></svg>'
  );
}
const esc = (v) =>
  String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
const logo =
  '<div class="brand"><span class="logo"><svg width="28" height="28" viewBox="0 0 64 64" aria-hidden="true"><g transform="translate(32 32) scale(1.14) translate(-32 -32)"><path d="M12.5 13h33.5l5 6.8L39.5 37.5l-4-11 3.3-5.2H17.5z" fill="#6250da"/><path d="M51.5 51H18l-5-6.8L24.5 26.5l4 11-3.3 5.2h21.3z" fill="#372584"/><path d="M24.5 26.5h11l4 11h-11z" fill="#42c59f"/></g></svg></span>Zustserve</div>';
const btn = (label, act, cls = '', icon = '', id = '') =>
  '<button type="button" class="' +
  cls +
  '" data-do="' +
  act +
  '" data-id="' +
  esc(id) +
  '" ' +
  (!label ? 'aria-label="' + esc(act) + '"' : '') +
  '>' +
  (icon ? ic(icon) : '') +
  label +
  '</button>';
const pill = (x) =>
  '<span class="pill ' +
  (['Sent', 'Won', 'Interested', 'Active', 'Live'].includes(x)
    ? 'good'
    : ['Review', 'Paused', 'Uncertain'].includes(x)
      ? 'warn'
      : ['Lost', 'Failed', 'Opt out'].includes(x)
        ? 'bad'
        : ['Cancelled', 'New', 'Declined'].includes(x)
          ? 'dim'
          : '') +
  '">' +
  esc(x) +
  '</span>';
const avatar = (p) =>
  '<span class="avatar c' +
  (p.name.charCodeAt(0) % 5) +
  '">' +
  esc(
    p.name
      .split(' ')
      .map((w) => w[0])
      .join('')
      .slice(0, 2)
      .toUpperCase(),
  ) +
  '</span>';
const who = (p) =>
  '<div class="row">' +
  avatar(p) +
  '<div><b>' +
  esc(p.name) +
  '</b><small>' +
  esc(p.company) +
  '</small></div></div>';
const money = (v) =>
    v.toLocaleString(s.pipelineCurrency === 'INR' ? 'en-IN' : 'en-US', { style: 'currency', currency: s.pipelineCurrency || 'USD', maximumFractionDigits: 0 }),
  date = (t) =>
    new Date(t).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
const stages = ['New', 'Talking', 'Meeting', 'Proposal', 'Won', 'Lost'],
  pages = [
    'Overview',
    'Today',
    'Quotes',
    'Orders',
    'LeadFinder',
    'Automation',
    'EmailFinder',
    'EmailVerifier',
    'Prospects',
    'Campaigns',
    'Outbox',
    'Inbox',
    'Pipeline',
    'Calendar',
    'Reports',
    'Settings',
  ];
let people,
  review,
  received,
  sent,
  open,
  eligible,
  by = {};
function toast(t) {
  clearTimeout(timer);
  $('#toast').textContent = t;
  timer = setTimeout(() => ($('#toast').textContent = ''), 3600);
}
async function api(action, data = {}) {
  let r = await fetch('/api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, rev: s.rev, ...data, context:s.context }),
  });
  let j = await r.json();
  if (j.error) {
    if (j.error.startsWith('Your session changed')) {location.reload();return;}
    if (j.error.startsWith('Workspace changed')) {
      await api('state');
      toast('Refreshed. Please retry your change.');
      return;
    }
    throw Error(j.error);
  }
  if (j.reload) {
    if(j.notice)toast(j.notice);
    await api('state');
    if (action === 'deliverySettings') toast(s.live ? 'Live delivery enabled. Review each message.' : 'Settings saved. Delivery is simulated.');
    if (action === 'saveLocalKey')
      toast(
        (data.provider === 'indiamart' ? 'IndiaMART' : data.provider === 'openai' ? 'OpenAI' : 'Hunter') +
          (data.remove ? ' key removed' : ' key saved locally'),
      );
    return;
  }
  if (j.reset) {
    const login=root.querySelector('form[data-form=login]');
    if(login){
      login.elements.email.value=data.email;
      login.elements.password.value='';
    }
    dlg.close();
    dlg.replaceChildren();
    login?.elements.password.focus();
    toast(j.notice);
    return;
  }
  if (j.url) {
    location.assign(j.url);
    return;
  }
  if (j.suggestion) {
    const box = dlg.querySelector('form[data-form=answer] textarea');
    if (dlg.open && box && box.form.dataset.id === data.id) {
      box.value = j.suggestion;
      box.focus();
    }
    return;
  }
  if (!j.auth || s.id !== j.id) {
    clearTimeout(timer);
    $('#toast').textContent = '';
  }
  const issuedKey=j.connectorKey;
  delete j.connectorKey;
  s = j;
  dlg.close();
  if(action==='quoteSent'){qFilter='All';jobFilter='Open';location.hash='Today';}
  if (action==='saveJob') location.hash='Today';
  if (action === 'campaign' || action === 'answer') {
    location.hash = 'Outbox';
  }
  if (action === 'signup' || action === 'login' || action === 'demo') {
    location.hash = 'Overview';
  }
  if (j.message) toast(j.message);
  render();
  if(issuedKey)showConnectorKey(issuedKey);
  if (j.bookingURL) linkResult(j.bookingURL);
  if (location.search.includes('connection=failed')) {
    history.replaceState(null, '', '/#Settings');
    toast('Mailbox connection failed. Check provider consent and try again.');
  }
}
function fail(e) {
  if (dlg.open && dlg.querySelector('.err')) dlg.querySelector('.err').textContent = e.message;
  else if ($('.auth .err')) $('.auth .err').textContent = e.message;
  else toast(e.message);
}
const field = (title, key, v = '', type = 'text', attrs = 'required') =>
  '<label>' +
  title +
  '<input name="' +
  key +
  '" type="' +
  type +
  '" value="' +
  esc(v) +
  '" ' +
  attrs +
  '></label>';
const area = (title, key, v = '', attrs = 'required') =>
  '<label>' +
  title +
  '<textarea name="' +
  key +
  '" ' +
  attrs +
  '>' +
  esc(v) +
  '</textarea></label>';
const submit = (label) => '<button class="primary">' + label + '</button>';
const form = (act, body, id = '') =>
  '<form data-form="' + act + '" data-id="' + id + '">' + body + '<p class="err"></p></form>';
const productHome = document.getElementById('rd-home');
const landingHashes = new Set(['', '#top', '#problems', '#workflow', '#features', '#safety', '#teams', '#pricing', '#faq']);
function auth() {
  if (location.hash === '#signup') signup = true;
  else if (landingHashes.has(location.hash) || ['#signin','#login'].includes(location.hash)) signup = false;
  if (productHome && landingHashes.has(location.hash) && !signup) {
    const trialOffer = productHome.querySelector('#trial-offer');
    if (trialOffer) trialOffer.textContent = s.flags?.trialDays
      ? 'New workspaces get a ' + s.flags.trialDays + '-day free trial with up to 5,000 contacts. Afterward a paid plan is required to make changes. You can still view and export records. No automatic charge.'
      : '';
    if (s.flags?.pilot) for (const link of productHome.querySelectorAll('a[href="#signup"]'))
      link.textContent = 'Register with approval';
    if (root.firstElementChild !== productHome) root.replaceChildren(productHome);
    return;
  }
  root.innerHTML =
    '<div class="entrance"><div class="access"><div class="auth">' +
    logo +
    '<h1>' +
    (signup ? 'Create your account' : 'Zustserve Sales CRM') +
    '</h1><p>Manage leads, email follow-ups, quotes and orders with Zustserve. Track payments and get daily sales reports.</p>' +
    (signup && s.flags?.signup === false
      ? '<p class="authnote">' + (s.flags.pilot
        ? 'Registration is by invitation or approval only. Use your approved email or the address on your team invitation. Other addresses will not receive a code.'
        : 'You need a team invitation to register.') + '</p>' : '') +
    form(
      signup ? 'signup' : 'login',
      (signup
        ? field('Workspace name', 'name', '', 'text', 'placeholder="Your company"') +
          field('Team invite code (optional)', 'invite', '', 'text', '')
        : '') +
        field('Email', 'email', '', 'email') +
        field(
          'Password',
          'password',
          '',
          'password',
          'required minlength="10" placeholder="At least 10 characters"',
        ) +
        (signup && s.flags?.verification ? verificationForm('signup') : '') +
        submit(signup ? 'Create account' : 'Sign in'),
    ) +
    '<p><a href="/support">Access and support</a> · <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a></p>' +
    (!signup && s.flags?.recovery ? btn('Forgot password?', 'recover', 'link') : '') +
    btn(
      signup
        ? 'Already registered? Sign in'
        : s.flags?.signup === false
          ? (s.flags.pilot ? 'Register approved email or join team':'Join with an invite')
          : 'Create a workspace',
      'signup',
      'link',
    ) +
    (s.flags?.demo === false ? '' : btn('Explore sample workspace', 'demo')) +
    (s.flags?.demo === false
      ? ''
      : '<p class="authnote">Try 72 sample contacts with simulated delivery.</p>') +
    '</div></div><div class="poster"><div class="poster-inner"><div class="flag">ZUSTSERVE &nbsp; / &nbsp; SALES WORKSPACE</div><h1>From first contact<br>to the next meeting.</h1><p>Review every email, track replies and keep deals moving with your team.</p><div class="preview"><div class="row"><span class="tile">' +
    ic('Campaigns') +
    '</span><b class="push">Design partners</b>' +
    pill('Active') +
    '</div><div class="milestones">' +
    [
      ['Campaign', 'First email sent', 'Monday'],
      ['Inbox', 'Maya asked about pricing', 'Tuesday'],
      ['calendar', 'Demo booked', 'Thursday'],
    ]
      .map(
        ([k, l, t], i) =>
          '<div class="row"><span class="tile c' +
          (i + 1) +
          '">' +
          ic(k === 'Campaign' ? 'Campaigns' : k) +
          '</span><b class="push">' +
          l +
          '</b><small>' +
          t +
          '</small></div>',
      )
      .join('') +
    '</div></div><div class="sample-caption">Sample campaign</div></div></div></div>';
}
function render() {
  if (location.hash.startsWith('#book-')) {
    bookingPage();
    return;
  }
  if (!s.auth) {
    resetVerifier();
    clearEmailFinder();
    people = [];
    by = {};
    return auth();
  }
  page = pages.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'Overview';
  people = s.people;
  by = Object.fromEntries(people.map((p) => [p.id, p]));
  review = s.mail.filter((m) => m.status === 'Review');
  received = s.mail.filter((m) => m.status === 'Received').sort((a, b) => b.at - a.at);
  sent = s.mail.filter((m) => m.status === 'Sent');
  open = people.filter((p) => ['Talking', 'Meeting', 'Proposal'].includes(p.stage));
  let touched = new Set(
    s.mail.filter((m) => !['Cancelled', 'Failed'].includes(m.status)).map((m) => m.pid),
  );
  eligible = people.filter(
    (p) => p.email && p.stage === 'New' && !p.blocked && !p.companyStop && !touched.has(p.id),
  );
  root.innerHTML =
    '<aside id="workspace-nav">' +
    logo +
    '<div class="org"><b>' +
    esc(s.name[0]) +
    '</b><div class="cut">' +
    esc(s.name) +
    '</div></div>' +
    pages
      .map(
        (k, i) =>
          (i === 0
            ? '<small>WORKSPACE</small>'
            : k === 'Outbox'
              ? '<small>ENGAGEMENT</small>'
              : k === 'Settings'
                ? '<div class="push"></div>'
                : '') +
          '<a class="' +
          (page === k ? 'active' : '') +
          '" href="#' +
          k +
          '">' +
          ic(k) +
          (k === 'EmailVerifier'?'Email Verifier':k === 'EmailFinder'?'Email Finder':k === 'LeadFinder' ? 'Lead Finder' : k) +
          (k === 'Outbox' && review.length ? '<span>' + review.length + '</span>' : '') +
          '</a>',
      )
      .join('') +
    '<div class="account">' +
    avatar({ name: s.demo ? 'Alex Morgan' : s.email }) +
    '<div class="cut push">' +
    esc(s.demo ? 'Alex Morgan' : s.email) +
    '<br><small style="margin:0;letter-spacing:0">' +
    (s.demo ? 'Sample workspace' : s.trialActive ? 'Trial · ' + Math.max(0, Math.ceil((s.trialEndsAt - Date.now()) / 86400000)) + ' days left' : s.readOnly ? 'Read-only · Settings to renew' : s.planName ? esc(s.planName) : s.pro ? 'Pro workspace' : 'Free workspace') +
    '</small></div>' +
    btn('', 'logout', 'ghost', 'logout') +
    '</div></aside><div class="menu-shade" hidden></div><main><header>' +
    btn('', 'menu', 'ghost mobile', 'menu') +
    ic(page) +
    '<b>' +
    (page==='EmailVerifier'?'Email Verifier':page==='EmailFinder'?'Email Finder':page === 'LeadFinder' ? 'Lead Finder' : page) +
    '</b><div class="push"></div>' +
    btn('<span class="searchtext">Find a prospect</span>', 'search', 'ghost', 'search') +
    pill(s.paused ? 'Paused' : s.live ? 'Live' : 'Simulation') +
    '</header><article></article></main>';
  $('article').innerHTML = views[page]();
  const menu = $('[data-do=menu]');
  menu.setAttribute('aria-controls', 'workspace-nav');
  menu.setAttribute('aria-expanded', 'false');
  document.querySelectorAll('button:empty').forEach((b) => b.remove());
  document.querySelectorAll('button[data-do=logout]').forEach((b) => (b.title = 'Sign out'));
}
function head(title, sub, buttons = '') {
  return (
    '<div class="head"><div><h1>' +
    title +
    '</h1><p>' +
    sub +
    '</p></div><div class="actions">' +
    buttons +
    '</div></div>'
  );
}
function table(cols, rows) {
  return rows.length
    ? '<div class="scroll"><table><thead><tr>' +
        cols.map((x) => '<th>' + x + '</th>').join('') +
        '</tr></thead><tbody>' +
        rows.join('') +
        '</tbody></table></div>'
    : '<div class="empty">Nothing here yet.</div>';
}
const tr = (act, id, cols) =>
  '<tr tabindex="0" data-do="' +
  act +
  '" data-id="' +
  id +
  '">' +
  cols.map((c) => '<td>' + c + '</td>').join('') +
  '</tr>';
function graph(series, mini = false, color = '#6654e6') {
  let w = mini ? 120 : 600,
    h = mini ? 38 : 210,
    l = mini ? 0 : 32,
    b = mini ? 2 : 27,
    top = mini ? 2 : 10,
    span = w - l - (mini ? 0 : 20),
    max = Math.max(4, Math.ceil(Math.max(...series.flat()) / 4) * 4),
    bottom = h - b;
  let grid = mini
    ? ''
    : Array.from({ length: 5 }, (_, i) => {
        let y = top + ((bottom - top) * i) / 4;
        return (
          '<path d="M' +
          l +
          ' ' +
          y +
          'H590" stroke="#e9ebf2" stroke-dasharray="4 4"/><text x="4" y="' +
          (y + 4) +
          '">' +
          (max * (4 - i)) / 4 +
          '</text>'
        );
      }).join('') +
      Array.from(
        { length: 5 },
        (_, i) =>
          '<text text-anchor="middle" x="' +
          (l + (i * span) / 4) +
          '" y="206">' +
          new Date(
            Date.now() - Math.round(((range - 1) * (4 - i)) / 4) * 86400000,
          ).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) +
          '</text>',
      ).join('');
  return (
    '<svg class="' +
    (mini ? 'spark' : 'chart') +
    '" viewBox="0 0 ' +
    w +
    ' ' +
    h +
    '" preserveAspectRatio="none" fill="#80879c" font-size="12">' +
    grid +
    series
      .map((a, j) => {
        let points = a.map((v, i) => [
            l + (span * i) / (a.length - 1),
            bottom - (v * (bottom - top)) / max,
          ]),
          c = j ? '#1cb499' : color,
          id = 'g' + c.slice(1) + (mini ? 'mini' : '');
        let d = 'M' + points[0];
        points.slice(1).forEach(([x, y], i) => {
          let [X, Y] = points[i],
            mid = (X + x) / 2;
          d += ' C' + mid + ' ' + Y + ' ' + mid + ' ' + y + ' ' + x + ' ' + y;
        });
        return (
          '<defs><linearGradient id="' +
          id +
          '" x2="0" y2="1"><stop stop-color="' +
          c +
          '" stop-opacity=".2"/><stop offset="1" stop-color="' +
          c +
          '" stop-opacity=".01"/></linearGradient></defs><path fill="url(#' +
          id +
          ')" d="' +
          d +
          'V' +
          bottom +
          'H' +
          l +
          'Z"/><path d="' +
          d +
          '" fill="none" stroke="' +
          c +
          '" stroke-width="' +
          (mini ? 2 : 3) +
          '"/>' +
          (mini
            ? ''
            : points
                .map(
                  ([x, y], i) =>
                    '<circle cx="' +
                    x +
                    '" cy="' +
                    y +
                    '" r="4" fill="' +
                    c +
                    '" stroke="white" stroke-width="1.5"><title>' +
                    a[i] +
                    ' ' +
                    (j ? 'replies' : 'sent') +
                    '</title></circle>',
                )
                .join(''))
        );
      })
      .join('') +
    '</svg>'
  );
}
function overview() {
  let days = Array.from({ length: range }, (_, i) =>
      new Date(Date.now() - (range - i - 1) * 86400000).toDateString(),
    ),
    counts = (arr) =>
      days.map((d) => arr.filter((x) => new Date(x.at).toDateString() === d).length);
  let a = counts(sent),
    b = counts(received.filter((m) => m.intent !== 'Bounced')),
    sum = (v) => v.reduce((a, b) => a + b, 0),
    c = counts(received.filter((m) => m.intent === 'Interested'));
  let cards = [
    ['Emails sent', sum(a), 'Campaigns', a, '#6954df', 'In period'],
    ['Replies', sum(b), 'reply', b, '#15ac92', 'In period'],
    ['Interested', sum(c), 'Prospects', c, '#5487ee', 'Positive replies'],
    [
      'Open pipeline',
      money(sum(open.map((p) => p.value))),
      'dollar',
      null,
      '',
      open.length + ' open deals',
    ],
  ];
  let task = (name, info, n, icon, i, action) =>
    '<button class="task" data-do="' +
    action +
    '"><span class="tile c' +
    i +
    '">' +
    ic(icon) +
    '</span><div>' +
    name +
    '<small>' +
    info +
    '</small></div><b>' +
    n +
    '</b>' +
    ic('arrow', 14) +
    '</button>';
  return (
    head(
      'Overview',
      s.demo
        ? 'Sample workspace · Explore outreach with fictional contacts.'
        : s.live
          ? 'Live delivery · Only approved email is sent.'
          : 'Simulation · No email leaves your workspace.',
      '<select id="range" aria-label="Reporting period">' +
        [7, 14, 30]
          .map(
            (n) =>
              '<option value="' +
              n +
              '" ' +
              (range === n ? 'selected' : '') +
              '>Last ' +
              n +
              ' days</option>',
          )
          .join('') +
        '</select>' +
        btn('New campaign', 'campaign', 'primary', 'plus'),
    ) +
    clientGuide() +
    autoOverview() +
    dailyBrief() +
    (s.demo && !people.length
      ? '<section class="first"><h2>Start your first campaign</h2><p>Add contacts, write your offer and approve a test email in the outbox.</p><div class="actions">' +
        btn('Add a prospect', 'add', 'primary', 'plus') +
        btn('Import CSV', 'csv', '', 'upload') +
        '</div></section>'
      : '') +
    '<div class="stats">' +
    cards
      .map(
        ([k, v, icon, values, color, sub], i) =>
          '<div class="card"><div class="row"><span class="tile c' +
          i +
          '">' +
          ic(icon) +
          '</span>' +
          k +
          '</div><strong>' +
          v +
          '</strong><small>' +
          sub +
          '</small>' +
          (values ? graph([values], true, color) : '') +
          '</div>',
      )
      .join('') +
    '</div><div class="columns"><section><div class="row"><h2 class="push">Outreach activity</h2><small>Daily totals</small></div><div class="legend"><span><i></i>Emails sent</span><span><i class="green"></i>Replies</span></div>' +
    graph([a, b]) +
    '</section><section><h2>Next actions</h2>' +
    task('Orders','Delivery or payment due',orderGroups().Due.length,'Orders',1,'Orders') +
    task('Quotes','Trials and quotes to review',quoteCount(),'Quotes',2,'Quotes') +
    task('Repeat orders','Due today or overdue',(s.jobs||[]).filter(j=>j.stage==='Won' && j.reorder && j.reorder<=jobDay() && !by[j.pid]?.blocked).length,'Today',1,'Today') +
    task('Sales jobs', 'Due today or overdue', (s.jobs || []).filter(j=>j.due && j.due<=jobDay()).length, 'Today', 1, 'Today') +
    task('Review drafts', 'Waiting for approval', review.length, 'Outbox', 0, 'Outbox') +
    task('Check inbox', 'Incoming messages', received.length, 'Inbox', 1, 'Inbox') +
    task('Start outreach', 'Ready for a campaign', eligible.length, 'Prospects', 2, 'Prospects') +
    task('Follow up', 'Deals in progress', open.length, 'Pipeline', 3, 'Pipeline') +
    '</section></div><section><div class="row title"><h2 class="push">Recent replies</h2>' +
    btn('View inbox →', 'Inbox', 'link') +
    '</div>' +
    inbox(received.slice(0, 5)) +
    '</section>'
  );
}
function inbox(rows) {
  return table(
    ['Prospect', 'Message', 'Intent', 'Received'],
    rows.map((m) =>
      tr('thread', m.pid, [
        who(by[m.pid]),
        '<div class="cut">' + esc(m.body) + '</div>',
        pill(m.intent),
        date(m.at),
      ]),
    ),
  );
}
function contacts() {
  return table(
    ['Prospect', 'Contact', 'Fit', 'Stage', 'Deal value', ''],
    people.map((p) =>
      tr('person', p.id, [
        who(p),
        p.email ? esc(p.email) + '<small>' + esc(mcLabel(p)) + '</small>'+evSummary(p.email,p) : esc(p.phone),
        fitBadge(p),
        pill(
          p.blocked ? 'Suppressed' : p.companyStop && p.stage === 'New' ? 'Company hold' : p.stage,
        ),
        money(p.value),
        ic('arrow', 15),
      ]),
    ),
  );
}
const filter =
  '<input aria-label="Search list" id="filter" class="filter title" placeholder="Search this list…">';
const views = {
  Today: jobsView,
  Quotes: quotesView,
  Orders:ordersView,
  LeadFinder: finderView,
  Automation: automationView,
  EmailFinder: emailFinderView,
  EmailVerifier: verifierView,
  Calendar: calendarView,
  Reports: reports,
  Overview: overview,
  Prospects: () =>
    head(
      'Prospects',
      people.length + ' contacts · ' + eligible.length + ' ready for outreach',
      btn('Lead Finder','LeadFinder','','LeadFinder') +
        (people.length && !s.demo ? btn('Verify emails','evPeople','','EmailVerifier') : '') +
        (s.hunter ? btn('Find contacts', 'discover') : '') +
        (people.length ? btn('Export CSV', 'export') : '') +
        btn('Import CSV', 'csv', '', 'upload') +
        btn('Add prospect', 'add', 'primary', 'plus'),
    ) +
    '<section>' +
    filter +
    contacts() +
    '</section>',
  Campaigns: () =>
    head(
      'Campaigns',
      'Manage three-step email sequences and review results.',
      btn('New campaign', 'campaign', 'primary', 'plus'),
    ) +
    '<section>' +
    table(
      ['Campaign', 'People', 'Sent', 'Replies', 'Review', 'Status', ''],
      s.campaigns.map((c) => {
        let ms = s.mail.filter((m) => m.cid === c.id),
          num = (k) => ms.filter((m) => m.status === k).length;
        return tr('detail', c.id, [
          '<b>' + esc(c.name) + '</b>',
          new Set(ms.map((m) => m.pid)).size,
          num('Sent'),
          num('Received'),
          num('Review'),
          pill(
            c.paused
              ? 'Paused'
              : num('Review') + num('Scheduled') + num('Sending')
                ? 'Active'
                : num('Uncertain') + num('Failed')
                  ? 'Needs review'
                  : 'Complete',
          ),
          btn(c.paused ? 'Resume' : 'Pause', 'toggle', '', null, c.id),
        ]);
      }),
    ) +
    '</section>',
  Inbox: () =>
    head(
      'Inbox',
      'Review incoming replies and draft responses.',
      s.live || !people.some(p=>p.email) ? '' : btn('Simulate reply', 'reply', 'primary', 'plus'),
    ) +
    '<section>' +
    filter +
    inboxStatus() +
    deliveryBanner() +
    mentionPanel() + assistantPanel() +
    inbox(received) +
    '</section>'+whatsAppInbox(),
  Outbox: () =>
    head(
      'Outbox',
      review.length + ' drafts waiting for review.',
      btn(s.paused ? 'Resume sending' : 'Pause sending', 'pause'),
    ) +
    '<section><div class="actions title">' +
    filter +
    '<select aria-label="Filter by status" id="mailstatus"><option>All statuses</option>' +
    ['Review', 'Scheduled', 'Sending', 'Sent', 'Failed', 'Uncertain', 'Cancelled']
      .map((k) => '<option>' + k + '</option>')
      .join('') +
    '</select></div>' +
    (s.mailbox?.held ? inboxStatus() : '') +
    deliveryBanner() +
    mailTable(s.mail) +
    '</section>',
  Pipeline: () =>
    head(
      'Pipeline',
      money(open.reduce((v, p) => v + p.value, 0)) + ' across ' + open.length + ' open deals',
      btn('Update a prospect', 'Prospects'),
    ) +
    '<div class="board">' +
    stages
      .slice(1)
      .map((st) => {
        let ps = people.filter((p) => p.stage === st);
        return (
          '<div class="lane"><b>' +
          st +
          ' · ' +
          ps.length +
          '</b><p>' +
          money(ps.reduce((a, p) => a + p.value, 0)) +
          '</p>' +
          ps
            .map((p) =>
              btn(
                esc(p.name) +
                  '<small>' +
                  esc(p.company) +
                  '</small>' +
                  money(p.value) +
                  '<small>' +
                  esc(p.next || meetingLabel(p)) +
                  '</small>',
                'person',
                '',
                null,
                p.id,
              ),
            )
            .join('') +
          '</div>'
        );
      })
      .join('') +
    '</div>',
  Settings: () =>
    head(
      'Settings',
      'Workspace and delivery preferences.',
      (s.readiness ? btn('Launch checklist', 'launchChecklist') : '') + btn('Sign out', 'logout'),
    ) +
    connectorSettings() + enquirySettings() + pilotPanel() +
    (s.localKeySetup ? keyPanel() : '') +
    (s.readiness ? deliveryPanel() : '') +
    '<div class="settingsTop">' +
    connectionsPanel() +
    accountOptions() +
    '</div>' +
    (s.owner ? '<div class="extras">' + deliveryOptions() + profileOptions() + '</div>' : '') +
    '<div class="columns"><section><h2>Workspace</h2><div class="help">' +
    (s.live
      ? 'Live delivery enabled. Approved emails can reach real recipients.'
      : 'Simulation mode. Approved messages stay inside this workspace.') +
    '</div>' +
    (s.owner
      ? form(
          'settings',
          field('Workspace name', 'name', s.name) +
            area('Default offer', 'offer', s.offer, '') +
            field('Postal address for live email', 'address', s.address, 'text', '') +
            field('Daily sending limit', 'cap', s.cap, 'number', 'min="1" max="500" required') +
            submit('Save changes'),
        )
      : 'Owner access required') +
    '<p>Workspace ID</p><small>' +
    s.id +
    '</small></section><div><section><h2>Team</h2>' +
    s.members
      .map(
        (u) =>
          '<div class="row"><p class="cut push">' +
          esc(s.demo ? 'Alex Morgan' : u.email) +
          ' · ' +
          (u.owner ? 'Owner' : 'Member') +
          '</p>' +
          (!u.owner && s.owner ? btn('Remove', 'remove', 'link', null, u.email) : '') +
          '</div>',
      )
      .join('') +
    teamInvite() +
    (s.invite
      ? '<div class="bubble">Single use · expires in 24 hours<br>' + s.invite + '</div>'
      : '') +
    '</section><section><h2>' +
    (s.demo ? 'Sample' : s.trialActive ? 'Trial' : s.readOnly ? 'Read-only' : s.planName ? esc(s.planName) : s.pro ? 'Pro' : 'Free') +
    ' plan</h2>' +
    (s.trialActive ? '<p>Trial ends ' + esc(new Date(s.trialEndsAt).toLocaleString()) +
      '. No automatic charge. After expiry, subscribe to make changes. Viewing and export stay available.</p>' :
      s.readOnly ? '<p>Access expired. Subscribe to resume changes. Your records remain available for viewing and export.</p>' : '') +
    '<p>' +
    people.length +
    (s.readOnly ? '' : ' / ' + (s.pro ? 5000 : 100)) +
    ' contacts</p><p>AI drafting · ' +
    (s.ai ? 'Available' : 'Not configured') +
    '</p><p>Contact search · ' +
    (s.hunter ? 'Available' : 'Not configured') +
    '</p><p>Email · ' +
    (s.live ? 'Live' : 'Simulated') +
    '</p>' +
    (s.demo
      ? btn('Create account', 'newAccount', 'link')
      : s.manualPayment ? '<p>Starter &#8377;199 for 2 users &middot; Professional &#8377;499 for 5 users. Each payment covers 30 days, including the owner as a user.</p>' +
        (s.paidUntil ? '<p>Paid through ' + esc(new Date(s.paidUntil).toLocaleString()) + '. Renew the same plan while active.</p>' : '') +
        '<p>Current team: ' + s.members.length + ' users. Choose a plan that fits your team. If you have more than 5 users, contact support before paying.</p>' +
        '<p>Pay via UPI to <strong>' + esc(s.manualPayment.upi) + '</strong>. Check the payee before sending.</p>' +
        '<p>Email the plan, 12-digit transaction reference and workspace ID <strong>' + esc(s.id) +
        '</strong> to ' + esc(s.manualPayment.email) + '. Access starts after manual verification. Unused trial or paid days carry forward. Never share your PIN or OTP.</p>'
      : s.billing && s.owner
        ? btn(s.paid ? 'Manage subscription' : 'Upgrade to Pro', 'billing', 'link')
        : '<p>Billing unavailable</p>') +
    '</section></div></div>',
};
function mailTable(ms) {
  let order = ['Review', 'Scheduled', 'Sending', 'Failed', 'Uncertain', 'Sent', 'Cancelled'];
  return table(
    ['Recipient', 'Subject', 'Step', 'Status', 'Schedule / activity', ''],
    ms
      .filter((m) => m.status !== 'Received')
      .sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) || b.at - a.at)
      .map((m) =>
        tr('review', m.id, [
          who(by[m.pid]),
          '<div class="cut">' + esc(m.subject) + '</div>',
          m.step || 'Reply',
          pill(m.status) + (m.status === 'Sent' && !m.real ? ' · simulated' : ''),
          m.status === 'Scheduled' && m.step > 1
            ? 'Prior step + ' + (m.waitDays ?? (m.step === 2 ? 3 : 4)) + ' days'
            : date(m.status === 'Scheduled' ? m.due : m.at),
          ic('arrow', 15),
        ]),
      ),
  );
}
function modal(title, body) {
  dlg.className = body.includes('<table>') ? 'wide' : '';
  dlg.innerHTML =
    '<div class="row title"><h2 class="push">' +
    esc(title) +
    '</h2>' +
    btn('', 'close', 'ghost', 'close') +
    '</div>' +
    body;
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
  dlg.querySelector('input:not([type=checkbox])')?.focus();
}
const select = (title, key, items, v) =>
  '<label>' +
  title +
  '<select name="' +
  key +
  '">' +
  items
    .map(
      ([id, n]) =>
        '<option value="' + id + '" ' + (id === v ? 'selected' : '') + '>' + esc(n) + '</option>',
    )
    .join('') +
  '</select></label>';
async function go(a, id) {
  if(a.startsWith('bridge'))return bridgeAction(a,id);
  if(a.startsWith('auto'))return automationAction(a,id);
  if(a.startsWith('assist'))return assistantAction(a,id);
  if(a==='buyerHistory')return buyerHistory(id);
  if(a==='briefAll')return modal('Sales priorities',dailyBrief(true));
  if(a==='chooseJob')return chooseReplyJob(id);
  if(a==='replyJob')return startReplyJob(id);
  if (a.startsWith('qt')) return quoteAction(a,id);
  if (a.startsWith('pilot')) return pilotAction(a);
  if (a.startsWith('sales')) return salesActionUI(a,id);
  if(a==='orderEdit') return orderEdit(id);
  if(a==='orderFilter'){orderSpace=s.id;orderFilter=id;location.hash='Orders';render();return;}
  if (a.startsWith('job')) return jobAction(a,id);
  if (a.startsWith('mc')) return mcAction(a, id);
  if (a.startsWith('ev')) return verifierAction(a,id);
  if (a.startsWith('ef')) return emailFinderClick(a,id);
  if (a.startsWith('lead')) return finderClick(a,id);
  let p = by[id],
    m = s.mail?.find((m) => m.id === id);
  if (pages.includes(a)) {
    dlg.close();
    location.hash = a;
    render();
    return;
  }
  switch (a) {
    case 'deliveryOptions':
      return deliveryDialog(id);
    case 'editLocalKey':
      return openProviderDialog(id, false);
    case 'deleteLocalKey':
      return openProviderDialog(id, true);
    case 'launchChecklist':
      return launchChecklist();
    case 'recover':
      return recovery();
    case 'changePasswordDialog':
      return modal(
        'Change password',
        form(
          'changePassword',
          field('Current password', 'current', '', 'password') +
            field(
              'New password',
              'password',
              '',
              'password',
              'required minlength="10" maxlength="128"',
            ) +
            submit('Change password'),
        ),
      );
    case 'sendCode':
      return sendCode(id);
    case 'confirmAccepted':
    case 'confirmRejected': {
      const accepted=a==='confirmAccepted';
      if(confirm('Have you verified that the provider '+(accepted?'accepted':'rejected')+' this message? This records the outcome without sending email.'))
        return api('resolveReply',{id,outcome:accepted?'accepted':'rejected'});
      return;
    }
    case 'nativeConnect':
      return api('linkInbox',{kind:id,send:true});
    case 'nativeTest':
      if(confirm('Send one real setup email to '+s.mailbox.address+'?'))return api('nativeTest',{confirm:s.mailbox.address});
      return;
    case 'nativeEnable':
    case 'nativeDisable':
      if(confirm(a==='nativeEnable'?'I received the test. Enable live sending from '+s.mailbox.address+'? Sending stays paused until resumed.':'Disable live mailbox sending and return scheduled messages to review?'))
        return api('nativeMode',{enable:a==='nativeEnable',confirm:s.mailbox.address});
      return;
    case 'linkInbox':
      return api(a, { kind: id });
    case 'syncInbox':
    case 'unlinkInbox':
    case 'revokeBooking':
      return api(a, { id });
    case 'unlinkPrompt':
      return modal(
        'Disconnect mailbox?',
        '<p>Scheduled emails return to review. This clears the stored token and pauses delivery. Revoke access in your provider account separately.</p><br>' +
          btn('Disconnect', 'unlinkInbox', 'primary'),
      );
    case 'chooseInvite': {
      const options = people.filter(
        (x) => !x.meeting && !x.blocked && !['Won', 'Lost'].includes(x.stage),
      );
      return modal(
        'Choose a prospect',
        options.length
          ? filter +
              table(
                ['Name', 'Email'],
                options.map((x) => tr('book', x.id, [who(x), esc(x.email)])),
              )
          : btn('Add prospect', 'add'),
      );
    }
    case 'book':
      return bookDialog(id);
    case 'saveIcs':
      return exportMeeting(p.meetingAt || Date.parse(p.meeting), p.name);
    case 'copyLink': {
      const field = $('#booking-url');
      field.select();
      try {
        await navigator.clipboard.writeText(field.value);
        dlg.querySelector('[data-do=copyLink]').textContent = 'Copied';
      } catch {
        field.focus();
        field.select();
      }
      return;
    }
    case 'month':
      monthOffset = Number(id) ? monthOffset + Number(id) : 0;
      focusDate = '';
      return render();
    case 'day':
      focusDate = id === focusDate ? '' : id;
      return render();
    case 'menu':
      return setMobileMenu(true);
    case 'close':
      return dlg.close();
    case 'signup':
      location.hash = signup ? 'signin' : 'signup';
      return;
    case 'newAccount':
      await api('logout');
      location.hash = 'signup';
      return;
    case 'logout':
      signup = false;
      location.hash = '';
      return api(a);
    case 'toggle':
    case 'pause':
    case 'demo':
    case 'billing':
      return api(a, { id });
    case 'search':
      return modal('Find a prospect', filter + contacts());
    case 'discover':
      return modal(
        'Find contacts',
        s.hunter
          ? form(
              'discover',
              field('Company domain', 'domain', '', 'text', 'required placeholder="example.com"') +
                '<p>Import up to ten named contacts. Uses Hunter credits.</p><br>' +
                submit('Find and import'),
            )
          : '<p>Domain search requires a Hunter API key for this workspace. You can add prospects or import a CSV without a connection.</p><br>' +
              btn('Import CSV', 'csv'),
      );
    case 'verify':
    case 'suggest':
    case 'recall':
      return api(a, { id });
    case 'remove':
      return modal(
        'Remove team member?',
        form(
          'removeMember',
          '<p>' +
            esc(id) +
            ' will lose access and their team account will be removed. Shared contacts and conversations will remain.</p><input type="hidden" name="target" value="' +
            esc(id) +
            '"><br>' +
            submit('Remove member'),
        ),
      );
    case 'export': {
      const keys = [
        'name',
        'email',
        'company',
        'industry',
        'phone',
        'website',
        'businessAddress',
        'source',
        'role',
        'note',
        'stage',
        'value',
        'meeting',
        'next',
        'verdict',
        'blocked',
      ];
      const safeCell = (v) => {
        let value = String(v ?? '');
        if (/^\s*[=+\-@]/.test(value)) value = "'" + value;
        return '"' + value.replaceAll('"', '""') + '"';
      };
      const text = [
        keys.join(','),
        ...people.map((person) => keys.map((k) => safeCell(person[k])).join(',')),
      ].join('\r\n');
      const url = URL.createObjectURL(
        new Blob(['\uFEFF' + text], { type: 'text/csv;charset=utf-8' }),
      );
      const link = document.createElement('a');
      link.href = url;
      link.download = 'zustserve-contacts.csv';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      return;
    }
    case 'csv':
      return modal(
        'Import prospects',
        form(
          'csv',
          '<p>Include name, company and email or phone. Optional columns include note, source and role. Duplicate emails and repeated phone-only records are skipped.</p>' +
            field('Choose CSV', 'file', '', 'file', 'accept=".csv" required') +
            submit('Preview contacts'),
        ),
      );
    case 'add':
      return modal(
        'Add prospect',
        form(
          'import',
          field('Full name', 'name') +
            field('Email or enter phone below', 'email', '', 'email','') +
            field('Phone', 'phone','','tel','') +
            field('Company', 'company') +
            personDetails() +
            area('Personalized opening line', 'note', '', '') +
            submit('Add prospect'),
        ),
      );
    case 'person':
      return modal(
        p.name,
        form(
          'deal',
          '<p>' +
            esc(p.company) +
            ' · ' +
            esc(p.email || p.phone) +
            '</p>' + btn('Customer history','buyerHistory','','',p.id)+jobContact(p) + '<small>' +
            (p.role ? esc(p.role) + ' · ' : '') +
            (p.email ? esc(mcLabel(p)) : 'Phone only') +
            '</small>' +
            finderContact(p) +
            (p.email ? evSummary(p.email,p) : '') +
            (p.email && !p.blocked && !s.demo ? mcInvite(p.email) : '') +
            (p.email && !s.demo ? btn('Check email', 'evContact', 'link', 'EmailVerifier',id) : '') +
            (p.email && s.hunter ? btn('Verify with Hunter', 'verify', 'link', null, id) : '') +
            '<div class="help">Fit ' +
            fitBadge(p) +
            ' ' +
            esc(p.fit.tags.join(' · ') || 'Edit your target profile in Settings') +
            '</div>' +
            '<details class="options"><summary>Role, industry and time zone</summary>' +
            personDetails(p) +
            '</details>' +
            select(
              'Deal stage',
              'stage',
              stages.map((x) => [x, x]),
              p.stage,
            ) +
            field('Deal value (' + (s.pipelineCurrency || 'USD') + ')', 'value', p.value, 'number', 'min="0"') +
            field('Next step', 'next', p.next, 'text', '') +
            field(
              'Meeting time (30 minutes)',
              'meeting',
              p.meetingAt ? localInput(p.meetingAt) : p.meeting,
              'datetime-local',
              '',
            ) +
            (p.meeting
              ? btn('Download calendar file', 'saveIcs', 'link', null, id)
              : !p.blocked && !['Won', 'Lost'].includes(p.stage)
                ? btn(p.offered ? 'Edit booking link' : 'Offer times', 'book', 'link', null, id)
                : '') +
            area('Personalized opening line', 'note', p.note, '') +
            '<p>Moving beyond New cancels pending outreach. A meeting adds a 30-minute calendar entry.</p><br><div class="actions">' +
            submit('Save changes') +
            (p.email ? btn('Conversation', 'thread', '', null, id) : '') +
            (p.blocked ? pill('Opt out') : btn('Suppress', 'suppress', 'link', null, id)) +
            '</div>',
          id,
        ),
      );
    case 'suppress':
      return modal(
        'Suppress ' + p.name + '?',
        form(
          'block',
          '<p>This cancels pending messages and permanently blocks this address in this workspace.</p><br>' +
            submit('Confirm suppression'),
          id,
        ),
      );
    case 'campaign':
      return modal(
        'New campaign',
        eligible.length
          ? form(
              'campaign',
              field('Campaign name', 'name') +
                area('Your offer', 'offer', s.offer) +
                '<div class="row"><h3 class="push">Choose prospects</h3>' +
                btn('Select up to 100', 'chooseAll', 'link') +
                '</div><div class="list">' +
                [...eligible]
                  .sort((a, b) => b.fit.score - a.fit.score)
                  .map(
                    (p) =>
                      '<label><input type="checkbox" name="ids" value="' +
                      p.id +
                      '"' + (Array.isArray(id) && id.includes(p.id) ? ' checked' : '') + '>' +
                      esc(p.name + ' · ' + p.company + ' · Fit ' + p.fit.score) +
                      '</label>',
                  )
                  .join('') +
                '</div>' +
                (s.ai
                  ? '<label><input type="checkbox" name="ai">Use AI for first drafts (shares selected names, companies, opening lines and offer with provider)</label>'
                  : '') +
                '<details class="options"><summary>Customize the three steps</summary><p>Use {{first}}, {{company}}, {{opening}} and {{offer}}. Empty fields use the default templates. AI overrides the first message when selected.</p>' +
                field('Subject', 'subject', 'An idea for {{company}}') +
                area(
                  'First message',
                  'step1',
                  '',
                  'placeholder="Use your offer and personalized opening"',
                ) +
                field(
                  'Wait before follow-up (days)',
                  'delay2',
                  3,
                  'number',
                  'required min="1" max="90"',
                ) +
                area('Follow-up', 'step2', '', 'placeholder="Offer a relevant example"') +
                field(
                  'Wait before final note (days)',
                  'delay3',
                  4,
                  'number',
                  'required min="1" max="90"',
                ) +
                area('Final note', 'step3', '', 'placeholder="Close the conversation"') +
                '</details><div class="help">Each message needs approval. Follow-ups wait for the previous send and stop after a reply.</div>' +
                submit('Generate drafts'),
            )
          : '<p>Add new, uncontacted prospects to start a campaign.</p><br>' +
              btn('Add prospect', 'add', 'primary'),
      );
    case 'chooseAll': {
      let boxes = Array.from(dlg.querySelectorAll('input[name=ids]')),
        limit = dlg.querySelector('input[name=ai]')?.checked ? 10 : 100;
      let checked = boxes.slice(0, limit).every((x) => x.checked);
      boxes.forEach((x, i) => (x.checked = !checked && i < limit));
      dlg.querySelector('[data-do=chooseAll]').textContent = checked
        ? 'Select up to ' + limit
        : 'Clear selection';
      return;
    }
    case 'detail': {
      const rows = s.mail.filter((m) => m.cid === id);
      let addresses = new Set(rows.filter((m) => m.status === 'Sent').map((m) => m.pid));
      let replies = new Set(
        rows.filter((m) => m.status === 'Received' && addresses.has(m.pid)).map((m) => m.pid),
      );
      return modal(
        s.campaigns.find((c) => c.id === id).name,
        '<div class="help">' +
          addresses.size +
          ' contacted · ' +
          replies.size +
          ' replied · ' +
          (addresses.size ? Math.round((100 * replies.size) / addresses.size) : 0) +
          '% reply rate</div>' +
          mailTable(rows),
      );
    }
    case 'review':
      return modal(
        'Message for ' + by[m.pid].name,
        m.status === 'Review'
          ? form(
              'review',
              deliveryBanner()+deliveryReview(by[m.pid]) +
              (s.live && !by[m.pid].optIn ? '<p>Owner must record explicit sales email opt-in.</p>'+btn('View contact','person','link','',m.pid) : '') +
              field('Subject', 'subject', m.subject) +
                area('Message', 'body', m.body, 'required rows="8"') +
                field('Send no earlier than (optional)', 'due', '', 'datetime-local', '') +
                '<div class="help">' +
                (s.live
                  ? 'Live email to ' +
                    esc(by[m.pid].email) +
                    '. Postal address and opt-out text appended. Owner approval required.'
                  : 'Simulation only. No email will leave Zustserve.') +
                '</div><div class="actions"><button name="choice" value="Approve" class="primary" ' +
                (s.live && (!s.owner || !by[m.pid].optIn || !canApprove(by[m.pid])) ? 'disabled' : '') + '>Approve ' +
                (s.live ? 'live send' : 'simulation') +
                '</button><button name="choice" value="Save">Save draft</button><button name="choice" value="Reject" formnovalidate>Reject remaining</button></div>',
              id,
            )
          : pill(m.status) + '<p>'+esc(mailStatus(m))+'</p>'+
              '<h3>' +
              esc(m.subject) +
              '</h3><div class="bubble">' +
              esc(m.body) +
              '</div>' +
              (m.sender?'<p>From '+esc(m.sender)+' · To '+esc(m.recipient)+'</p>':'')+
              (m.status==='Uncertain'&&m.liveApproved&&m.step===0&&s.owner?
                '<div class="help">Check the provider first. Leave unresolved if the result is unclear.</div>'+
                btn('Confirmed accepted','confirmAccepted','','',m.id)+btn('Confirmed rejected','confirmRejected','','',m.id):'')+
              (m.status === 'Scheduled' ? btn('Return to review', 'recall', '', null, m.id) : '') +
              btn('View contact', 'person', '', null, m.pid),
      );
    case 'reply':
      return modal(
        'Simulate incoming reply',
        people.length
          ? form(
              'reply',
              select(
                'From',
                'pid',
                people.filter(p=>p.email).map((p) => [p.id, p.name + ' · ' + p.company]),
                id,
              ) +
                area('Reply', 'body') +
                submit('Record reply'),
            )
          : btn('Add prospect', 'add'),
      );
    case 'thread':
      return modal(
        p.name,
        btn('View contact', 'person', 'link', null, id) +
          btn('Customer history','buyerHistory','','',id)+replyJobButton(p)+mentionButton(id)+assistantDetail(id)+
          s.mail
            .filter((x) => x.pid === id && (['Received', 'Sent'].includes(x.status)||x.step===0))
            .sort((a, b) => a.at - b.at)
            .map(
              (x) =>
                '<div class="bubble ' +
                (x.status === 'Received' ? 'in' : '') +
                '"><small>' +
                esc(mailStatus(x)) +
                ' · ' +
                date(x.at) +
                '</small><br>' +
                esc(x.body) +
                '</div>',
            )
            .join('') +
          (p.blocked
            ? pill('Opt out')
            : !received.some((x) => x.pid === id)
              ? '<p>Replies can be drafted after an incoming message.</p>'
              : form(
                  'answer',
                  '<input type="hidden" name="parentId" value="'+esc(received.find(x=>x.pid===id).id)+'">'+deliveryBanner(p)+area('Write a response', 'body') +
                    (s.ai&&!s.salesQueue?.some(x=>x.pid===id&&x.review)
                      ? btn('Suggest with AI', 'suggest', 'link', null, id) +
                        '<p>Shares the latest six messages and offer with the model provider.</p><br>'
                      : '') +
                    submit('Queue for review'),
                  id,
                )) +
          (!s.live ? btn('Simulate reply', 'reply', 'link', null, id) : ''),
      );
  }
}
function meetingLabel(person) {
  const time = person.meetingAt || Date.parse(person.meeting);
  return Number.isFinite(time) ? date(time) : '';
}

function setMobileMenu(open) {
  const nav = $('#workspace-nav');
  if (!nav) return;
  nav.classList.toggle('open', open);
  $('main').inert = open;
  $('.menu-shade').hidden = !open;
  const trigger = $('[data-do=menu]');
  trigger.setAttribute('aria-expanded', String(open));
  if (open) nav.querySelector('a').focus();
  else trigger.focus();
}

matchMedia('(max-width: 780px)').addEventListener('change', () => {
  if ($('#workspace-nav.open')) setMobileMenu(false);
});

document.addEventListener('click', (e) => {
  if (e.target.closest('.menu-shade, #workspace-nav.open a')) setMobileMenu(false);
  let b = e.target.closest('[data-do]');
  if (b) {
    if (b.tagName === 'BUTTON') b.disabled = true;
    Promise.resolve()
      .then(() => go(b.dataset.do, b.dataset.id))
      .catch(fail)
      .finally(() => {
        if (b.tagName === 'BUTTON' && !b.dataset.cooldown) b.disabled = false;
      });
    return;
  }
});
document.addEventListener('submit', async (e) => {
  e.preventDefault();
  let f = e.target,
    d = new FormData(f),
    a = f.dataset.form,
    obj = Object.fromEntries(d);
  if (f.dataset.id) obj.id = f.dataset.id;
  if (a==='requestDeletion') f.elements.current.value='';
  if (a?.startsWith('mailbox')) return mcSubmit(f, d).catch(fail);
  if (a==='evVerify' || a==='evDelete') return verifierSubmit(f,d).catch(fail);
  if (a?.startsWith('ef')) return emailFinderSubmit(f,obj,d,e.submitter).catch(fail);
  if (a?.startsWith('lead')) return finderSubmit(f, obj).catch(fail);
  if(a==='linkReply' && !jobRevisionMatches(f))return toast('Workspace changed. Reopen the reply.');
  if(a==='updateOrder' && !jobRevisionMatches(f)) return toast('Workspace changed. Reopen the order.');
  if(a==='saveJob') jobFilter=['Won','Lost'].includes(obj.stage)?'Closed':'Open';
  if(a==='saveJob' && !jobRevisionMatches(f)) return toast('This job changed. Reopen it before saving.');
  if (a === 'deliverySettings') {
    obj.workspace = s.id;
    obj.confirm = d.has('confirm');
    if (f.elements.secret) f.elements.secret.value = '';
  }
  if (a === 'saveLocalKey') {
    obj.workspace = s.id;
    obj.remove = obj.remove === 'yes';
    if (f.elements.secret) f.elements.secret.value = '';
  }
  if (a === 'deal') obj.meetingAt = obj.meeting ? new Date(obj.meeting).getTime() : null;
  if (a === 'bookingLink')
    obj.slots = d
      .getAll('slot')
      .filter(Boolean)
      .map((v) => new Date(v).getTime());
  if (a === 'campaign') obj.ids = d.getAll('ids');
  if (a === 'review') {
    obj.delivery = s.live ? 'live' : 'simulation';
    obj.choice = e.submitter?.value || 'Save';
    obj.due = obj.due ? new Date(obj.due).getTime() : 0;
  }
  if (a === 'reply') obj.id = obj.pid;
  if (a === 'csv') {
    try { return await previewContacts(await obj.file.text()); } catch(err){ return fail(err); }
  }
  f.querySelectorAll('button').forEach((x) => (x.disabled = true));
  try {
    await api(a, obj);
  } catch (err) {
    fail(err);
  } finally {
    f.querySelectorAll('button').forEach((x) => (x.disabled = false));
  }
});
function filterList(e) {
  let scope = e.target.closest('dialog,section'),
    status = scope.querySelector('#mailstatus')?.value || 'All statuses';
  let q = scope.querySelector('#filter').value.toLowerCase();
  scope
    .querySelectorAll('tbody tr')
    .forEach(
      (row) =>
        (row.hidden =
          !row.textContent.toLowerCase().includes(q) ||
          (status !== 'All statuses' && row.querySelector('.pill')?.textContent !== status)),
    );
}
document.addEventListener('input', (e) => {
  if (e.target.id === 'filter') filterList(e);
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'range') {
    range = +e.target.value;
    render();
  } else if (e.target.id === 'mailstatus') filterList(e);
});
document.addEventListener('keydown', (e) => {
  const nav = $('#workspace-nav.open');
  if (nav && !dlg.open) {
    if (e.key === 'Escape') setMobileMenu(false);
    if (e.key === 'Tab') {
      const items = nav.querySelectorAll('a[href],button:enabled');
      const first = items[0], last = items[items.length - 1];
      if (e.target === (e.shiftKey ? first : last)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
    }
  }
  if (e.key === 'Enter' && e.target.matches('tr[data-do]')) e.target.click();
});
dlg.addEventListener('close', () => {
  if (!dlg.open && dlg.querySelector('[data-key-once],form[data-form=saveLocalKey],form[data-form=deliverySettings]')) dlg.replaceChildren();
});
window.onhashchange = () => {
  dlg.close();
  render();
  if (!(!s.auth && productHome && landingHashes.has(location.hash))) window.scrollTo(0, 0);
};
if (location.hash.startsWith('#book-')) bookingPage();
else
  api('state')
    .then(() => {
      if (!s.auth && location.hash === '#demo') return api('demo');
    })
    .catch(fail);
setInterval(async () => {
  if (
    !s.auth ||
    location.hash.startsWith('#book-') ||
    dlg.open ||
    document.hidden ||
    $('#workspace-nav.open') ||
    page === 'Settings' ||
    (page === 'EmailVerifier' && verifierEditing()) ||
    (page === 'EmailFinder' && emailFinderEditing()) ||
    (page === 'LeadFinder' && finderEditing()) ||
    $('#filter')?.value ||
    ($('#mailstatus') && $('#mailstatus').value !== 'All statuses')
  )
    return;
  try {
    let x = await (
      await fetch('/api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{"action":"state"}',
      })
    ).json();
    if (!x.error && (!x.auth || x.context!==s.context)) {location.reload();return;}
    if (!dlg.open && !x.error && !(page==='EmailVerifier' && verifierEditing()) && !(page==='EmailFinder' && emailFinderEditing()) && !(page === 'LeadFinder' && finderEditing()) && page !== 'Settings' && (s.rev !== x.rev || s.id !== x.id)) {
      s = x;
      render();
    }
  } catch {}
}, 15000);
