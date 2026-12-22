import { readFileSync } from 'node:fs';
import { domainToASCII } from 'node:url';
import { Resolver } from 'node:dns/promises';
import { isIP } from 'node:net';
import ipaddr from 'ipaddr.js';

// CC0 snapshot from disposable-email-domains/disposable-email-domains,
// c08bf2d289b45ef756e28f47f25d0b4ebc0dffe4. See LICENSE.txt in this folder.
const disposable = new Set(
  readFileSync(new URL('disposable.txt', import.meta.url), 'utf8')
    .trim()
    .split(/\r?\n/),
);
const reserved = /\.(localhost|local|internal|invalid|test|example|onion|home|arpa|lan|corp)$/i;
const hostOK = (h) =>
  h.length <= 253 &&
  h.includes('.') &&
  !isIP(h) &&
  !reserved.test(h) &&
  /(?:\.[a-z]{2,63}|\.xn--[a-z0-9-]+)$/.test(h) &&
  h.split('.').every((x) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(x));
const listed = (domain) => {
  const parts = domain.split('.');
  for (let i = 0; i < parts.length - 1; i++)
    if (disposable.has(parts.slice(i).join('.'))) return true;
  return false;
};
const result = (status, score, reason, route) => ({ status, score, reason, route });
const failed = (msg) => result('Invalid', 0, msg, 'Not checked');
const unknown = (msg) => result('Unknown', null, msg, 'Inconclusive');
const normalizeDomain = (domain) => {
  if (!domain || /[^\p{L}\p{M}\p{N}.-]/u.test(domain)) return '';
  return domainToASCII(domain.toLowerCase());
};
export function addressParts(value) {
  const email = String(value || '')
    .trim()
    .toLowerCase();
  const at = email.lastIndexOf('@');
  if (at < 1 || at === email.length - 1)
    return { email, issue: failed('Enter an address with a name and a domain separated by @.') };
  const local = email.slice(0, at),
    raw = email.slice(at + 1);
  if (/^".*"$/.test(local) || /[^\x00-\x7f]/.test(local) || /^\[.*\]$/.test(raw)) {
    return {
      email,
      issue: result('Review', null, 'This address format needs a manual check.', 'Not checked'),
    };
  }
  if (
    !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(local) ||
    local.length > 64 ||
    local.startsWith('.') ||
    local.endsWith('.') ||
    local.includes('..')
  )
    return { email, issue: failed('The part before @ is malformed or too long.') };
  const domain = normalizeDomain(raw);
  if (!hostOK(domain) || local.length + domain.length + 1 > 254)
    return {
      email,
      issue: failed('Use a complete public domain and an address of up to 254 bytes.'),
    };
  const key = local + '@' + domain;
  return {
    email,
    key,
    domain,
    role: /^(info|support|contact|sales|office|admin|help|hello|marketing|billing|team|jobs|hr|service)$/.test(
      local,
    ),
    automated: /^(no[._-]?reply|do[._-]?not[._-]?reply|mailer-daemon)(?:[+._-]|$)/.test(local),
  };
}
export function addressKey(email) {
  const p = addressParts(email);
  return p.key || p.email;
}
const noData = (e) => ['ENODATA', 'ENOTFOUND'].includes(e?.code);
async function hostState(dns, domain) {
  const answers = await Promise.allSettled([dns.resolve4(domain), dns.resolve6(domain)]);
  let uncertain = false;
  for (const item of answers) {
    if (item.status === 'rejected') {
      if (!noData(item.reason)) uncertain = true;
      continue;
    }
    for (const ip of item.value) {
      if (isIP(ip) && ipaddr.process(ip).range() === 'unicast') return 'public';
      uncertain = true;
    }
  }
  return uncertain ? 'unknown' : 'absent';
}
export async function routeFor(domain, dns) {
  // Only DNS is queried. Never open a socket to an advertised mail host.
  let records;
  try {
    records = await dns.resolveMx(domain);
  } catch (err) {
    if (err.code === 'ENOTFOUND')
      return result('Invalid', 0, 'The domain does not exist.', 'No domain');
    if (err.code !== 'ENODATA')
      return unknown('The DNS lookup failed or timed out. Try again later.');
    records = [];
  }
  if (!records.length) {
    // RFC 5321 section 5.1: no explicit MX may still mean an implicit address fallback.
    const fallback = await hostState(dns, domain);
    if (fallback === 'public')
      return result(
        'Review',
        50,
        'No explicit MX. A public domain address exists, so mail routing is uncertain.',
        'Address fallback',
      );
    if (fallback === 'unknown')
      return unknown('Could not confirm a public mail route. Try again later.');
    return result(
      'Invalid',
      0,
      'The domain has no mail exchanger or address fallback.',
      'No mail route',
    );
  }
  // RFC 7505: a single priority-zero exchanger of "." explicitly refuses mail.
  const nil = (r) => r.exchange === '' || r.exchange === '.';
  if (records.length === 1 && records[0].priority === 0 && nil(records[0]))
    return result('Invalid', 0, 'This domain explicitly declines email.', 'Null MX');
  if (records.some(nil)) return unknown('The domain publishes inconsistent mail records.');
  const hosts = [
    ...new Set(
      records
        .sort((a, b) => a.priority - b.priority)
        .map((r) => String(r.exchange).toLowerCase().replace(/\.$/, '')),
    ),
  ];
  const usable = hosts.filter(hostOK);
  if (!usable.length) return unknown('No usable public mail server name was returned.');
  const states = await Promise.all(usable.slice(0, 3).map((h) => hostState(dns, h)));
  if (states.includes('public'))
    return result(
      'Routable',
      80,
      'A published mail server resolves to a public address. Mailbox existence is unconfirmed.',
      'MX found',
    );
  if (states.includes('unknown') || hosts.length > states.length)
    return unknown('The mail server could not be confirmed. Try again later.');
  return result(
    'Invalid',
    0,
    'None of the published mail servers has an address.',
    'Unresolved MX',
  );
}
async function lookupRoute(domain) {
  const dns = new Resolver({ timeout: 1800, tries: 2 });
  const timer = setTimeout(() => dns.cancel(), 5500);
  try {
    return await routeFor(domain, dns);
  } catch {
    return unknown('Domain lookup unavailable. Try again later.');
  } finally {
    clearTimeout(timer);
  }
}
export function contactIndex(people) {
  const contacts = new Map();
  for (const person of people) {
    const key = addressKey(person.email);
    if (!contacts.has(key) || person.blocked) contacts.set(key, person);
  }
  return contacts;
}
export async function verifyAddresses(values, people = [], lookup = lookupRoute) {
  const contacts = contactIndex(people);
  const seen = new Map(),
    domains = new Set(),
    results = [];
  for (const value of values) {
    const p = addressParts(value),
      key = p.key || p.email;
    if (seen.has(key)) {
      seen.get(key).copies++;
      continue;
    }
    const saved = contacts.get(key);
    const isDisposable = !!p.domain && listed(p.domain);
    const row = {
      email: p.email,
      domain: p.domain || '',
      role: !!p.role,
      disposable: isDisposable,
      prospect: saved?.id || '',
      copies: 1,
    };
    if (saved?.blocked)
      Object.assign(
        row,
        result('Suppressed', 0, 'This address is suppressed in your workspace.', 'Not checked'),
      );
    else if (p.issue) Object.assign(row, p.issue);
    else if (isDisposable)
      Object.assign(
        row,
        result(
          'Disposable',
          20,
          'The domain appears on the local temporary email list.',
          'Not checked',
        ),
      );
    else if (p.automated)
      Object.assign(
        row,
        result(
          'Review',
          20,
          'This looks like an automated sender. Find a monitored address.',
          'Not checked',
        ),
      );
    else domains.add(p.domain);
    seen.set(key, row);
    results.push(row);
  }
  const pending = [...domains],
    routes = new Map(),
    deadline = Date.now() + 22000;
  async function worker() {
    while (pending.length) {
      const domain = pending.shift();
      if (Date.now() > deadline) {
        routes.set(domain, unknown('Batch time limit reached. Retry in a smaller group.'));
        continue;
      }
      try {
        routes.set(domain, await lookup(domain));
      } catch {
        routes.set(domain, unknown('DNS unavailable. Try again later.'));
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(domains.size, 6) }, worker));
  for (const row of results) {
    if (!row.status) Object.assign(row, routes.get(row.domain));
  }
  return results;
}
