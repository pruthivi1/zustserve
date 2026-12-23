import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { Resolver } from 'node:dns/promises';
import { dkimVerify } from 'mailauth/lib/dkim/verify';
import { simpleParser } from 'mailparser';
import { addressParts, addressKey, contactIndex, verifyAddresses } from './checks.mjs';
import { activeProof, proofLifetime, recallScheduled } from './delivery.mjs';
import { log } from '../operations.mjs';

const day = 86_400_000;
const maxMessage = 320000;
const subject = (ref) => 'Zustserve mailbox check ' + ref;
const replyLine = (ref) => 'Confirmed ' + ref;
export function draftFor(item) {
  const { ref, sender, email } = item;
  return {
    sender,
    email,
    subject: subject(ref),
    body: [
      'Hi,',
      '',
      'This is the Zustserve mailbox test you agreed to. Please reply to this email with the following line at the top of your reply.',
      '',
      replyLine(ref),
      '',
      'This confirms access to this mailbox only. It does not subscribe you to any messages. If you did not request this check, please ignore it.',
    ].join('\n'),
  };
}
const referenceHash = ref => createHash('sha256').update(ref).digest('hex');
// The connected inbox can see a confirmation before or after the owner uploads it.
// Only ignore the exact requested response. Extra text, including opt-outs, is processed normally.
export function confirmationOnly(space, from, body) {
  const latest = String(body).split(/^\s*(?:>|On .+wrote:|---+\s*Original Message)/im)[0].trim();
  const ref = /^Confirmed (RD-[a-f0-9]{32})$/.exec(latest)?.[1];
  return !!ref && !!space.mailboxChecks?.some(r => r.email === from &&
    (r.ref === ref || r.referenceHash === referenceHash(ref)));
}
const oneAddress = (field) =>
  field?.value?.length === 1 ? field.value[0]?.address?.trim().toLowerCase() : '';
