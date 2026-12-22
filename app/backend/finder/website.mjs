import https from 'node:https';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import ipaddr from 'ipaddr.js';
import robotsParser from 'robots-parser';
import { extractFromHtml } from './extract.mjs';

// Only the public website, never a user-supplied port, credentials or query string.
export function websiteUrl(raw) {
  try {
    if (!raw || raw.length > 500 || /[\s\\]/.test(raw)) return;
    const u = new URL(/^[a-z]+:\/\//i.test(raw) ? raw : 'https://' + raw);
    if (!['http:', 'https:'].includes(u.protocol) || u.port || u.username || u.password) return;
    if (
      !u.hostname.includes('.') ||
      isIP(u.hostname) ||
      !/^([a-z0-9-]+\.)+[a-z]{2,63}$/.test(u.hostname) ||
      /\.(localhost|local|internal|home|arpa|lan|onion|invalid|test)$/.test(u.hostname)
    )
      return;
    u.protocol = 'https:';
    u.search = '';
    u.hash = '';
    return u;
  } catch {
    return;
  }
}
export function publicIPv4(ip) {
  return isIP(ip) === 4 && ipaddr.parse(ip).range() === 'unicast' && ip !== '168.63.129.16';
}
async function download(url, signal) {
  // Resolve once per request and pin that public address for TLS. No ambient cookies or automatic redirects.
  const ips = await lookup(url.hostname, { family: 4, all: true });
  if (!ips.length || !ips.every((r) => publicIPv4(r.address))) throw Error('restricted');
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        signal,
        agent: false,
        family: 4,
        autoSelectFamily: false,
        lookup: (_, opts, cb) => cb(null, ips[0].address, 4),
        headers: {
          'User-Agent': 'RelaydeskBot/1.0',
          Accept: 'text/html,text/plain,application/xhtml+xml',
          'Accept-Encoding': 'identity',
        },
      },
      (res) => {
        const status = res.statusCode;
        if (status !== 200) {
          res.destroy();
          resolve({ status, location: res.headers.location });
          return;
        }
        if (
          !/^(text\/(plain|html)|application\/xhtml\+xml)\b/i.test(
            res.headers['content-type'] || '',
          )
        ) {
          res.destroy();
          reject(Error('format'));
          return;
        }
        const chunks = [];
        let size = 0;
        res.on('error', reject);
        res.on('data', (chunk) => {
          if ((size += chunk.length) > 850000) {
            res.destroy(Error('page too large'));
            return;
          }
          chunks.push(chunk);
        });
        res.on('end', () => resolve({ status, body: Buffer.concat(chunks).toString('utf8') }));
      },
    );
    req.on('error', reject);
  });
}
export function siteReader(first, request = download, timeout = 12500) {
  const signal = AbortSignal.timeout(timeout);
  const site = first.hostname.replace(/^www\./, '');
  const rules = new Map();
  async function get(start, robots = false) {
    let url = start;
    for (let i = 0; i < 3; i++) {
      if (!url || url.hostname.replace(/^www\./, '') !== site) throw Error('restricted');
      if (!robots) {
        if (!rules.has(url.origin)) {
          const info = await get(new URL('/robots.txt', url), true);
          const policy = robotsParser(info.url.href, info.body);
          rules.set(url.origin, policy);
        }
        const policy = rules.get(url.origin);
        if (policy.isAllowed(url.href, 'RelaydeskBot') === false)
          throw Object.assign(Error('restricted'), { skipPath: true });
        if (policy.getCrawlDelay('RelaydeskBot') > 0) throw Error('restricted');
      }
      const r = await request(url, signal);
      if (robots && [404, 410].includes(r.status)) return { url, body: '' };
      if (r.status === 200) return { url, body: r.body };
      if ([401, 403, 429].includes(r.status)) throw Error('restricted');
      if (![301, 302, 303, 307, 308].includes(r.status) || !r.location) throw Error('access');
      url = websiteUrl(new URL(r.location, url).href);
    }
    throw Error('redirect');
  }
  return (url) => get(url);
}
export async function research(row, request = download) {
  const first = websiteUrl(row.website);
  if (!first) return { siteStatus: 'No website' };
  const get = siteReader(first, request);
  try {
    const home = await get(first);
    const info = extractFromHtml(home.body, home.url.href);
    const pages=[];
    const capture=(page,parsed)=>pages.push({source:page.url.href,text:parsed.researchText,emails:parsed.emails.slice(0,12),at:Date.now()});
    capture(home,info);
    let extra;
    if (info.contactLinks[0]) {
      try {
        const link = await get(websiteUrl(info.contactLinks[0]));
        extra = extractFromHtml(link.body, link.url.href);
        capture(link,extra);
      } catch {
        /* Keep the data from the home page. */
      }
    }
    const emails = [...new Set([...row.emails, ...info.emails, ...(extra?.emails || [])])].slice(
      0,
      8,
    );
    const phone = row.phone || info.phones[0] || extra?.phones[0] || '';
    return {
      pages,
      emails,
      email: row.email || emails[0] || '',
      phone: phone.slice(0, 80),
      description: info.description || row.description || extra?.description || '',
      siteStatus: emails.length ? 'Website checked' : 'No published email',
    };
  } catch (err) {
    return {
      siteStatus: err.message === 'restricted' ? 'Access restricted' : 'Website unavailable',
    };
  }
}
