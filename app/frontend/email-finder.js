let ef = {};
function clearEmailFinder() {
  ef = {};
}
function emailFinderEditing() {
  return ef.busy || ef.dirty || document.activeElement?.closest('.ef');
}
function efState() {
  if (ef.workspace !== s.id)
    ef = {
      workspace: s.id,
      mode: s.leadResearchEnabled ? 'site' : 'text',
      picked: new Set(),
      fields: {},
      report: '',
      busy: false,
    };
  return ef;
}
function efReport() {
  return s.emailFinds?.find((h) => h.id === ef.report) || s.emailFinds?.[0];
}
function efSource(url, label) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:')
      return `<a class="ef-link" rel="noopener noreferrer" target="_blank" href="${esc(parsed.href)}" title="${esc(parsed.href)}">${esc(label || parsed.hostname + parsed.pathname)} ${ic('outside', 13)}</a>`;
  } catch {}
  return '';
}
function emailEvidence(src) {
  return `<div class="ef-proof">Found via ${esc(src.method.toLowerCase())}${src.url ? ' · ' + efSource(src.url, 'Source page') : ''}</div>`;
}
function efSites() {
  return (s.finder?.rows || []).filter((r) => r.website);
}
const efFields = () => `<div class="ef-fields">
 ${field('Company <small>Optional</small>', 'company', ef.fields.company, 'text', 'maxlength="160" placeholder="Company name"')}
 ${field('Contact name <small>Optional</small>', 'contact', ef.fields.contact, 'text', 'maxlength="100" placeholder="Show possible name matches first"')}</div>`;
