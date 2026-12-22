// Mailbox checks are time-stamped reply evidence. They never set a Hunter verdict.
const mcProof = (email, space = s) =>
  (space.mailboxChecks || []).find(
    (x) => x.validUntil > Date.now() && !x.blocked && x.email === email?.trim().toLowerCase(),
  );
const mcLabel = (p) =>
  p.blocked
    ? 'Suppressed'
    : mcProof(p.email) && !(p.mailboxValidUntil > Date.now())
      ? 'Mailbox check expired'
    : mcProof(p.email)
      ? 'Mailbox confirmed' + (p.verdict ? ' · Hunter ' + p.verdict : '')
      : p.verdict
        ? 'Hunter · ' + p.verdict
        : 'Mailbox unconfirmed';
const mcDate = (t) =>
  new Date(t).toLocaleString([], {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
function mcTabs() {
  if (s.demo) return '';
  const n = s.mailboxChecks?.filter((x) => x.confirmed && !x.blocked).length || 0;
  return `<div class="mc-tabs"><button data-do="mcDomain" aria-pressed="${!ev.proofs}">${ic('globe', 16)}Domain checks</button><button data-do="mcHistory" aria-pressed="${!!ev.proofs}">${ic('EmailVerifier', 16)}Mailbox confirmation${n ? ' <b>' + n + '</b>' : ''}</button></div>`;
}
function mcInvite(email) {
  const proof = mcProof(email);
  if (proof?.validUntil > Date.now())
    return `<small class="ev-mini ev-pass">Signed reply · valid until ${esc(mcDate(proof.validUntil))}</small>`;
  if (!s.owner || s.demo) return '';
  const row = (s.mailboxChecks || []).find(
    (x) => x.email === email && x.draft && x.expires > Date.now(),
  );
  return row
    ? btn('Check reply', 'mcReview', 'link', '', row.id)
    : btn('Confirm mailbox', 'mcNew', 'link', '', email);
}
function mcGmail(item) {
  const draft = item.draft;
  const q = new URLSearchParams({
    authuser: item.sender,
    view: 'cm',
    fs: '1',
    to: draft.email,
    su: draft.subject,
    body: draft.body,
  });
  return `<a class="mc-open" href="https://mail.google.com/mail/?${esc(q.toString())}" rel="noopener noreferrer" target="_blank">Open Gmail draft ${ic('EmailFinder', 15)}</a>`;
}
function mcList() {
  const list = s.mailboxChecks || [];
  const total = list.filter((r) => r.validUntil > Date.now() && !r.blocked).length;
  const rows = list
    .map((r) => {
      const status = r.blocked
        ? 'Suppressed'
        : r.confirmed
          ? (r.validUntil > Date.now() ? 'Confirmed' : 'Expired')
          : r.expires <= Date.now()
            ? 'Expired'
            : 'Pending';
      const stamp = r.confirmed
        ? 'Signed reply · ' + mcDate(r.confirmed) + ' · Valid until ' + mcDate(r.validUntil)
        : status === 'Pending'
          ? 'Expires ' + mcDate(r.expires)
          : 'Created ' + mcDate(r.created);
      return `<div class="mc-row"><div><strong>${esc(r.email)}</strong><small>${esc(stamp)}</small></div><span class="ev-pill ev-${status === 'Confirmed' ? 'pass' : status === 'Pending' ? 'review' : status === 'Suppressed' ? 'stop' : 'unknown'}">${status}</span>
  <div class="mc-actions">${r.draft && status === 'Pending' ? mcGmail(r) + btn('Verify reply', 'mcReview', '', '', r.id) : btn('Details', 'mcReview', '', '', r.id)}</div></div>`;
    })
    .join('');
  return `<div class="ev mc">
 <div class="ev-note">${ic('EmailVerifier', 20)}<span>A signed reply can verify this address for 30 days in signed reply mode. It does not grant marketing consent. The owner approves each live message.</span></div>
 <section><div class="ev-caption"><div><h2>Individual mailbox checks</h2>
 <p>${s.owner && s.confirmationSender ? 'Send from <b>' + esc(s.confirmationSender) + '</b> in Gmail.' : 'Use a Gmail sender and a recipient who agreed to this check.'}</p></div>
 ${s.owner ? btn('New confirmation', 'mcNew', 'primary', 'plus') : '<small>Only the workspace owner can request checks.</small>'}</div>
 <ol class="mc-steps"><li><b>Prepare the request</b><small>Choose one recipient and send the draft in Gmail.</small></li><li><b>Wait for the reply</b><small>They reply with the exact line from the email within 24 hours.</small></li><li><b>Verify the original</b><small>Download the reply as .eml and check its signature here.</small></li></ol>
 </section>
 <section class="mc-log"><div class="ev-caption"><h2>Mailbox history</h2><small>${total} confirmed · ${list.length} checks</small></div>
 ${rows || '<p class="mc-empty">Your first request and its result will appear here.</p>'}
 </section>
 <details class="ev-explain"><summary>How does confirmation work?</summary><p>Relaydesk checks the reply against the sending domain’s published DKIM key. The signed sender, recipient, subject, and reply phrase must match the request. Unsupported signatures or an expired request leave the mailbox unconfirmed. The message file is processed in memory. Anyone in this workspace can see the result.</p></details>
 </div>`;
}
function mcReview(item) {
  if (!item) throw Error('This request is no longer available.');
  const details = `<div class="mc-facts"><small>Recipient</small><strong>${esc(item.email)}</strong><small>Gmail sender</small><strong>${esc(item.sender)}</strong></div>`;
  const remove = s.owner ? btn('Remove check', 'mcRemove', 'link', '', item.id) : '';
  if (item.blocked || item.confirmed || !item.draft || item.expires <= Date.now()) {
    const title = item.blocked
      ? 'Suppressed'
      : item.confirmed
        ? (item.validUntil > Date.now() ? 'Mailbox confirmed' : 'Mailbox check expired')
        : item.expires <= Date.now()
          ? 'Request expired'
          : 'Awaiting reply';
    const message = item.blocked
      ? 'This address is suppressed. Contact remains blocked.'
      : item.confirmed
        ? 'A matching reply signed by ' +
          esc(item.domain) +
          ' passed verification on ' +
          esc(mcDate(item.confirmed)) +
          '. This establishes a response at that time and does not grant campaign permission.'
        : item.expires <= Date.now()
          ? 'Start a new request if the recipient still wants to confirm.'
          : 'Only the owner can verify this reply.';
    return modal(title, details + '<p>' + message + '</p><br>' + remove);
  }
  return modal(
    'Verify a mailbox reply',
    details +
      `<p>Open the draft and check the From account before sending. The request expires ${esc(mcDate(item.expires))}.</p>
 <div class="mc-preview">${mcGmail(item)}<details><summary>Preview message</summary><b>${esc(item.draft.subject)}</b><p>${esc(item.draft.body)}</p></details></div>` +
      form(
        'mailboxConfirm',
        `<p>In your Gmail inbox, open the recipient’s reply. Use the three dots next to Reply and choose <b>Download message</b>.</p>
 <label>Original incoming reply<input required type="file" name="eml" accept=".eml,message/rfc822"></label>
 <small>Up to 320 KB. Relaydesk checks the file without saving a copy.</small>
 <div class="mc-actions">${remove}${submit('Verify reply')}</div>`,
        item.id,
      ),
  );
}
function mcAction(a, id) {
  if (ev.busy) return toast('Wait for the current check to finish.');
  if (a === 'mcOpen') {
    evSession();
    ev.proofs = true;
    location.hash = 'EmailVerifier';
    return;
  }
  if (a === 'mcDomain' || a === 'mcHistory') {
    evSession();
    ev.proofs = a === 'mcHistory';
    evRender();
    return;
  }
  if (a === 'mcNew')
    return modal(
      'New mailbox confirmation',
      form(
        'mailboxStart',
        field(
          'Send from Gmail',
          'sender',
          s.confirmationSender || '',
          'email',
          'required maxlength="254"',
        ) +
          field('Recipient mailbox', 'email', id || '', 'email', 'required maxlength="254"') +
          '<label class="mc-consent"><input type="checkbox" name="consent" required>I own this mailbox or the recipient agreed to this check.</label><p>Prepare a single-use request valid for 24 hours. You review and send it in Gmail.</p><br>' +
          submit('Prepare request'),
      ),
    );
  if (a === 'mcRemove')
    return modal(
      'Remove mailbox check?',
      form(
        'mailboxRemove',
        '<p>Removing a check returns scheduled messages that rely on it to review. Gmail messages stay in your inbox.</p><br>' +
          submit('Remove check'),
        id,
      ),
    );
  if (a === 'mcReview') return mcReview(s.mailboxChecks.find((c) => c.id === id));
}
async function mcSubmit(f, d) {
  if (f.dataset.busy) return;
  const key = f.dataset.form,
    action = f.querySelector('button.primary');
  const b = { workspace: s.id, rev: s.rev, id: f.dataset.id };
  f.dataset.busy = '1';
  action.disabled = true;
  const label = action.textContent;
  action.textContent = key === 'mailboxConfirm' ? 'Checking signature…' : 'Working…';
  f.querySelector('.err').textContent = '';
  try {
    if (key === 'mailboxStart')
      Object.assign(b, {
        sender: d.get('sender'),
        email: d.get('email'),
        consent: d.has('consent'),
      });
    if (key === 'mailboxConfirm') {
      const file = d.get('eml');
      if (!file?.size || file.size > 320000 || !file.name.toLowerCase().endsWith('.eml'))
        throw Error('Select an original .eml file up to 320 KB.');
      b.eml = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1]);
        reader.onerror = () => reject(Error('Could not read the selected file.'));
        reader.readAsDataURL(file);
      });
    }
    if (s.id !== b.workspace || !dlg.open || !f.isConnected) return;
    const ans = await postData(key, b);
    if (s.id !== b.workspace) return;
    if (ans.auth === false) return await api('state');
    evSession();
    ev.proofs = true;
    if (page !== 'EmailVerifier') history.pushState(null, '', '#EmailVerifier');
    await api('state');
    if (!s.auth || s.id !== b.workspace) return;
    if (key === 'mailboxStart') mcReview(s.mailboxChecks.find((c) => c.id === ans.id));
    else
      toast(
        key === 'mailboxConfirm' ? 'Mailbox confirmed by signed reply.' : 'Mailbox check removed.',
      );
  } catch (error) {
    if (error.message.startsWith('Workspace changed')) {
      await api('state');
      toast('Workspace refreshed. Review the request and try again.');
    } else throw error;
  } finally {
    delete f.dataset.busy;
    action.disabled = false;
    action.textContent = label;
  }
}