export async function signedReply(raw, item, check, lookup) {
  const domain = addressParts(item.email).domain;
  check(
    Buffer.isBuffer(raw) && raw.length > 0 && raw.length <= maxMessage,
    'Choose an original .eml reply up to 320 KB.',
  );
  const header = raw
    .subarray(0, Math.min(raw.length, 64000))
    .toString('latin1')
    .split(/\r?\n\r?\n/);
  check(header.length > 1, 'Missing original message headers. Use Download message on the reply.');
  const lines = header[0].split(/\r?\n(?![ \t])/);
  const keys = lines.map((l) => l.split(':', 1)[0].trim().toLowerCase());
  check(
    ['from', 'to', 'subject'].every((k) => keys.filter((x) => x === k).length === 1) &&
      keys.filter((k) => k === 'dkim-signature').length <= 5,
    'Use the original reply with a single sender, recipient and subject.',
  );
  check(
    !lines.some((line) =>
      /^auto-submitted:\s*(?!no\s*$)\S|^x-autoreply:|^x-autorespond:/i.test(line),
    ),
    'Automated replies cannot confirm this mailbox.',
  );
  const dns = new Resolver({ timeout: 2400, tries: 2 });
  const timer = setTimeout(() => dns.cancel(), 7000);
  let auth;
  try {
    auth = await dkimVerify(raw, {
      minBitLength: 1024,
      rejectRsaSha1: true,
      resolver: async (name, type) => {
        const host = String(name).toLowerCase().replace(/\.$/, '');
        const suffix = '._domainkey.' + domain;
        if (
          type !== 'TXT' ||
          !host.endsWith(suffix) ||
          host.length > 253 ||
          !host
            .slice(0, -suffix.length)
            .split('.')
            .every((x) => /^[a-z0-9_-]{1,63}$/.test(x))
        )
          throw Object.assign(Error('Unrelated DKIM key'), { code: 'ENOTFOUND' });
        return lookup ? lookup(host) : dns.resolveTxt(host);
      },
    });
  } catch {
    check(false, 'Could not verify this message. Use the original .eml and retry.');
  } finally {
    clearTimeout(timer);
  }
  const proof = auth.results.find((r) => {
    const covered =
      r.signingHeaders?.headers?.map((h) => h.split(':', 1)[0].toLowerCase().trim()) || [];
    return (
      r.status?.result === 'pass' &&
      r.signingDomain?.toLowerCase() === domain &&
      ['rsa-sha256', 'ed25519-sha256'].includes(r.algo?.toLowerCase()) &&
      !r.canonBodyLengthLimited &&
      r.signatureTimeValid !== false &&
      ['from', 'to', 'subject'].every((k) => covered.includes(k))
    );
  });
  check(
    proof,
    'No matching full-message DKIM signature. Use the original incoming reply, check your network and try again.',
  );
  let msg;
  try {
    msg = await simpleParser(raw, {
      skipHtmlToText: true,
      skipTextToHtml: true,
      skipImageLinks: true,
      skipTextLinks: true,
      maxHtmlLengthToParse: 0,
    });
  } catch {
    check(false, 'Unable to read the original reply.');
  }
  check(
    oneAddress(msg.from) === item.email && oneAddress(msg.to) === item.sender,
    'The reply must come from the requested mailbox and be addressed to the selected Gmail sender.',
  );
  check(
    msg.subject?.trim().replace(/^re:\s*/i, '') === subject(item.ref),
    'This reply belongs to another request. Check its subject.',
  );
  const line = msg.text?.trim().split(/\r?\n/)[0]?.trim();
  check(
    line === replyLine(item.ref),
    'The first line must contain the exact confirmation phrase. Quoted messages do not count.',
  );
  check(!msg.attachments?.length, 'Use a plain reply without attachments.');
  return {
    domain,
    method: 'DKIM reply',
    fingerprint: createHash('sha256').update(raw).digest('hex'),
  };
}
function allowedContact(s, email, check) {
  const contact = contactIndex(s.people).get(addressKey(email));
  check(!contact?.blocked, 'This address is suppressed. No confirmation is allowed.');
}
export function createConfirmation({ check, limit, save, lookup, route, now = Date.now }) {
  const working = new Set();
  return async ({ s, id, b, user }) => {
    check(user.owner && !s.demo, 'Only the workspace owner can manage mailbox confirmations.');
    check(b.workspace === id && b.rev === s.rev, 'Workspace changed. Refresh and retry.');
    check(!working.has(id), 'One mailbox check is already running.');
    const list = s.mailboxChecks || [];
    const item = list.find((r) => r.id === b.id);
    limit('proof:' + id, 12);
    working.add(id);
    try {
      if (b.action === 'mailboxStart') {
        check(b.consent === true, 'Confirm permission from the recipient first.');
        const sender = addressParts(b.sender),
          target = addressParts(b.email);
        check(
          sender.domain === 'gmail.com' &&
            !sender.issue &&
            /^[a-z0-9.]+@gmail\.com$/.test(sender.email),
          'Choose the Gmail account you will send from.',
        );
        check(
          !target.issue && target.email === target.key && !target.automated,
          'Enter a supported mailbox address.',
        );
        const gmailId = (e) =>
          e
            .replace(/@googlemail\.com$/, '@gmail.com')
            .replace(/\+[^@]+@/, '@')
            .split('@')[0]
            .replaceAll('.', '');
        check(
          !(
            ['gmail.com', 'googlemail.com'].includes(target.domain) &&
            gmailId(sender.email) === gmailId(target.email)
          ),
          'Choose a separate recipient mailbox.',
        );
        allowedContact(s, target.email, check);
        check(
          !list.some((x) => x.email === target.email && x.ref && x.expires > now()),
          'This address already has a request. Open it below.',
        );
        check(
          list.filter((x) => x.ref && x.expires > now()).length < 10,
          'Finish a pending check before adding another.',
        );
        const [row] = await verifyAddresses([target.email], s.people, route);
        check(row.status === 'Routable', 'A routable domain is required. ' + row.reason);
        const at = now(),
          entry = {
            id: randomUUID(),
            sender: sender.email,
            email: row.email,
            ref: 'RD-' + randomBytes(16).toString('hex'),
            created: at,
            expires: at + day,
          };
        s.confirmationSender = sender.email;
        s.mailboxChecks = [
          entry,
          ...list.filter((r) => r.ref && r.expires > at),
          ...list.filter((r) => activeProof(r, at)),
          ...list.filter((r) => !activeProof(r, at) && (r.confirmed || r.expires <= at)).slice(0, 40),
        ];
        log(s, 'Mailbox check', 'Gmail request prepared', user.email);
        save(id, s);
        return { id: entry.id, reload: true };
      }
      check(item, 'Request unavailable in this workspace.');
      if (b.action === 'mailboxRemove') {
        s.mailboxChecks = list.filter((row) => row.id !== item.id);
        recallScheduled(s, m => m.proofId === item.id);
        log(s, 'Mailbox check', 'Removed one check', user.email);
        save(id, s);
        return { reload: true };
      }
      check(
        b.action === 'mailboxConfirm' && item.ref && !item.confirmed && item.expires > now(),
        'Request expired or already used.',
      );
      allowedContact(s, item.email, check);
      check(
        typeof b.eml === 'string' && b.eml.length < 430000 && /^[A-Za-z0-9+/]+={0,2}$/.test(b.eml),
        'Choose the downloaded .eml file.',
      );
      limit('proof:dns', 48);
      const proof = await signedReply(Buffer.from(b.eml, 'base64'), item, check, lookup);
      check(item.expires > now(), 'Request expired. Start a fresh check.');
      Object.assign(item, proof, { confirmed: now(), referenceHash: referenceHash(item.ref) });
      delete item.ref;
      log(s, 'Mailbox check', 'Signed reply confirmed', user.email);
      save(id, s);
      return { id: item.id, reload: true };
    } finally {
      working.delete(id);
    }
  };
}
export function mailboxView(s, user) {
  const contacts = contactIndex(s.people);
  const checks = (s.mailboxChecks || []).map((item) => {
    const { fingerprint, ref, referenceHash, ...row } = item;
    const blocked = !!contacts.get(addressKey(item.email))?.blocked;
    if (row.confirmed) row.validUntil = row.confirmed + proofLifetime;
    if (user.owner && ref && !blocked && item.expires > Date.now()) row.draft = draftFor(item);
    return { ...row, blocked };
  });
  return {
    mailboxChecks: checks,
    confirmationSender: user.owner
      ? s.confirmationSender || (/^[a-z0-9.]+@gmail\.com$/i.test(user.email) ? user.email : '')
      : '',
  };
}