function efSearch() {
  const mode = ef.mode;
  let content = '',
    caption = '';
  if (mode === 'site') {
    content =
      field(
        'Company website',
        'website',
        ef.fields.website,
        'text',
        'required maxlength="500" placeholder="example.org or a contact page URL" autocomplete="url"',
      ) + efFields();
    caption = 'Checks this page and up to three linked pages. Results are shared with your team.';
  } else if (mode === 'list') {
    const rows = efSites();
    if (!rows.length)
      return `<div class="ef-none"><p>Add a business with a website in Lead Finder to search its pages here.</p>${btn('Open Lead Finder', 'LeadFinder', 'link', 'LeadFinder')}</div>`;
    content = `<div class="ef-select-head"><b>Select up to 6 websites</b>${btn('Select missing emails', 'efMissing', 'link')}</div><div class="ef-sites">${rows
      .map(
        (r) => `<label>
  <input type="checkbox" name="ids" value="${r.id}" ${ef.picked.has(r.id) ? 'checked' : ''}>
  <span>${esc(r.company)}<small>${esc(new URL(r.website).hostname)}</small></span><small>${esc(r.email || 'Missing email')}</small></label>`,
      )
      .join('')}</div>`;
    caption = 'Review found addresses before updating any business.';
  } else {
    content =
      area(
        'Public contact text',
        'text',
        ef.fields.text,
        'required maxlength="50000" placeholder="Paste a public contact section, business bio or directory entry…"',
      ) + efFields();
    caption = 'Your team can see the results. The original text is discarded.';
  }
  return `<form data-form="efSearch" class="ef-search">${content}
 <div class="ef-foot"><small>${caption}</small><button class="primary">${ic('search', 16)} Find emails</button></div>
 <div id="efMessage" role="status"></div></form>`;
}
function efEmpty() {
  return `<section class="ef-empty">
 <svg viewBox="0 0 224 124" width="204" aria-hidden="true">
  <ellipse cx="108" cy="65" rx="81" ry="52" fill="#f1efff"/>
  <circle cx="30" cy="42" r="5" fill="#92d7c9"/><circle cx="196" cy="78" r="4" fill="#b8aff5"/>
  <g transform="translate(52 34) rotate(-8 51 33)" stroke-width="2.3" stroke-linejoin="round">
  <rect width="104" height="67" rx="8" fill="#e2ddff" stroke="#8778e7"/>
  <path d="m3 63 39-32 19 0 40 32" stroke="#ac9ff1" fill="#eeeaff"/>
  <path d="M2 5q0-5 9-5h84q7 0 7 5L57 39q-6 4-11 0Z" fill="white" stroke="#8778e7"/>
  </g>
  <path d="m163 87 18 18" stroke="#5b4cc9" stroke-width="10" stroke-linecap="round"/>
  <circle cx="147" cy="71" r="24" stroke="#6350d8" stroke-width="6" fill="white"/>
  <path d="m137 71 7 7 14-15" fill="none" stroke="#199c80" stroke-linecap="round" stroke-linejoin="round" stroke-width="4"/>
  <path d="M174 12v16m-8-8h16M25 77v12m-6-6h12" fill="none" stroke="#aa9cea" stroke-linecap="round" stroke-width="3"/>
 </svg><h2>Find a published contact address</h2><p>See where an address appeared, check for duplicates and choose which contacts to save.</p>
 ${btn('Try sample text', 'efSample', 'link', 'EmailFinder')}</section>`;
}
function efStatus(m) {
  const person = people.find((p) => p.email === m.email);
  return person?.blocked ? 'Suppressed' : person ? 'In Prospects' : 'Unverified';
}
function efPair(id) {
  for (const site of efReport()?.sites || []) {
    const m = site.matches.find((r) => r.id === id);
    if (m) return { site, m };
  }
  throw Error('Refresh your search to view this result.');
}
function efLead(site) {
  return (
    site.leadId &&
    s.finder?.rows.find(
      (r) => r.id === site.leadId && r.company === site.company && r.website === site.website,
    )
  );
}
function efSources(site, m) {
  return m.sources
    .map((source) => {
      const url = site.pages[source.page];
      return url
        ? efSource(url, new URL(url).pathname === '/' ? 'Home page' : decodePath(url))
        : '<small>Pasted text</small>';
    })
    .join(' ');
}
function decodePath(url) {
  const path = new URL(url).pathname;
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}
function efRow(site, m) {
  const status = efStatus(m);
  const used = efLead(site)?.email === m.email;
  return `<div class="ef-result">
  <div class="ef-address"><div><strong>${esc(m.email)}</strong><button type="button" class="ghost" data-id="${m.id}" data-do="efCopy" aria-label="Copy email" title="Copy email">${ic('copy', 15)}</button></div>
  <div class="ef-labels">${m.nameMatch ? '' : '<span>' + esc(m.kind) + '</span>'}${m.onDomain === true ? '<small>Same domain</small>' : m.onDomain === false ? '<small class="ef-caution">Different domain</small>' : ''}${m.nameMatch ? '<small class="ef-match">Possible name match</small>' : ''}${used ? '<small>Used in Lead Finder</small>' : ''}</div></div>
  <div class="ef-evidence">${efSources(site, m)}${site.pages.length ? '<small>' + esc(m.sources[0].method) + '</small>' : ''}</div>
  <div class="ef-end"><div><span class="ef-tag ${status === 'Suppressed' ? 'ef-stop' : status === 'In Prospects' ? 'ef-saved' : ''}">${status === 'Unverified' ? (mcProof(m.email) ? 'Mailbox confirmed' : 'Mailbox unconfirmed') : status}</span>${evSummary(m.email)}</div>
  ${status === 'Unverified' ? btn('Review', 'efReview', 'link', '', m.id) : status === 'In Prospects' ? btn('View', 'person', 'link', '', people.find((p) => p.email === m.email).id) : ''}</div>
 </div>`;
}
function efGroup(r) {
  const count = r.matches.length;
  const heading = r.company || (r.website ? new URL(r.website).hostname : 'Pasted text');
  const empty = {
    'Website unavailable':
      'Check the address or paste the public contact text. The website may require JavaScript.',
    'Access restricted': 'The website did not permit this check. No further pages were requested.',
    'No email found': 'No usable address was found. Try another public page or paste contact text.',
    'Partial results': 'Some pages could not be read. Try the contact page directly.',
  }[r.status];
  return `<div class="ef-group"><div class="ef-group-title">
 <div><h3>${esc(heading)}</h3>${r.contact ? '<small>Prioritizing matches for ' + esc(r.contact) + '</small>' : ''}</div>
 <div>${r.website ? efSource(r.website, new URL(r.website).hostname) + ' · ' + r.pages.length + ' page' + (r.pages.length === 1 ? '' : 's') + ' checked' : 'Pasted text'} · ${count} ${count === 1 ? 'address' : 'addresses'}</div>
 </div>${empty ? '<div class="ef-notice"><b>' + esc(r.status) + '</b> · ' + empty + '</div>' : ''}
 ${r.matches.map((m) => efRow(r, m)).join('')}</div>`;
}
function efResults() {
  const report = efReport();
  if (!report) return efEmpty();
  const total = report.sites.reduce((n, r) => n + r.matches.length, 0);
  const options = s.emailFinds
    .map(
      (g) =>
        `<option ${g.id === report.id ? 'selected' : ''} value="${g.id}">${esc(g.title)} · ${esc(new Date(g.at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }))}</option>`,
    )
    .join('');
  return `<section class="ef-results"><div class="ef-top"><div><h2>Search results</h2><p>Last five searches shared with your workspace</p></div>
 <div class="ef-controls"><select id="efHistory" aria-label="Recent email searches">${options}</select>
 ${total && !s.demo ? btn('Verify emails','evFinder','','EmailVerifier'):''}
 ${total ? btn('Export CSV', 'efExport', '', 'upload') : ''}${s.owner ? btn('Remove', 'efRemove', 'link') : ''}</div></div>
 ${report.sites.map(efGroup).join('')}
 <div class="ef-info">A published address can still bounce. Review the source and check deliverability separately before sending.</div></section>`;
}
function emailFinderView() {
  efState();
  if (!s.leadResearchEnabled) ef.mode = 'text';
  const tab = (key, title, icon) =>
    `<button type="button" data-do="efMode" data-id="${key}" aria-pressed="${key === ef.mode}">${ic(icon, 16)}${title}</button>`;
  return (
    head(
      'Email Finder',
      'Look up business emails and review the source for each address.',
      btn('Open Prospects', 'Prospects', '', 'Prospects'),
    ) +
    `<div class="ef"><section class="ef-panel">
 <div class="ef-bar">${s.leadResearchEnabled ? tab('site', 'Website', 'globe') + tab('list', 'Lead Finder', 'LeadFinder') : ''}${tab('text', 'Paste text', 'Inbox')}</div>
 ${s.leadResearchEnabled ? '' : '<p class="ef-notice">Website searches require a regular workspace owner with website research enabled. You can still search pasted text.</p>'}
 ${efSearch()}</section>${efResults()}</div>`
  );
}
function efRender() {
  if (page !== 'EmailFinder') return;
  $('article').innerHTML = emailFinderView();
}
function efReadForm() {
  const form = $('.ef-search');
  if (!form) return;
  const data = new FormData(form);
  for (const key of ['company', 'website', 'contact', 'text'])
    if (data.has(key)) ef.fields[key] = data.get(key);
  if (ef.mode === 'list') ef.picked = new Set(data.getAll('ids'));
}
document.addEventListener('input', (e) => {
  if (e.target.closest('.ef-search')) ef.dirty = true;
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'efHistory') {
    efReadForm();
    ef.report = e.target.value;
    efRender();
  }
});
function efReview(id) {
  const { site, m } = efPair(id),
    lead = efLead(site);
  const replace = lead?.email && lead.email !== m.email;
  const action =
    lead && lead.email !== m.email
      ? `<button value="lead" type="submit">${replace ? 'Change lead email' : 'Use in Lead Finder'}</button>`
      : '';
  const hint =
    m.kind === 'Specialized'
      ? 'This inbox appears intended for a specific function. Check its purpose before using it.'
      : m.nameMatch
        ? 'This looks like a name match. Confirm the person before saving.'
        : m.onDomain === false
          ? 'This address uses another domain. Check it belongs to the business.'
          : 'Review the address and source before saving.';
  modal(
    'Review email',
    form(
      'efKeep',
      `<div class="ef-review"><strong>${esc(m.email)}</strong><div>${efSources(site, m)}</div><p>${hint}</p></div>` +
        field(
          'Company',
          'company',
          site.company,
          'text',
          'required maxlength="200" placeholder="Enter the business name" ' +
            (lead ? 'readonly' : ''),
        ) +
        field(
          'Contact name',
          'name',
          m.nameMatch ? site.contact : '',
          'text',
          'maxlength="100" placeholder="Team if left blank"',
        ) +
        (replace
          ? `<p>Changing the lead replaces ${esc(lead.email)} and clears its opening line. Your existing prospects are unchanged.</p>`
          : '') +
        (!s.demo ? btn('Check this email', 'evMatch', 'link', 'EmailVerifier', id) : '')+
    '<p>Saving an email does not verify it or send a message.</p><br><div class="actions">' +
        action +
        '<button class="primary" type="submit" value="prospect">Add to Prospects</button></div>',
      id,
    ),
  );
}
function efExport() {
  const rows = [
    ['company', 'website', 'email', 'type', 'status', 'source', 'source page', 'found on'],
  ];
  const group = efReport();
  for (const site of group.sites)
    for (const m of site.matches) {
      if (efStatus(m) === 'Suppressed') continue;
      rows.push([
        site.company,
        site.website,
        m.email,
        m.kind,
        efStatus(m),
        m.sources[0].method,
        m.sources
          .map((k) => site.pages[k.page])
          .filter(Boolean)
          .join(' | '),
        new Date(group.at).toISOString(),
      ]);
    }
  if (rows.length < 2) throw Error('Suppressed contacts are excluded from export.');
  const cell = (value) => {
    const text = String(value ?? '');
    return '"' + (/^\s*[=+\-@]/.test(text) ? "'" : '') + text.replaceAll('"', '""') + '"';
  };
  const href = URL.createObjectURL(
    new Blob(['\uFEFF' + rows.map((row) => row.map(cell).join(',')).join('\r\n')], {
      type: 'text/csv;charset=utf-8',
    }),
  );
  const link = document.createElement('a');
  link.download = 'relaydesk-email-finder.csv';
  link.href = href;
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), 2000);
}
async function emailFinderClick(action, id) {
  efState();
  if (ef.busy) return toast('Your search is still running.');
  efReadForm();
  switch (action) {
    case 'efFromList': {
      const rows = efSites().filter((r) => lf.checked.has(r.id));
      if (!rows.length || rows.length > 6)
        throw Error('Choose up to six businesses with websites.');
      ef.mode = 'list';
      ef.picked = new Set(rows.map((r) => r.id));
      ef.dirty = true;
      return go('EmailFinder');
    }
    case 'efMode':
      ef.mode = id;
      efRender();
      return;
    case 'efSample':
      ef.mode = 'text';
      ef.dirty = true;
      ef.fields = {
        company: 'Cedar Studio',
        contact: 'Alex Reed',
        text: 'Cedar Studio\nGeneral enquiries · hello@cedar.example.org\nPartnerships · alex.reed@cedar.example.org\nSupport · help@cedar.example.org',
      };
      efRender();
      $('.ef-search textarea').focus();
      return;
    case 'efMissing':
      ef.picked = new Set(
        efSites()
          .filter((r) => !r.email)
          .slice(0, 6)
          .map((r) => r.id),
      );
      ef.dirty = true;
      efRender();
      if (!ef.picked.size) toast('All businesses with a website already have an email.');
      return;
    case 'efCampaign':
      return go('campaign', [id]);
    case 'efReview':
      return efReview(id);
    case 'efCopy': {
      const { m } = efPair(id);
      try {
        await navigator.clipboard.writeText(m.email);
        toast('Email copied');
      } catch {
        modal('Copy email', field('Email', 'copyAddress', m.email, 'text', 'readonly'));
        dlg.querySelector('input').select();
      }
      return;
    }
    case 'efExport':
      return efExport();
    case 'efRemove':
      return modal(
        'Remove this search?',
        form(
          'efForget',
          '<p>This removes the result from your workspace history. Contacts you saved in Lead Finder and Prospects remain.</p><br>' +
            submit('Remove search'),
        ),
      );
  }
}
async function emailFinderSubmit(f, obj, d, submitter) {
  if (ef.busy) return;
  const state = efState(),
    workspace = s.id,
    key = f.dataset.form;
  const report = efReport()?.id;
  let payload;
  if (key === 'efSearch') {
    if (ef.mode === 'list') {
      const ids = d.getAll('ids');
      if (!ids.length || ids.length > 6) throw Error('Choose one to six websites to check.');
      payload = { mode: 'list', ids };
    } else payload = { mode: ef.mode, ...obj };
  } else if (key === 'efKeep') {
    payload = {
      report,
      match: obj.id,
      company: obj.company,
      name: obj.name,
      target: submitter?.value || 'prospect',
    };
    const { site, m } = efPair(obj.id),
      lead = efLead(site);
    if (payload.target === 'lead' && lead?.email && lead.email !== m.email) {
      if (
        !window.confirm(
          'Replace ' + lead.email + ' with ' + m.email + ' and clear the old opening line?',
        )
      )
        return;
      payload.replace = true;
    }
  } else if (key === 'efForget') payload = { report };
  else return;
  const action = { efSearch: 'emailFind', efKeep: 'emailKeep', efForget: 'emailForget' }[key];
  const notice = key === 'efSearch' ? $('#efMessage') : dlg.querySelector('.err');
  const disabled = Array.from(
    document.querySelectorAll(
      '.ef :is(input,textarea,select,button):enabled,dialog[open] form button:enabled',
    ),
  );
  disabled.forEach((t) => (t.disabled = true));
  state.busy = true;
  if (notice) {
    notice.className = 'lf-busy';
    notice.textContent =
      key === 'efSearch'
        ? ef.mode === 'text'
          ? 'Reading text…'
          : 'Checking published contact pages…'
        : 'Saving…';
  }
  try {
    const response = await postData(action, { ...payload, rev: s.rev, workspace });
    if (ef !== state || s.id !== workspace) return;
    if (response.auth === false) return api('state');
    state.report = response.report || (key === 'efForget' ? '' : report);
    if (key === 'efSearch') {
      if (ef.mode !== 'list')
        state.fields = { company: obj.company, contact: obj.contact, website: obj.website };
      else state.picked = new Set(payload.ids);
      delete state.fields.text;
      state.dirty = false;
    }
    if (page !== 'EmailFinder' && dlg.open) {
      toast('Email search complete. Refresh Email Finder to see the result.');
      return;
    }
    await api('state');
    if (page !== 'EmailFinder' || s.id !== workspace) return;
    if (response.added)
      modal(
        'Added to Prospects',
        '<p>Review the saved contact or start a campaign. Drafts will wait for approval.</p><br><div class="actions">' +
          btn('View prospect', 'person', '', null, response.added) +
          (eligible.some((p) => p.id === response.added)
            ? btn('Create campaign', 'efCampaign', 'primary', 'Campaigns', response.added)
            : '') +
          '</div>',
      );
    else if (response.notice) toast(response.notice);
    if (key === 'efSearch' && window.innerWidth < 760)
      $('.ef-results')?.scrollIntoView({ behavior: 'smooth' });
  } catch (e) {
    if (ef !== state || s.id !== workspace) return;
    if (e.message.startsWith('Workspace changed')) {
      if (key === 'efSearch' && ef.mode !== 'list') state.fields = { ...obj };
      await api('state');
      toast('Workspace refreshed. Please retry your last action.');
      return;
    }
    if (notice?.isConnected && (!notice.closest('dialog') || dlg.open)) {
      notice.className = 'err';
      notice.textContent = e.message;
    } else fail(e);
  } finally {
    state.busy = false;
    disabled.forEach((t) => (t.disabled = false));
  }
}
