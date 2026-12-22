let ev = {};
function resetVerifier() {
  ev = {};
}
function verifierEditing() {
  return ev.busy || ev.dirty || document.activeElement?.closest('.ev');
}
function evSession() {
  if (ev.workspace !== s.id)
    ev = {
      workspace: s.id,
      mode: 'text',
      picked: new Set(),
      filter: 'all',
      text: '',
      search: '',
      report: '',
      busy: false,
    };
  return ev;
}
const evDate = (t) =>
  new Date(t).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
const evLabels = {
  text: 'Email list',
  prospects: 'Prospects',
  finder: 'Email Finder',
  leads: 'Lead Finder',
  csv: 'CSV import',
};
const evReport = () => s.verifications?.find((r) => r.id === ev.report) || s.verifications?.[0];
const evTint = (status) =>
  status === 'Routable'
    ? 'pass'
    : ['Invalid', 'Suppressed'].includes(status)
      ? 'stop'
      : status === 'Unknown'
        ? 'unknown'
        : 'review';
function evSummary(email, p) {
  if (!email || !s.auth) return '';
  let record = p?.domainCheck,
    at = record?.at || 0;
  for (const report of s.verifications || []) {
    if (report.at <= at) break;
    const row = report.results.find((r) => r.email === email.toLowerCase());
    if (row) {
      record = row;
      at = report.at;
      break;
    }
  }
  if (!record) return !p && mcProof(email) ? '<small class="ev-mini ev-pass">Mailbox confirmed</small>' : '';
  const status = p?.blocked ? 'Suppressed' : record.status;
  return `<small class="ev-mini ev-${evTint(status)}" title="${esc((status === 'Suppressed' ? 'Suppressed in this workspace.' : record.reason) + ' · ' + evDate(at))}">${esc(status)} · ${esc(evDate(at))}</small>`;
}
function evSourceRows() {
  if (ev.mode === 'prospects')
    return people.filter(p=>p.email).map((p) => ({
      id: p.id,
      email: p.email,
      label: p.company,
      check: p.domainCheck,
      blocked: p.blocked,
    }));
  if (ev.mode === 'leads')
    return (s.finder?.rows || [])
      .filter((r) => r.email)
      .map((r) => ({ id: r.id, email: r.email, label: r.company }));
  const report = s.emailFinds?.find((h) => h.id === ev.finder);
  return (report?.sites || []).flatMap((site) =>
    site.matches.map((m) => ({
      id: m.id,
      email: m.email,
      label: site.company || site.website || 'Pasted text',
    })),
  );
}
function evChoices() {
  const input = evSourceRows(),
    q = ev.search.toLowerCase();
  const shown = input
    .filter((r) => !q || (r.email + ' ' + r.label).toLowerCase().includes(q))
    .slice(0, 100);
  return `<div class="ev-choices">${
    shown
      .map(
        (r) => `<label>
   <input type="checkbox" name="ids" value="${esc(r.id)}" ${ev.picked.has(r.id) ? 'checked' : ''}>
   <span>${esc(r.email)}<small>${esc(r.label)}</small></span>${r.check ? evSummary(r.email, { domainCheck: r.check, blocked: r.blocked }) : ''}
   </label>`,
      )
      .join('') || '<p>No matching addresses.</p>'
  }</div>${input.length > 100 ? '<small>Showing up to 100 matches. Use the filter to narrow the list.</small>' : ''}`;
}
function evInput() {
  if (ev.mode === 'text')
    return `<div class="ev-caption"><label for="evText">Email addresses</label>${btn('Try an example', 'evSample', 'link')}</div>
 <textarea id="evText" spellcheck="false" name="text" maxlength="20000" required placeholder="Paste one or more addresses, separated by commas or new lines">${esc(ev.text)}</textarea>`;
  if (ev.mode === 'csv')
    return `<label class="ev-upload">Business contacts CSV<input type="file" required name="csv" accept=".csv,text/csv"></label>
 <small>Choose a file up to 200 KB with an email, emails or email address column. Other columns are ignored.</small>`;
  if (!evSourceRows().length)
    return '<div class="ev-placeholder">No addresses here yet. Choose another source.</div>';
  return `<div class="ev-toolbar"><input type="search" id="evSearch" placeholder="Filter by company or email" aria-label="Filter addresses" value="${esc(ev.search)}">
 <span id="evCount">${ev.picked.size} selected</span>${btn('Select up to 50', 'evSelect', 'link')}${btn('Clear', 'evNone', 'link')}</div>
 <div id="evChoices">${evChoices()}</div>`;
}
function evPanel() {
  const tab = (key, label, icon) =>
    `<button type="button" data-do="evTab" data-id="${key}" aria-pressed="${ev.mode === key}">${ic(icon, 16)}${label}</button>`;
  return `<section class="ev-panel"><div class="ev-tabs">
 ${tab('text', 'Enter emails', 'EmailFinder')}${tab('prospects', 'Prospects', 'Prospects')}${tab('csv', 'Upload CSV', 'upload')}
 ${s.emailFinds?.length ? tab('finder', 'Email Finder', 'search') : ''}${s.finder?.rows?.some((r) => r.email) ? tab('leads', 'Lead Finder', 'LeadFinder') : ''}
 </div>
 <form data-form="evVerify">${evInput()}
 <div class="ev-foot"><small>Up to 50 addresses. DNS checks use domain names only. No email is sent.</small>
 <button class="primary" ${ev.busy ? 'disabled' : ''}>${ic('EmailVerifier', 17)} Verify emails</button></div>
 <div id="evMsg" role="status">${ev.busy ? 'Checking mail routes…' : ''}</div></form></section>`;
}
function evIntro() {
  return `<section class="ev-intro">
 <div class="ev-mark">${ic('EmailVerifier', 34)}</div><h2>What gets checked?</h2>
 <p>Catch problems before adding contacts to a campaign.</p>
 <div class="ev-three">
 <div>${ic('EmailFinder', 20)}<b>Address format</b><p>Flags common mistakes and groups duplicate addresses.</p></div>
 <div>${ic('globe', 20)}<b>Mail routing</b><p>Checks domain records and looks for a published mail server.</p></div>
 <div>${ic('EmailVerifier', 20)}<b>Contact risks</b><p>Flags disposable domains, automated senders and suppressed contacts.</p></div>
 </div></section>`;
}
function evStatus(r) {
  if (r.prospect && by[r.prospect]?.blocked) return 'Suppressed';
  return r.status;
}
function evFiltered() {
  return evReport().results.filter((r) => ev.filter === 'all' || evStatus(r) === ev.filter);
}
function evTable() {
  const rows = evFiltered();
  return `<div class="ev-table"><div class="ev-line ev-head"><span>Address</span><span>Result</span><span>Evidence</span><span>Reason</span></div>
 ${
   rows
     .map((r) => {
       const status = evStatus(r),
         score = status === 'Suppressed' ? 0 : r.score;
       const notes = [
         r.copies > 1 ? r.copies + ' entries' : '',
         r.role ? 'Possible shared inbox' : '',
         r.prospect ? 'In Prospects' : '',
       ].filter(Boolean);
       const reason =
         status === 'Suppressed'
           ? 'Suppressed in this workspace. Excluded from exports.'
           : r.reason;
       return `<div class="ev-line"><div class="ev-mail"><strong>${esc(r.email)}</strong><small>${esc(notes.join(' · '))}</small></div>
    <div><span class="ev-pill ev-${evTint(status)}">${status}</span></div>
    <div class="ev-score">${score == null ? '—' : `<b>${score}</b><small> / 100</small><div><i class="ev-${evTint(status)}" style="width:${score}%"></i></div>`}</div>
    <div class="ev-why">${esc(mcProof(r.email) && status==='Routable' ? 'Published mail route found.' : reason)}${status==='Routable'?mcInvite(r.email):''}${r.prospect && by[r.prospect] ? btn('View contact', 'person', 'link', '', r.prospect) : ''}</div></div>`;
     })
     .join('') || '<div class="empty">No matches for this filter.</div>'
 }</div>`;
}
function evResults() {
  const r = evReport();
  if (!r) return evIntro();
  const num = (status) => r.results.filter((x) => evStatus(x) === status).length;
  const counters = [
    ['all', 'All', r.results.length],
    ...['Routable', 'Review', 'Disposable', 'Invalid', 'Unknown', 'Suppressed']
      .map((k) => [k, k, num(k)])
      .filter((x) => x[2]),
  ];
  if (!counters.some(([id]) => id === ev.filter)) ev.filter = 'all';
  const dup = r.total - r.results.length;
  return `<section class="ev-results"><div class="ev-caption"><div><h2>Verification results</h2>
 <p>${r.total} submitted · ${r.results.length} unique · ${dup} duplicate${dup === 1 ? '' : 's'}</p></div>
 <div class="actions"><select id="evHistory" aria-label="Saved verification reports">${s.verifications.map((h) => `<option value="${h.id}" ${h.id === r.id ? 'selected' : ''}>${evLabels[h.source]} · ${esc(evDate(h.at))}</option>`).join('')}</select>
 ${btn('Export CSV', 'evExport', '', 'evDownload')}${s.owner ? btn('Remove', 'evRemove', 'link') : ''}</div></div>
 <div class="ev-filters">${counters.map(([value, label, n]) => `<button type="button" data-do="evFilter" data-id="${value}" aria-pressed="${value === ev.filter}">${label} <b>${n}</b></button>`).join('')}</div>
 ${evTable()}
 <details class="ev-explain"><summary>How to read the evidence score</summary><p>These points summarize available evidence. They do not predict delivery. An unusable or suppressed address scores 0. A disposable or automated address scores 20. A domain with only an address fallback scores 50. A domain with an MX record and a public mail server address scores 80. The maximum is 80 because this check cannot confirm an individual mailbox. Inconclusive checks have no score.</p></details>
 <small>Last three reports shared with your workspace. Saved prospect checks are separate from Hunter verification.</small></section>`;
}
function verifierView() {
  evSession();
  return (
    head(
      'Email Verifier',
      'Check addresses and mail routing without an API key.',
      btn('Email Finder', 'EmailFinder', '', 'EmailFinder'),
    ) +
    mcTabs() + (ev.proofs && !s.demo ? mcList() : `<div class="ev">
 <div class="ev-note">${ic('EmailVerifier', 19)}<span><b>Routable</b> means the domain has a mail route. Use Mailbox confirmation to check an individual address by signed reply.</span></div>
 ${s.demo ? '<section><p>Create a regular workspace to run checks. The sample workspace keeps external lookups off.</p></section>' : evPanel()}
 <div id="evReport">${evResults()}</div></div>`)
  );
}
function evRender() {
  if (page === 'EmailVerifier') $('article').innerHTML = verifierView();
}
function evSwitch(mode, ids = [], finder) {
  evSession();
  ev.proofs = false;
  ev.mode = mode;
  ev.filter = 'all';
  ev.search = '';
  ev.picked = new Set(ids);
  ev.finder = finder || s.emailFinds?.[0]?.id;
  ev.dirty = true;
}
async function evExport() {
  const id = evReport().id,
    workspace = s.id,
    filter = ev.filter;
  // Re-read opt-outs even while editing a draft pauses automatic refresh.
  const latest = await postData('state', {});
  if (!latest.auth || latest.id !== workspace || s.id !== workspace)
    throw Error('Sign in to the same workspace and try again.');
  if (latest.rev > s.rev && page === 'EmailVerifier' && !dlg.open && !ev.busy) {
    const file = $('.ev-upload input');
    s = latest;
    render();
    if (file) $('.ev-upload input')?.replaceWith(file);
  }
  const report = latest.verifications?.find((r) => r.id === id);
  if (!report) throw Error('Report no longer available. Refresh to see recent checks.');
  const rows = report.results.filter(
    (r) => r.status !== 'Suppressed' && (filter === 'all' || filter === r.status),
  );
  if (!rows.length)
    throw Error('No exportable results in this view. Suppressed addresses are excluded.');
  const fields = [
    [
      'email',
      'status',
      'domain_score',
      'mail_route',
      'reason',
      'copies',
      'shared_inbox',
      'disposable',
      'signed_reply_confirmed_at',
      'checked_at',
    ],
    ...rows.map((r) => [
      r.email,
      r.status,
      r.score,
      r.route,
        mcProof(r.email, latest) && r.status==='Routable' ? 'Published mail route found.' : r.reason,
        r.copies,
      r.role,
      r.disposable,
      mcProof(r.email, latest) ? new Date(mcProof(r.email, latest).confirmed).toISOString() : '',
      new Date(report.at).toISOString(),
    ]),
  ];
  const encode = (value) => {
    const v = String(value ?? '');
    return '"' + (/^\s*[=+\-@]/.test(v) ? "'" : '') + v.replaceAll('"', '""') + '"';
  };
  const url = URL.createObjectURL(
    new Blob(['\uFEFF' + fields.map((row) => row.map(encode).join(',')).join('\r\n')], {
      type: 'text/csv;charset=utf-8',
    }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = 'relaydesk-email-checks.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}

function evSelection() {
  $('#evCount').textContent = ev.picked.size + ' selected';
  $('#evChoices').innerHTML = evChoices();
  ev.dirty = true;
}
async function verifierAction(a, id) {
  evSession();
  if (ev.busy) return toast('A check is already running.');
  if (['evPeople', 'evContact', 'evFinder', 'evMatch', 'evLeads'].includes(a)) {
    if (a === 'evPeople' || a === 'evContact') evSwitch('prospects', id ? [id] : []);
    else if (a === 'evLeads') {
      evSwitch(
        'leads',
        s.finder.rows.filter((r) => r.email && lf.checked.has(r.id)).map((r) => r.id),
      );
    } else {
      const group = efReport();
      evSwitch(
        'finder',
        a === 'evMatch' ? [id] : group.sites.flatMap((site) => site.matches.map((m) => m.id)),
        group.id,
      );
    }
    const trimmed = ev.picked.size > 50;
    if (trimmed) ev.picked = new Set([...ev.picked].slice(0, 50));
    await go('EmailVerifier');
    if (trimmed) toast('Selected the first 50 addresses. Check the rest in another batch.');
    return;
  }
  if (a === 'evTab') {
    if (ev.mode !== id) {
      evSwitch(id);
      evRender();
    }
    return;
  }
  if (a === 'evSample') {
    const value =
      'info@iana.org\nsales@example.com\nperson@mailinator.com\nmissing-address\nINFO@IANA.ORG';
    const box = $('#evText');
    if (box.value.trim()) box.value += '\n' + value;
    else box.value = value;
    ev.text = box.value;
    ev.dirty = true;
    box.focus();
    return;
  }
  if (a === 'evSelect' || a === 'evNone') {
    if (a === 'evNone') ev.picked.clear();
    else
      for (const input of document.querySelectorAll('.ev-choices input[name=ids]')) {
        if (ev.picked.size >= 50) break;
        ev.picked.add(input.value);
      }
    evSelection();
    return;
  }
  if (a === 'evFilter') {
    ev.filter = id;
    $('#evReport').innerHTML = evResults();
    return;
  }
  if (a === 'evExport') return evExport();
  if (a === 'evRemove')
    return modal(
      'Remove report?',
      form(
        'evDelete',
        '<p>This removes the report for everyone in this workspace. The latest checks saved on prospects will remain.</p><br>' +
          submit('Remove report'),
        evReport().id,
      ),
    );
}
document.addEventListener('input', (event) => {
  const t = event.target;
  if (t.id === 'evText') {
    ev.text = t.value;
    ev.dirty = true;
  }
  if (t.id === 'evSearch') {
    ev.search = t.value;
    evSelection();
  }
});
document.addEventListener('change', (event) => {
  const t = event.target;
  if (t.id === 'evHistory') {
    ev.report = t.value;
    ev.filter = 'all';
    $('#evReport').innerHTML = evResults();
  } else if (t.matches('.ev-choices input[name=ids]')) {
    if (t.checked && ev.picked.size >= 50) {
      t.checked = false;
      return toast('Select up to 50 addresses at a time.');
    }
    if (t.checked) ev.picked.add(t.value);
    else ev.picked.delete(t.value);
    $('#evCount').textContent = ev.picked.size + ' selected';
    ev.dirty = true;
  } else if (t.matches('.ev-upload input')) ev.dirty = true;
});
async function verifierSubmit(f, d) {
  const state = evSession();
  if (state.busy) return;
  const remove = f.dataset.form === 'evDelete';
  const b = { workspace: s.id, rev: s.rev };
  const message = remove ? f.querySelector('.err') : $('#evMsg');
  const panel = remove ? f : f.closest('.ev-panel');
  state.busy = true;
  const controls = panel.querySelectorAll('button,input,textarea');
  controls.forEach((el) => (el.disabled = true));
  message.textContent = remove ? 'Removing report…' : 'Checking mail routes…';
  try {
    if (remove) b.report = f.dataset.id;
    else {
      b.source = state.mode;
      if (b.source === 'text') b.text = d.get('text');
      else if (b.source === 'csv') {
        const file = d.get('csv');
        if (!file?.size || file.size > 200000) throw Error('Select a nonempty CSV up to 200 KB.');
        b.csv = await file.text();
      } else {
        if (!state.picked.size) throw Error('Choose at least one address.');
        b.ids = [...state.picked];
        if (b.source === 'finder') b.report = state.finder;
      }
    }
    if (state !== ev || s.id !== b.workspace) return;
    const response = await postData(remove ? 'removeVerification' : 'verifyBatch', b);
    if (state !== ev || s.id !== b.workspace) return;
    if (response.auth === false) return await api('state');
    state.report = response.report || '';
    state.filter = 'all';
    state.busy = false;
    if (!remove) {
      if (b.source === 'text') state.text = '';
      state.picked.clear();
      state.search = '';
      state.dirty = !!state.text;
    }
    await api('state');
    if (state !== ev || s.id !== b.workspace) return;
    toast(remove ? 'Report removed.' : 'Email checks complete.');
    if (!remove && page === 'EmailVerifier') $('#evReport')?.scrollIntoView({ block: 'nearest' });
  } catch (error) {
    if (state !== ev || s.id !== b.workspace) return;
    if (error.message.startsWith('Workspace changed')) {
      state.busy = false;
      await api('state');
      toast('Workspace refreshed. Review your selection and try again.');
    } else if (message.isConnected) message.textContent = error.message;
    else throw error;
  } finally {
    state.busy = false;
    controls.forEach((el) => (el.disabled = false));
    if (
      page === 'EmailVerifier' &&
      state === ev &&
      !message.isConnected &&
      $('#evMsg')?.textContent === 'Checking mail routes…'
    )
      evRender();
  }
}
