import { parse } from 'csv-parse/sync';
import { randomUUID } from 'node:crypto';
import { log } from '../operations.mjs';
import { verifyAddresses, addressKey, contactIndex } from './checks.mjs';

const split = (s) =>
  s
    .split(/[,;\r\n]+/)
    .map((v) => v.trim())
    .filter(Boolean);
export function addressesFrom(b, s, check) {
  let values;
  if (b.source === 'csv') {
    check(
      typeof b.csv === 'string' && Buffer.byteLength(b.csv, 'utf8') <= 200000,
      'Select a CSV up to 200 KB.',
    );
    let input;
    try {
      input = parse(b.csv, {
        bom: true,
        skip_empty_lines: true,
        trim: true,
        max_record_size: 100000,
      });
    } catch {
      check(false, 'Could not read the CSV. Check its columns and quoting.');
    }
    const header = input.shift() || [];
    const column = header.findIndex((x) =>
      ['email', 'emails', 'emailaddress'].includes(x.toLowerCase().replace(/[\s_-]/g, '')),
    );
    check(column >= 0, 'Use an email, emails or email address column.');
    values = input.flatMap((row) => split(row[column]));
  } else if (b.source === 'text') {
    check(typeof b.text === 'string' && b.text.length <= 20000, 'Paste up to 20,000 characters.');
    values = split(b.text);
  } else if (b.source === 'prospects' || b.source === 'leads') {
    const rows = b.source === 'prospects' ? s.people : s.finder?.rows || [];
    check(Array.isArray(b.ids) && b.ids.length <= 50, 'Choose up to 50 contacts.');
    const byId = new Map(rows.map((r) => [r.id, r.email]));
    values = b.ids.map((id) => byId.get(id));
    check(values.every(Boolean), 'A selected address is missing. Refresh the list and try again.');
  } else if (b.source === 'finder') {
    const group = s.emailFinds?.find((g) => g.id === b.report);
    check(group, 'This Email Finder search is no longer available.');
    const matches = new Map(group.sites.flatMap((r) => r.matches.map((m) => [m.id, m.email])));
    check(Array.isArray(b.ids) && b.ids.length <= 50, 'Choose up to 50 addresses.');
    values = b.ids.map((id) => matches.get(id));
    check(values.every(Boolean), 'Choose addresses from this Email Finder search.');
  } else check(false, 'Choose a verification source.');
  check(values.length >= 1 && values.length <= 50, 'Check 1 to 50 addresses at a time.');
  check(
    values.every((v) => v.length <= 320),
    'One entry is too long. Separate addresses with commas or new lines.',
  );
  return values;
}

// A check can predate a prospect's import or a later opt-out. Reconcile
// saved reports with the current workspace whenever the browser reads them.
export function currentReports(s) {
  if (!s.verifications?.length) return [];
  const contacts = contactIndex(s.people);
  return s.verifications.map((report) => ({
    ...report,
    results: report.results.map((row) => {
      const contact = contacts.get(addressKey(row.email));
      if (contact?.blocked)
        return {
          ...row,
          prospect: contact.id,
          status: 'Suppressed',
          score: 0,
          reason: 'This address is suppressed in your workspace.',
        };
      return { ...row, prospect: contact?.id || '' };
    }),
  }));
}

export function createVerifier({ check, limit, save, lookup }) {
  const busy = new Set();
  return async ({ s, id, b, user }) => {
    check(b.workspace === id, 'Refresh to use your current workspace.');
    check(b.rev === s.rev, 'Workspace changed. Refresh and retry.');
    const history = s.verifications || [];
    if (b.action === 'removeVerification') {
      check(user.owner, 'Only the workspace owner can remove reports.');
      check(
        history.some((h) => h.id === b.report),
        'This report is no longer available.',
      );
      s.verifications = history.filter((h) => h.id !== b.report);
      save(id, s);
      return { reload: true };
    }
    check(!s.demo, 'Sign in to a regular workspace to use email verification.');
    check(!busy.has(id), 'A check is already running for this workspace.');
    const values = addressesFrom(b, s, check);
    limit('email-check:' + id, 8);
    limit('email-check:server', 40);
    busy.add(id);
    try {
      const results = await verifyAddresses(values, s.people, lookup);
      const report = {
        id: randomUUID(),
        at: Date.now(),
        source: b.source,
        total: values.length,
        results,
      };
      const byKey = new Map(results.map((row) => [addressKey(row.email), row]));
      for (const p of s.people) {
        const row = byKey.get(addressKey(p.email));
        if (row)
          p.domainCheck = {
            at: report.at,
            email: p.email,
            status: row.status,
            reason: row.reason,
            route: row.route,
            score: row.score,
          };
      }
      s.verifications = [report, ...history].slice(0, 3);
      log(s, 'Email Verifier', results.length + ' unique addresses checked', user.email);
      save(id, s);
      return { report: report.id, reload: true };
    } finally {
      busy.delete(id);
    }
  };
}
