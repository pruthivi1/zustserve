// Lead Finder holds one shared review list. Selections and drafts are local to the tab.
let lf = {},
  lfHints;
function finderEditing() {
  return (
    lf.busy ||
    lf.dirty ||
    lf.checked?.size ||
    $('#lfTerm')?.value ||
    document.activeElement?.closest('.lf')
  );
}
function buyerEvidence(info,editable=false){
  if(!info)return '';
  const source=x=>'<small>'+(x.source.startsWith('https://')?'<a href="'+esc(x.source)+'" target="_blank" rel="noopener noreferrer">'+esc(x.source)+' ↗</a>':esc(x.source))+(x.at?' · '+esc(date(x.at)):'')+'</small>';
  return '<div class="lf-evidence"><b>Buyer fit · '+info.score+'/100</b>'+
    '<p>Target match +40, up to two signals +20 each, named contact +20. Confirm the context before outreach.</p>'+
    info.reasons.map(x=>'<div><b>'+esc(x.label)+' · +'+x.points+'</b><p>'+esc(x.excerpt)+'</p>'+source(x)+'</div>').join('')+
    (info.people.length?'<h3>Possible decision makers</h3>'+info.people.map(x=>'<div>'+esc(x.excerpt)+' '+(editable?btn('Use name','leadChooseName','link','',x.name):'')+source(x)+'</div>').join(''):'<small>No named decision maker identified.</small>')+
    (info.pattern?'<div><b>Observed email format</b><p>'+esc(info.pattern.format)+'</p>'+esc(info.pattern.examples.join(' · '))+'<small>Published examples only. Verify each address separately.</small></div>':'')+'</div>';
}
function buyerControls(){
  const profile=s.buyerProfile, searches=s.finderSearches||[];
  return '<div class="lf-profile"><div><b>'+(profile?'Target · '+esc(profile.markets):'Define your ideal buyer')+'</b><small>Local matching uses your list and research. No AI credits required.</small></div>'+
    (s.owner?'<div class="actions">'+btn(profile?'Edit buyer profile':'Set buyer profile','leadProfile')+btn('Save search','leadSaveSearch','link')+'</div>':'')+'</div>'+
    (searches.length?'<details><summary>Saved searches · '+searches.length+'</summary>'+searches.map(({id,params:p})=>'<div class="actions">'+btn(esc([p.tag||p.category,p.city,p.radius+' km',p.count+' results'].join(' · ')),'leadLoadSearch','link','',id)+(s.owner?btn('Remove','leadForgetSearch','link','',id):'')+'</div>').join('')+'</details>':'');
}
function finderContact(p) {
  if (!p.source) return '';
  return `<div class="lf-info"><strong>${esc(p.industry || p.source)}</strong>
    ${p.phone ? '<div>' + esc(p.phone) + '</div>' : ''}${siteLink(p)}
    <div>${esc(p.businessAddress)}</div>${p.description ? '<p>' + esc(p.description) + '</p>' : ''}
    ${p.leadFit ? '<p>AI fit ' + p.leadFit.score + '/100 · ' + esc(p.leadFit.reason) + '</p>' : ''}
    ${p.emailSource?emailEvidence(p.emailSource):''}
    ${p.buyerEvidence?'<details><summary>Buyer fit at import · '+p.buyerEvidence.score+'/100</summary>'+buyerEvidence(p.buyerEvidence)+'</details>':''}
    <small>Source · ${p.osm ? osmLink(p) : esc(p.source)}</small></div>`;
}
function osmLink(r) {
  return `<a href="https://www.openstreetmap.org/${esc(r.osm)}" target="_blank" rel="noopener noreferrer">OpenStreetMap ↗</a>`;
}
function siteLink(r) {
  if (!r.website) return '';
  try {
    const u = new URL(r.website);
    if (u.protocol === 'https:')
      return `<a class="lf-link" href="${esc(u.href)}" target="_blank" rel="noopener noreferrer">${esc(u.hostname.replace(/^www\./, ''))} ↗</a>`;
  } catch {}
  return '';
}
function finderView() {
  if (lf.workspace !== s.id)
    lf = { workspace: s.id, checked: new Set(), term: '', filter: 'all', params: {}, added: [] };
  const list = s.finder,
    p = lf.params;
  if (lf.at !== list?.at) {
    lf.checked.clear();
    lf.added = [];
    lf.at = list?.at;
    lf.term = '';
    lf.filter = 'all';
  }
  const categories = s.leadCategories || [];
  const query = `<form data-form="leadSearch" class="lf-query">
    <label>Business type<select name="category">${[...categories, 'Custom tag'].map((t) => `<option ${t === p.category ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
    <label class="lf-location">City, locality or coordinates<input required autocomplete="off" list="lfCities" type="text" name="city" placeholder="Bangalore, Koramangala or 560034" value="${esc(p.city)}" maxlength="100"><datalist id="lfCities"></datalist></label>
    ${select(
      'Radius',
      'radius',
      [1, 3, 5, 10, 20].map((n) => [String(n), n + ' km']),
      p.radius || '5',
    )}
    ${select(
      'Results',
      'count',
      [10, 25, 50, 100].map((n) => [String(n), String(n)]),
      p.count || '25',
    )}
    ${select('Sort results', 'order', [['contacts','Contacts first'],['distance','Nearest first']], p.order || 'contacts')}
    <button class="primary" ${s.demo ? 'disabled' : ''}>${ic('search', 17)} Find businesses</button>
    <label class="lf-tag" ${p.category === 'Custom tag' ? '' : 'hidden'}>OpenStreetMap tag<input name="tag" placeholder="shop=furniture" value="${esc(p.tag)}"></label>
  </form>`;
  return (
    head(
      'Lead Finder',
      'Find local businesses and review contacts before adding them to Prospects.',
      btn('Import businesses', 'leadUpload', '', 'upload') +
        btn('Add business', 'leadNew', '', 'plus'),
    ) +
    `<div class="lf"><section class="lf-search">${buyerControls()}${query}
    <div class="lf-credit">${ic('pin', 15)} <span>${s.demo ? 'Sign in to a regular workspace to search. Try importing a CSV here.' : 'Business data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a> (ODbL) · Cities by <a href="https://www.geonames.org/" target="_blank" rel="noopener noreferrer">GeoNames</a>'}</span>${s.leadNames ? btn('Search by name', 'leadByName', 'link', 'search') : ''}</div>
    ${s.demo?'':'<div class="lf-local">Bengaluru map data is available offline. Try <button type="button" class="link" data-do="leadArea" data-id="Bangalore">Bangalore</button> · <button type="button" class="link" data-do="leadArea" data-id="Koramangala, Bengaluru">Koramangala</button> · <button type="button" class="link" data-do="leadArea" data-id="Whitefield, Bengaluru">Whitefield</button></div>'}
    <div id="lfMessage" role="status"></div></section>
    ${list ? finderList(list) : finderEmpty()}</div>`
  );
}
function finderEmpty() {
  return `<section class="lf-empty">
    <svg class="lf-map" viewBox="0 0 280 160" aria-hidden="true">
      <defs><clipPath id="lfClip"><path d="M30 31 100 12 179 33 250 14V128L179 148 100 127 30 146Z"/></clipPath></defs>
      <g clip-path="url(#lfClip)">
        <path fill="#f1f0ff" d="M0 0H280V160H0Z"/>
        <path fill="#e4e1fc" d="M100 0H179V160H100Z"/>
        <path fill="#caeee4" d="M0 58L53 47 77 79 23 103Z M184 105L240 84 282 144 198 160Z"/>
        <path fill="none" stroke="#badbf9" stroke-width="12" d="M0 121 Q72 101 111 118 T233 41 L260 15"/>
        <path fill="none" stroke="#fff" stroke-width="5" d="M28 42L182 93 256 68 M58 0L134 167 M171 0L83 155 M208 0L250 157 M0 112L161 51 220 30"/>
        <path fill="none" stroke="#7261da" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="2 6" d="M74 89 Q97 43 135 87T213 67"/>
      </g>
      <circle fill="#139579" cx="74" cy="89" r="6" stroke="#fff" stroke-width="3"/><circle fill="#139579" cx="212" cy="68" r="6" stroke="#fff" stroke-width="3"/>
      <path fill="#6350da" stroke="white" stroke-width="3" d="M142 91S116 61 116 45a26 26 0 1 1 52 0Q168 60 142 91Z"/><circle fill="white" cx="142" cy="45" r="10"/>
    </svg>
    <h2>Start with a city or a business list</h2>
    <p>Search a nearby area, import a CSV or add a website to research. Only the businesses you choose will move to Prospects.</p>
    <div class="actions">${btn('Try a sample list', 'leadExample', 'link', 'LeadFinder')}</div>
  </section>`;
}
function leadState(row) {
  if (!row.email) {
    const key=v=>String(v||'').replace(/\D/g,'').replace(/^91(?=\d{10}$)/,'');
    if(!/^\+?[\d ().-]+$/.test(row.phone||'') || !/^\d{7,15}$/.test(key(row.phone))) return 'Needs contact details';
    const match=people.find(x=>key(x.phone)===key(row.phone));
    return match ? (match.blocked?'Suppressed':'In Prospects') : 'Ready to add';
  }
  const p = people.find((x) => x.email === row.email);
  if (p) return p.blocked ? 'Suppressed' : 'In Prospects';
  return 'Ready to add';
}
function finderList(list) {
  const rows = list.rows,
    ready = rows.filter((r) => leadState(r) === 'Ready to add').length;
  return `<section class="lf-list">
    <div class="lf-title"><div><h2>${esc(list.label)}</h2><p>${rows.length} businesses · ${ready} ready to add · ${rows.filter((r) => !r.email).length} missing email${list.duplicates ? ' · ' + list.duplicates + (list.duplicates === 1 ? ' duplicate skipped' : ' duplicates skipped') : ''}${list.skipped ? ' · ' + list.skipped + ' skipped' : ''}</p></div>
    <div class="actions"><input type="search" aria-label="Filter businesses" id="lfTerm" placeholder="Filter businesses" value="${esc(lf.term)}">
    <select aria-label="Contact status" id="lfFilter">${[
      ['all', 'All businesses'],
      ['rank','Highest buyer fit'],
      ['signals','Buying signals'],
      ['named','Named contacts'],
      ['Shortlist','Shortlisted'],
      ['Pass','Passed over'],
      ['ready', 'Ready to add'],
      ['missing', 'Missing email'],
      ['website', 'Has website'],
      ['added', 'In Prospects'],
      ['scored', 'AI scored'],
    ]
      .map(
        ([value, title]) =>
          `<option value="${value}" ${value === lf.filter ? 'selected' : ''}>${title}</option>`,
      )
      .join('')}</select>
    ${btn('Clear list', 'leadClear', 'link')}</div></div>
    ${list.center?`<div class="lf-mapinfo"><span>${esc(list.source)} · ${list.contactsFirst ? 'Email, phone, website, then distance' : 'Default order by distance'}${list.more?' · '+list.more+' other matches':''}</span><a target="_blank" rel="noopener noreferrer" href="https://www.openstreetmap.org/?mlat=${Number(list.center.lat)}&mlon=${Number(list.center.lon)}#map=15/${Number(list.center.lat)}/${Number(list.center.lon)}">View search center ↗</a></div>`:''}
    <div id="lfToolbar">${finderTools()}</div><div id="lfRows">${finderRows()}</div>
    <div class="lf-credit">${esc(list.source)} · ${new Date(list.at).toLocaleDateString()} · Email addresses are unverified until checked separately.</div>
  </section>`;
}
function visibleLeads() {
  const filtered=(s.finder?.rows || []).filter((r) => {
    const v = lf.filter;
    if (
      (v === 'missing' && r.email) ||
      (v==='signals'&&!r.insight?.reasons.some(x=>x.points===20))||
      (v==='named'&&!r.insight?.people.length)||
      (['Shortlist','Pass'].includes(v)&&r.decision!==v)||
      (v === 'website' && !r.website) ||
      (v === 'ready' && leadState(r) !== 'Ready to add') ||
      (v === 'added' && leadState(r) !== 'In Prospects') ||
      (v === 'scored' && !r.ai)
    )
      return false;
    return [r.company, r.name, r.email, r.website, r.industry, r.address, r.phone, r.near]
      .join(' ')
      .toLowerCase()
      .includes(lf.term.trim().toLowerCase());
  });
  return lf.filter==='rank'?filtered.sort((a,b)=>(b.insight?.score||0)-(a.insight?.score||0)):filtered;
}
function finderTools() {
  const rows = s.finder.rows.filter((r) => lf.checked.has(r.id));
  const canAdd = rows.some((r) => leadState(r) === 'Ready to add');
  const canResearch = s.leadResearchEnabled && rows.some((r) => r.website);
  const action = (id, label, enabled, icon = '', cls = '') =>
    `<button data-do="${id}" class="${cls}" ${!enabled || lf.busy ? 'disabled' : ''}>${icon ? ic(icon, 16) : ''}${label}</button>`;
  return `<div class="lf-tools"><b class="push">${rows.length} selected</b>
    ${lf.added?.some((id) => eligible.some((x) => x.id === id)) ? btn('Create campaign', 'leadCampaign', 'link', 'Campaigns') : ''}
    ${action('leadRemove', 'Remove', rows.length, '', 'link')}
    ${s.leadResearchEnabled ? action('leadResearch', 'Check websites', canResearch, 'search') : ''}
    ${s.leadResearchEnabled?action('efFromList','Find emails',canResearch,'EmailFinder'):''}
    ${!s.demo ? action('evLeads','Verify emails',rows.some(r=>r.email),'EmailVerifier'):''}
    ${action('leadScore', 'AI score', rows.length, 'spark')}
    ${action('leadAdd', 'Add to Prospects', canAdd, 'plus', 'primary')}</div>`;
}
function finderRows() {
  const rows = visibleLeads();
  if (!rows.length) return '<div class="empty">No matching businesses. Try another filter.</div>';
  const all = rows.every((r) => lf.checked.has(r.id));
  const box = `<input type="checkbox" id="lfAll" aria-label="Select visible businesses" ${all ? 'checked' : ''}>`;
  return table(
    [box, 'Business', 'Contact', 'Status', 'Fit', ''],
    rows.map((r) => {
      const state = leadState(r);
      return `<tr>
      <td><input type="checkbox" class="lf-check" aria-label="Select ${esc(r.company)}" data-key="${r.id}" ${lf.checked.has(r.id) ? 'checked' : ''}></td>
      <td><button class="lf-company" data-do="leadEdit" data-id="${r.id}">${esc(r.company)}</button><small>${esc([r.industry, r.address, r.near?'Near '+r.near:''].filter(Boolean).join(' · '))}</small>${Number.isFinite(r.meters)?'<small class="lf-dist">'+(r.meters<1000?r.meters+' m':(r.meters/1000).toFixed(2)+' km')+' from center'+(r.osm?' · '+osmLink(r):'')+'</small>':''}${siteLink(r)}</td>
      <td>${esc(r.email || '—')}${r.emails.length > 1 ? ' <small>+' + (r.emails.length - 1) + ' more in Review</small>' : ''}<small>${esc(r.phone)}</small>${evSummary(r.email)}</td>
      <td><span class="pill ${state === 'Ready to add' ? 'good' : state === 'Needs contact details' ? 'warm' : ''}">${state}</span><small>${esc(r.siteStatus)}</small></td>
      <td>${r.insight?btn(r.insight.score+'/100','leadEvidence','link','',r.id):'—'}<small>${esc(r.decision||r.insight?.reasons[0]?.label||'')}</small>${r.ai ? `<small title="${esc(r.ai.reason)}">AI ${r.ai.score}/100</small>` : ''}</td>
      <td>${btn('Review', 'leadEdit', 'link', '', r.id)}</td>
    </tr>`;
    }),
  );
}
function finderRefresh(tableToo = true) {
  if (!$('#lfToolbar')) return;
  $('#lfToolbar').innerHTML = finderTools();
  if (tableToo) $('#lfRows').innerHTML = finderRows();
  else if ($('#lfAll')) $('#lfAll').checked = visibleLeads().every((r) => lf.checked.has(r.id));
}
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.closest('.lf-query')) {
    lf.dirty = true;
    if (t.name === 'category') $('.lf-tag').hidden = t.value !== 'Custom tag';
  }
  if (t.id === 'lfFilter') {
    lf.filter = t.value;
    lf.checked.clear();
    finderRefresh();
  }
  if (t.id === 'lfAll' || t.matches('.lf-check')) {
    const keys = t.id === 'lfAll' ? visibleLeads().map((r) => r.id) : [t.dataset.key];
    keys.forEach((id) => (t.checked ? lf.checked.add(id) : lf.checked.delete(id)));
    finderRefresh(t.id === 'lfAll');
  }
});
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.id === 'lfTerm') {
    lf.term = t.value;
    lf.checked.clear();
    finderRefresh();
  }
  if (t.matches('.lf-query input')) lf.dirty = true;
  if (!t.matches('.lf-query input[name=city]')) return;
  clearTimeout(lfHints);
  const term = t.value;
  $('#lfCities').replaceChildren();
  if (term.length < 2) return;
  lfHints = setTimeout(async () => {
    try {
      const result = await postData('leadCities', { term, workspace: s.id });
      if (t.isConnected && term === t.value && result.cities)
        $('#lfCities').innerHTML = result.cities
          .map((c) => `<option value="${esc(c)}"></option>`)
          .join('');
    } catch {
      /* An exact name or coordinates also work. */
    }
  }, 175);
});

function businessEditor(r = {}) {
  const ai = r.ai;
  return modal(
    r.id ? 'Review business' : 'Add business',
    form(
      'leadEdit',
      (r.emailSource?emailEvidence(r.emailSource):'')+
      (r.osm ? '<div class="help">Business details from ' + osmLink(r) + '</div>' : '') +
        field('Business name', 'company', r.company, 'text', 'required maxlength="200"') +
        field('Industry', 'industry', r.industry, 'text', 'maxlength="100"') +
        field('Website', 'website', r.website, 'text', 'placeholder="https://…" maxlength="450"') +
        field(
          'Contact name',
          'name',
          r.name,
          'text',
          'placeholder="Team if left blank" maxlength="100"',
        ) +
        field(
          'Email for outreach',
          'email',
          r.email,
          'email',
          'list="lfEmails" placeholder="Leave empty to research later"',
        ) +
        `<datalist id="lfEmails">${(r.emails || []).map((v) => `<option value="${esc(v)}"></option>`).join('')}</datalist>` +
        (r.emails?.length > 1
          ? '<div class="lf-options">' +
            r.emails.map((v) => btn(esc(v), 'leadPickEmail', 'link', '', v)).join('') +
            '</div>'
          : '') +
        field('Phone', 'phone', r.phone, 'text', 'maxlength="80"') +
        field('Business address', 'address', r.address, 'text', 'maxlength="260"') +
        area('Business description', 'description', r.description, 'maxlength="500"') +
        area('Paste public company text for local analysis','researchText',r.researchNote?.text||'','rows="3" maxlength="5000"')+
        '<small>Save to refresh the score. Text is shared with this workspace.</small>'+
        buyerEvidence(r.insight,true)+
        (ai
          ? `<div class="help"><b>AI fit · ${ai.score}/100</b><p>${esc(ai.reason)}</p><small>Offer · ${esc(ai.offer)}</small>${ai.opening ? '<p>' + esc(ai.opening) + '</p>' + btn('Use suggested opening', 'leadUseOpening', 'link', '', r.id) : ''}</div>`
          : '') +
        area('Opening line for a new prospect', 'note', r.note, 'maxlength="500"') +
        '<p>Changes here apply to this review list. Existing contacts stay unchanged.</p><br>' +
        submit('Save business'),
      r.id || '',
    ),
  );
}
function finderConfirm(title, action, text, button) {
  modal(title, form(action, '<p>' + text + '</p><br>' + submit(button)));
}
async function finderClick(a, id) {
  if (lf.busy) return;
  const ids = [...lf.checked];
  const row = s.finder?.rows.find((r) => r.id === id);
  switch (a) {
    case 'leadProfile':
      return modal('Ideal buyer',form(a,'<p>Use up to 12 comma-separated phrases per field. Changes update the shared review list.</p>'+
        field('Industries or products','markets',s.buyerProfile?.markets||s.target?.markets||'','text','required maxlength="240" placeholder="CNC machining, automotive"')+
        field('Extra buying signals','signals',s.buyerProfile?.signals||'','text','maxlength="240" placeholder="tool replacement, new workshop"')+
        field('Optional AI budget per business (USD)','rate',s.buyerProfile?.rate||'','number','min="0" max="99999" step="0.000001"')+
        '<p>Used for planning only. Actual provider charges depend on usage.</p>'+submit('Save buyer profile')));
    case 'leadSaveSearch':
      if(!$('.lf-query').reportValidity())return;
      return runFinder(a,Object.fromEntries(new FormData($('.lf-query'))));
    case 'leadLoadSearch':
      lf.params={...s.finderSearches.find(x=>x.id===id).params};
      lf.dirty=true;render();$('.lf-query [name=city]').focus();return;
    case 'leadForgetSearch':
      if(confirm('Remove this search for the team?'))return runFinder(a,{id});
      return;
    case 'leadChooseName':
      dlg.querySelector('[name=name]').value=id;
      return;
    case 'leadEvidence':
      return modal(row.company,buyerEvidence(row.insight)+'<div class="actions">'+btn('Review business','leadEdit','primary','',id)+
        ['Shortlist','Pass','Reset'].map(x=>btn(x,'lead'+x,'','',id)).join('')+'</div>');
    case 'leadShortlist':case 'leadPass':case 'leadReset':
      return runFinder('leadDecision',{id,decision:a.slice(4)});
    case 'leadNew':
      return businessEditor();
    case 'leadEdit':
      return businessEditor(row);
    case 'leadPickEmail':
      dlg.querySelector('[name=email]').value = id;
      return;
    case 'leadUseOpening':
      dlg.querySelector('[name=note]').value = row.ai.opening;
      return;
    case 'leadClear':
      return finderConfirm(
        'Clear the review list?',
        'leadClear',
        'Everyone in this workspace will lose this list. Saved prospects and campaigns stay in place.',
        'Clear list',
      );
    case 'leadRemove':
      return finderConfirm(
        'Remove selected businesses?',
        'leadRemove',
        'Remove ' +
          ids.length +
          ' from this shared review list. Contacts in Prospects stay in place.',
        'Remove selected',
      );
    case 'leadArea': {
      const field=$('.lf-query input[name=city]');
      field.value=id;
      lf.dirty=true;
      $('#lfCities').replaceChildren();
      field.focus();
      return;
    }
    case 'leadByName': {
      const v = Object.fromEntries(new FormData($('.lf-query')));
      if (!v.city.trim()) {
        $('.lf-location input').focus();
        throw Error('Enter a city first.');
      }
      return modal(
        'Search by name',
        form(
          'leadNamed',
          '<p>' +
            esc(v.category + ' · ' + v.city + ' · ' + v.radius + ' km') +
            '</p>' +
            field(
              'Name or keyword',
              'term',
              v.category === 'Dentists' ? 'Dental' : '',
              'text',
              'required minlength="2" maxlength="65" placeholder="Business name or keyword"',
            ) +
            '<p>Search the selected business category and radius. Karnataka searches use a local OpenStreetMap extract. Other areas use Photon for up to 10 matches.</p><br>' +
            '<p>The public Photon service allows one lookup per minute in this app. Local searches have no Photon limit.</p>' +
            (s.finder
              ? '<div class="help">New results replace the shared review list. Your prospects stay in place.</div>'
              : '') +
            '<br>' +
            submit('Look up places'),
        ),
      );
    }
    case 'leadUpload':
      return modal(
        'Import businesses',
        form(
          'leadFile',
          '<p>Choose a business list you have permission to use. The scraper’s CSV and standard company, website, email, phone and industry columns are supported.</p>' +
            field('Business CSV', 'file', '', 'file', 'accept=".csv" required') +
            '<p>Up to 400 KB and 1,000 rows. We keep the first 100 unique businesses, including those without email addresses.</p>' +
            (s.finder
              ? '<div class="help">This replaces the shared review list. Saved prospects stay in place.</div>'
              : '') +
            '<br>' +
            submit('Load for review'),
        ),
      );
    case 'leadExample':
      return runFinder('leadFile', {
        csv: 'title,category,website,phone,emails,address\nLinden Dental Studio,Dentist,,+1 202 555 0163,care@linden.example.org,Garden Lane\nWest End Orthodontics,Orthodontist,,+1 202 555 0130,office@westend.example.org,West End Road\nCedar Family Clinic,Clinic,,+1 202 555 0172,,Cedar Park',
        sample: true,
      });
    case 'leadResearch': {
      const n = s.finder.rows.filter((r) => lf.checked.has(r.id) && r.website).length;
      if (n > 6) throw Error('Choose up to six websites at once.');
      return finderConfirm(
        'Check ' + n + ' website' + (n === 1 ? '' : 's') + '?',
        'leadResearch',
        'Read the homepage and up to one contact page per business. Up to 5,000 characters per page are saved for shared local scoring. No AI call is made.',
        'Check websites',
      );
    }
    case 'leadScore':
      if (!s.ai)
        return modal(
          'Set up AI scoring',
          '<p>Connect an OpenAI key in Settings to score businesses against your offer. You can still search, review and add prospects without a key.</p><br>' +
            btn('Open Settings', 'Settings', 'primary'),
        );
      if (ids.length > 10) throw Error('Choose up to ten businesses at once.');
      return modal(
        'Score ' + ids.length + ' businesses',
        form(
          'leadQualify',
          '<div class="help">'+(s.buyerProfile?.rate?'Your estimated AI budget · $'+(Number(s.buyerProfile.rate)*ids.length).toFixed(6)+' for '+ids.length+' businesses. Actual charges vary.':'Cost unknown. Set an estimated budget per business in Buyer profile.')+'</div>'+
          area('What do you offer?', 'offer', s.offer, 'required maxlength="800"') +
            '<p>Shares selected business names, industries, descriptions, target markets, desired signals and this offer with your AI provider. Charges may apply. Review suggestions before using them.</p><br>' +
            submit('Score fit'),
        ),
      );
    case 'leadAdd':
      return runFinder(a, { ids });
    case 'leadCampaign':
      return go('campaign', lf.added);
  }
}
async function finderSubmit(f, data) {
  if (lf.busy) return;
  const a = f.dataset.form;
  if (a === 'leadNamed') {
    const params = Object.fromEntries(new FormData($('.lf-query')));
    lf.params = params;
    return runFinder('leadSearch', {
      ...params,
      category: params.category === 'Custom tag' ? params.tag : params.category,
      term: data.term,
      lookup: 'name',
    });
  }
  if (a === 'leadSearch') {
    lf.params = { ...data };
    if (
      s.finder &&
      !window.confirm(
        'Replace the shared review list if this search succeeds? Your saved prospects will stay in place.',
      )
    )
      return;
    if (data.category === 'Custom tag') data.category = data.tag;
  }
  if (a === 'leadFile') {
    if (data.file.size > 400000) throw Error('Choose a CSV up to 400 KB.');
    const csv = await data.file.text();
    if (JSON.stringify(csv).length > 470000)
      throw Error('This CSV contains long fields. Split it into smaller files.');
    data = { csv };
  }
  if (['leadResearch', 'leadQualify', 'leadRemove'].includes(a)) {
    data.ids = s.finder.rows
      .filter((r) => lf.checked.has(r.id) && (a !== 'leadResearch' || r.website))
      .map((r) => r.id);
  }
  if (a === 'leadClear') data.confirm = true;
  return runFinder(a, data);
}
async function runFinder(action, data) {
  if (lf.busy) return;
  const state = lf,
    workspace = s.id;
  if ($('.lf-query') && action !== 'leadSearch')
    state.params = Object.fromEntries(new FormData($('.lf-query')));
  const msg =
    {
      leadSearch: 'Searching nearby businesses…',
      leadResearch: 'Checking public websites…',
      leadQualify: 'Scoring businesses…',
    }[action] || 'Saving changes…';
  const output = dlg.open ? dlg.querySelector('.err') : $('#lfMessage');
  const buttons = [...(dlg.open ? dlg : $('.lf')).querySelectorAll('button:not(:disabled)')];
  if (output) {
    output.textContent = msg;
    output.classList.add('lf-busy');
  }
  buttons.forEach((b) => (b.disabled = true));
  state.busy = true;
  try {
    const answer = await postData(action, { ...data, rev: s.rev, workspace, replace: true });
    if (s.id !== workspace || state !== lf) return;
    if (answer.auth === false) return api('state');
    if (answer.added) state.added = answer.added;
    if (!['leadResearch', 'leadQualify', 'leadEdit'].includes(action)) state.checked.clear();
    if (['leadSearch', 'leadFile', 'leadClear'].includes(action)) state.added = [];
    state.dirty = false;
    await api('state');
    if (page !== 'LeadFinder' || s.id !== workspace) return;
    if (answer.added) {
      const count = eligible.filter((p) => state.added.includes(p.id)).length;
      modal(
        'Prospects added',
        `<p>${esc(answer.notice)}</p><p>${count} eligible for a new campaign. Drafts will wait for review.</p><br><div class="actions">${btn('View prospects', 'Prospects')}${count ? btn('Create campaign', 'leadCampaign', 'primary', 'Campaigns') : ''}</div>`,
      );
    } else if (answer.notice) toast(answer.notice);
  } catch (e) {
    if (s.id !== workspace || state !== lf) return;
    if (e.message.startsWith('Workspace changed')) {
      await api('state');
      toast('Workspace refreshed. Please retry your last action.');
      return;
    }
    if (output?.isConnected && (!output.closest('dialog') || dlg.open))
      output.textContent = e.message;
    else fail(e);
  } finally {
    state.busy = false;
    output?.classList.remove('lf-busy');
    buttons.forEach((b) => (b.disabled = false));
    if (state === lf && page === 'LeadFinder' && s.finder) finderRefresh(false);
  }
}
