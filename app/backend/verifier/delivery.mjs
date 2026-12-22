// Mail routing by itself never proves that someone can receive mail at this address.
export const proofLifetime = 30 * 86400000;
export function verificationMode(conn) {
  // Old connection files required Hunter. Never enable an incomplete legacy connection on upgrade.
  if (conn.verification === 'mailbox' || conn.verification === 'cold') return conn.verification;
  if (conn.verification == null || conn.verification === 'hunter') return 'hunter';
  return 'disabled';
}
export function canConfigureDelivery(conn) {
  if (!conn.from || !conn.mailKey || conn.live !== true) return false;
  const mode = verificationMode(conn);
  return mode === 'mailbox' || mode === 'cold' || (mode === 'hunter' && !!conn.hunterKey);
}
export function activeProof(row, at) {
  return !!(
    row &&
    row.method === 'DKIM reply' &&
    row.id &&
    !row.ref &&
    typeof row.email === 'string' &&
    row.domain &&
    row.domain === row.email.split('@')[1] &&
    /^[a-f0-9]{64}$/.test(row.fingerprint) &&
    Number.isSafeInteger(row.confirmed) &&
    row.confirmed <= at &&
    at < row.confirmed + proofLifetime
  );
}
export function verifiedMailbox(space, person, at) {
  if (!person?.email || person.blocked || space.demo) return null;
  const email = person.email.trim().toLowerCase();
  return space.mailboxChecks?.find((row) => row.email === email && activeProof(row, at)) || null;
}
export function currentDomainCheck(person, at) {
  const d = person?.domainCheck;
  return !!(person && !person.blocked && d && d.email === person.email && d.status === 'Routable' && Number.isSafeInteger(d.at) && d.at <= at && at < d.at + 7 * 86400000);
}
export function approvedRecipient(space, person, item, mode, at) {
  if (!person || person.blocked || space.demo) return false;
  if ((item.verification ?? 'hunter') !== mode) return false;
  if (mode === 'hunter') return person.verdict === 'valid';
  if (mode === 'cold') return item.recipient === person.email && item.checkAt === person.domainCheck?.at && currentDomainCheck(person, at);
  if (mode !== 'mailbox' || !item.proofId || item.recipient !== person.email) return false;
  return !!space.mailboxChecks?.some(
    (row) => row.id === item.proofId && row.email === person.email && activeProof(row, at),
  );
}
export function recallScheduled(space, predicate = () => true) {
  for (const message of space.mail || []) {
    if (message.status === 'Scheduled' && predicate(message)) {
      message.status = 'Review';
      message.due = 0;
      delete message.liveApproved;
      delete message.proofId;
    }
  }
}
