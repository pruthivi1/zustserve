import { randomUUID } from 'node:crypto';
import { websiteUrl, siteReader } from './website.mjs';
import { dedupeValidEmails, extractFromHtml } from './extract.mjs';
import { log } from '../operations.mjs';

// Adapted from Scout's published-text extraction and domain filters (MIT, see NOTICE.txt).
// A match is evidence of publication only. It never sets the CRM verification verdict.
const ignored = ['youremail.com', 'w3.org', 'schema.org', 'gravatar.com', 'wordpress.com'];
const valid = (address) => {
  const [local, host] = address.split('@');
  return (
    Boolean(host) &&
    address.length <= 254 &&
    !address.includes('..') &&
    !/^\.|\.$/.test(local) &&
    /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/i.test(local) &&
    host.split('.').every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label)) &&
    !ignored.some((d) => host === d || host.endsWith('.' + d))
  );
};
export function textAddresses(text) {
  const matches =
    text.replace(/\S{320,}/g, ' ').match(/[a-z0-9._%+'-]+@[a-z0-9.-]+\.[a-z]{2,63}\b/gi) || [];
  return dedupeValidEmails(matches, true).filter(valid);
}
const hostOf = (u) => u.hostname.replace(/^www\./, '');
const kind = (local) => {
  if (
    /^(sales|business|partnerships|enquiries|inquiries|bookings|orders|reservations|marketing|bizdev|events)$/.test(
      local,
    )
  )
    return 'Business';
  if (/^(info|contact|hello|office|team|admin|mail|reception|hi|general|enquiry)$/.test(local))
    return 'General';
  if (/^(support|help|service|care|customerservice|helpdesk)$/.test(local)) return 'Support';
  if (
    /^(privacy|abuse|legal|security|postmaster|dpo|webmaster|compliance|jobs|careers|hr)$/.test(
      local,
    )
  )
    return 'Specialized';
  return 'Other';
};
const tokens = (s) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 1);
function rank(site, items) {
  const host = site.website && hostOf(new URL(site.website)),
    parts = tokens(site.contact || '');
  for (const candidate of items) {
    const [local, domain] = candidate.email.split('@');
    candidate.kind = kind(local.split('+')[0]);
    const slug = local.split('+')[0].replace(/[._-]/g, '');
    candidate.nameMatch = Boolean(
      parts.length && candidate.kind === 'Other' && parts.every((p) => slug.includes(p)),
    );
    candidate.onDomain = host ? domain === host || domain.endsWith('.' + host) : null;
  }
  const weight = (r) =>
    Number(r.nameMatch) * 100 +
    Number(r.onDomain) * 15 +
    { Business: 8, General: 7, Other: 3, Support: 2, Specialized: -25 }[r.kind] +
    Math.min(r.sources.length, 3);
  return items.sort((a, b) => weight(b) - weight(a) || a.email.localeCompare(b.email)).slice(0, 15);
}
function pageOrder(url) {
  const p = url.pathname.toLowerCase();
  return /contact|enquir|sales|get-in-touch|reach-us/.test(p)
    ? 0
    : /team|staff|people/.test(p)
      ? 1
      : /about/.test(p)
        ? 2
        : 3;
}
export async function inspectWebsite(site, request) {
  const first = websiteUrl(site.website);
  if (!first) return { ...site, pages: [], matches: [], status: 'No website' };
  const get = siteReader(first, request, 15000);
  const byEmail = new Map(),
    pages = [],
    tried = new Set();
  let failures = 0,
    status = '';
  async function visit(url) {
    const page = await get(url);
    if (pages.includes(page.url.href)) return [];
    const info = extractFromHtml(page.body, page.url.href, true);
    const position = pages.push(page.url.href) - 1;
    for (const value of info.emails) {
      if (!valid(value)) continue;
      if (!byEmail.has(value)) byEmail.set(value, { id: randomUUID(), email: value, sources: [] });
      byEmail
        .get(value)
        .sources.push({ page: position, method: info.evidence.get(value) || 'Page text' });
    }
    return info.contactLinks;
  }
  try {
    tried.add(first.href);
    const links = await visit(first);
    const next = links
      .map(websiteUrl)
      .filter(
        (url) =>
          url && url.pathname !== '/' && !/\.(pdf|png|jpg|svg|zip|docx?)$/i.test(url.pathname),
      )
      .sort((x, y) => pageOrder(x) - pageOrder(y));
    for (const url of next) {
      if (tried.size >= 4) break;
      if (tried.has(url.href) || pages.includes(url.href)) continue;
      tried.add(url.href);
      try {
        await visit(url);
      } catch (err) {
        if (err.skipPath) {
          tried.delete(url.href);
          continue;
        }
        failures++;
        if (err.message === 'restricted' || err.name === 'TimeoutError') break;
      }
    }
    status = failures ? 'Partial results' : byEmail.size ? 'Checked' : 'No email found';
  } catch (err) {
    status = err.message === 'restricted' ? 'Access restricted' : 'Website unavailable';
  }
  return { ...site, pages, matches: rank(site, [...byEmail.values()]), status, failures };
}
function asText(b, str, check) {
  check(
    typeof b.text === 'string' && b.text.trim() && b.text.length <= 50000,
    'Paste up to 50,000 characters of contact text.',
  );
  const site = {
    company: str(b.company, 160),
    website: '',
    contact: str(b.contact, 100),
    pages: [],
    status: 'Text checked',
  };
  const items = textAddresses(b.text).map((email) => ({
    id: randomUUID(),
    email,
    sources: [{ page: null, method: 'Pasted text' }],
  }));
  site.matches = rank(site, items);
  if (!items.length) site.status = 'No email found';
  return site;
}
export function createEmailFinder({ env, check, limit, person, str, save, canResearch, request }) {
  const busy = new Set();
  return async ({ b, s, id, user, pro }) => {
    check(b.workspace === id, 'Refresh to use your current workspace.');
    check(b.rev === s.rev, 'Workspace changed. Refresh and retry.');
    const history = s.emailFinds || [];
    const report = history.find((g) => g.id === b.report);
    const response = { reload: true };
    if (b.action === 'emailFind') {
      check(!busy.has(id), 'A website search is already in progress.');
      const group = { id: randomUUID(), at: Date.now(), sites: [], mode: b.mode };
      if (b.mode === 'text') {
        limit('email-text:' + id, 20);
        group.sites = [asText(b, str, check)];
        group.title = group.sites[0].company || 'Pasted text';
      } else {
        check(
          user.owner && !s.demo && canResearch(env),
          'Website searches require an owner with website research enabled.',
        );
        const inputs = [];
        if (b.mode === 'list') {
          const ids = Array.isArray(b.ids) ? [...new Set(b.ids)] : [];
          check(ids.length >= 1 && ids.length <= 6, 'Select one to six businesses with websites.');
          for (const leadId of ids) {
            const row = s.finder?.rows.find((r) => r.id === leadId);
            check(
              row && websiteUrl(row.website),
              'Check the business list and select rows with websites.',
            );
            inputs.push({
              leadId,
              website: row.website,
              company: row.company,
              contact: row.name || '',
            });
          }
          group.title = inputs.length === 1 ? inputs[0].company : inputs.length + ' businesses';
        } else {
          check(b.mode === 'site', 'Choose a search type.');
          const url = websiteUrl(str(b.website, 501));
          check(url, 'Enter a public company domain or HTTPS page.');
          inputs.push({
            website: url.href,
            company: str(b.company, 160),
            contact: str(b.contact, 100),
          });
          group.title = inputs[0].company || hostOf(url);
        }
        limit('lead-sites:' + id, 4);
        busy.add(id);
        try {
          // Reuse identical site visits within this batch without mixing the leads' contact names.
          const fetched = new Map();
          let pos = 0;
          const worker = async () => {
            while (pos < inputs.length) {
              const index = pos++,
                item = inputs[index];
              if (!fetched.has(item.website))
                fetched.set(item.website, inspectWebsite(item, request));
              const found = await fetched.get(item.website);
              const matches = rank(
                item,
                found.matches.map((m) => ({ ...m, id: randomUUID() })),
              );
              group.sites[index] = { ...found, ...item, matches };
            }
          };
          await Promise.all([worker(), worker()]);
        } finally {
          busy.delete(id);
        }
      }
      s.emailFinds = [group, ...history].slice(0, 5);
      response.report = group.id;
      log(
        s,
        'Email Finder search',
        group.sites.reduce((n, r) => n + r.matches.length, 0) + ' addresses found',
        user.email,
      );
    } else if (b.action === 'emailForget') {
      check(report && (user.owner || s.demo), 'Only the owner can remove saved searches.');
      s.emailFinds = history.filter((g) => g !== report);
    } else {
      check(b.action === 'emailKeep' && report, 'That search is no longer available.');
      const site = report.sites.find((r) => r.matches.some((m) => m.id === b.match));
      const candidate = site?.matches.find((r) => r.id === b.match);
      check(candidate, 'Choose an email from this workspace.');
      const address = candidate.email;
      const existing = s.people.find((p) => p.email === address);
      check(
        !existing,
        existing?.blocked ? 'This address is suppressed.' : 'This email is already in Prospects.',
      );
      const source = {
        at: report.at,
        method: candidate.sources[0].method,
        url: site.pages[candidate.sources[0].page] || '',
      };
      const row =
        site.leadId &&
        s.finder?.rows.find(
          (r) => r.id === site.leadId && r.website === site.website && r.company === site.company,
        );
      const name = str(b.name, 100);
      if (b.target === 'lead') {
        check(row, 'This business has changed. Start a new search from Lead Finder.');
        check(
          !row.email || row.email === address || b.replace === true,
          'Confirm the existing email change.',
        );
        if (row.email && row.email !== address) row.note = '';
        row.email = address;
        row.name = name;
        row.emailSource = source;
        row.emails = [...new Set([address, ...row.emails])].slice(0, 8);
        response.notice = 'Saved to Lead Finder';
        log(s, 'Lead email updated', row.company, user.email);
      } else {
        check(b.target === 'prospect', 'Choose where to save the email.');
        check(s.people.length < (pro ? 5000 : 100), 'Prospect limit reached.');
        const company = str(b.company, 200);
        check(company, 'Enter the business name.');
        const p = person(name || 'Team', address, company);
        Object.assign(p, { website: site.website, source: 'Email Finder', emailSource: source });
        if (row && company === row.company)
          Object.assign(p, {
            industry: row.industry,
            phone: row.phone,
            businessAddress: row.address,
            osm: row.osm,
            description: row.description,
            leadFit: row.ai,
          });
        s.people.unshift(p);
        response.added = p.id;
        response.notice = 'Added to Prospects';
        log(s, 'Prospect added from Email Finder', p.company, user.email);
      }
    }
    save(id, s);
    return response;
  };
}
