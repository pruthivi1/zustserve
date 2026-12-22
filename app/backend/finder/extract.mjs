// Adapted from site-extract.ts and website-scraper.ts by Abdul Aziz (MIT).
// Commit 75f0a101863e036731a5489f551e751ad04ff35e. See NOTICE.txt.
import {parse} from 'parse5';
function decodeSafe(v) {
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
}
export const EMAIL_REGEX =
  /[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*/g;
export const PHONE_REGEX =
  /(?:\+\d{1,3}[\s.-]?)?(?:\(\d{1,4}\)[\s.-]?)?\d{1,4}(?:[\s.-]\d{1,4}){1,4}/g;
const EXCLUDED_EMAIL_DOMAINS = [
  'example.com',
  'test.com',
  'email.com',
  'domain.com',
  'yourdomain.com',
  'sentry.io',
  'wixpress.com',
  'googleusercontent.com',
  'sentry-next.wixpress.com',
  'webpkgcache.com',
  'googletagmanager.com',
  'googleapis.com',
];
export const SOCIAL_DOMAINS = [
  'facebook.com',
  'instagram.com',
  'linkedin.com',
  'twitter.com',
  'x.com',
  'wa.me',
  'whatsapp.com',
  'youtube.com',
  'tiktok.com',
  'pinterest.com',
  'snapchat.com',
  'yelp.com',
  'tripadvisor.com',
];
export const CONTACT_PATH_HINTS = [
  'contact',
  'contacto',
  'kontakt',
  'contatto',
  'contato',
  'about',
  'about-us',
  'company',
  'imprint',
  'impressum',
  'legal',
  'footer',
  'get-in-touch',
  'reach-us',
  'info',
  'support',
  'enquire',
  'inquiry',
  'kontakta',
  'kontakte',
  'connexion',
  'contactez',
  'contattate',
  'iletişim',
  'kontak',
  'contactenos',
];
export function dedupeValidEmails(raw, exact = false) {
  const seen = new Set();
  const result = [];
  for (const email of raw) {
    let normalized = email.trim().toLowerCase();
    if (!exact) normalized = normalized.replace(/@www\./, '@');
    if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[a-z]{2,63}$/i.test(normalized) || seen.has(normalized))
      continue;
    const parts = normalized.split('@');
    if (parts.length !== 2) continue;
    const [local, domain] = parts;
    if (!local || !domain) continue;
    if (local.length > 64 || domain.length > 253) continue;
    if (!domain.includes('.')) continue;
    const tld = domain.split('.').pop() || '';
    if (tld.length < 2) continue;
    if (EXCLUDED_EMAIL_DOMAINS.some((d) => domain === d || domain.endsWith('.' + d))) continue;
    if (/\.(png|jpg|jpeg|gif|svg|webp|css|js|ico|woff|ttf)$/i.test(normalized)) continue;
    if (/^\d[\d.]*@/.test(normalized)) continue;
    if (/^(no-?reply|do-?not-?reply|mailer-daemon)(?![a-z])/i.test(local)) continue;
    if (/^[0-9a-f]{24,}$/i.test(local)) continue;
    seen.add(normalized);
    result.push(normalized);
  }
  return result;
}
export function dedupePhones(raw) {
  const seen = new Set();
  const result = [];
  for (const phone of raw) {
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 7 || digits.length > 15) continue;
    if (/^(\d)\1+$/.test(digits)) continue;
    if (digits.length === 4 && parseInt(digits) >= 1900 && parseInt(digits) <= 2100) continue;
    const key = phone.startsWith('+') ? '+' + digits : digits;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(phone.replace(/\s+/g, ' ').trim());
  }
  return result;
}
function resolve(href, base) {
  try {
    return new URL(href, base).href;
  } catch {
    return null;
  }
}
function isSocial(url) {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    return SOCIAL_DOMAINS.some((d) => host === d || host.endsWith('.' + d));
  } catch {
    return false;
  }
}
function collectJsonLd(node, acc) {
  if (Array.isArray(node)) {
    for (const n of node) collectJsonLd(n, acc);
    return;
  }
  if (!node || typeof node !== 'object') return;
  const o = node;
  const str = (v) =>
    typeof v === 'string' ? [v] : Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  for (const e of str(o.email)) acc.emails.push(e.replace(/^mailto:/i, ''));
  for (const t of str(o.telephone)) acc.phones.push(t);
  for (const s of str(o.sameAs)) if (isSocial(s)) acc.socials.push(s);
  if (!acc.description && typeof o.description === 'string') acc.description = o.description;
  for (const v of Object.values(o)) if (v && typeof v === 'object') collectJsonLd(v, acc);
}
export function extractFromHtml(html, pageUrl, detailed = false) {
  // Collect page elements in document order without evaluating CSS selectors.
  const links=[], fields=[], structured=[], paragraphs=[], body=[];
  let meta='', og='';
  const stack=[{node:parse(html),visible:false}];
  const excluded=new Set(['script','style','noscript','template','svg']);
  while(stack.length){
    const {node,visible,link,paragraph}=stack.pop();
    const tag=node.tagName;
    if(node.nodeName==='#text'){
      if(visible)body.push(node.value);
      if(link)link.text+=node.value;
      if(paragraph)paragraph.text+=node.value;
      continue;
    }
    const attr=Object.fromEntries((node.attrs||[]).map(a=>[a.name,a.value]));
    if(tag==='script' && attr.type?.toLowerCase()==='application/ld+json')
      structured.push(node.childNodes.map(n=>n.value||'').join(''));
    if(excluded.has(tag))continue;
    if(tag==='meta'){
      if(attr.name?.toLowerCase()==='description')meta ||= attr.content?.trim()||'';
      if(attr.property?.toLowerCase()==='og:description')og ||= attr.content?.trim()||'';
    }
    for(const key of ['data-email','data-mail','data-contact','data-contact-email'])
      if(attr[key]?.includes('@'))fields.push(attr[key].trim());
    let anchor=link, para=paragraph;
    if(tag==='a' && attr.href){
      anchor={href:attr.href,text:''};
      links.push(anchor);
    }
    if(tag==='p'){
      para={text:''};
      paragraphs.push(para);
    }
    for(let i=(node.childNodes?.length||0)-1;i>=0;i--)
      stack.push({node:node.childNodes[i],visible:visible||tag==='body',link:anchor,paragraph:para});
  }
  const emails = [];
  const phones = [];
  const socials = [];
  const contactLinks = [];
  let origin = '';
  try {
    origin = new URL(pageUrl).origin;
  } catch {}
  const ld = {
    emails: [],
    phones: [],
    socials: [],
    description: '',
  };
  for(const raw of structured){
    try{collectJsonLd(JSON.parse(raw),ld);}catch{}
  }
  const evidence = new Map();
  const collect = (items, method) => {
    emails.push(...items);
    if (detailed)
      for (const e of dedupeValidEmails(items, true)) if (!evidence.has(e)) evidence.set(e, method);
  };
  collect(ld.emails, 'Structured data');
  phones.push(...ld.phones);
  socials.push(...ld.socials);
  for(const {href} of links){
    if(/^mailto:/i.test(href)){
      const decoded=decodeSafe(href.slice(7).split('?')[0].trim());
      if(decoded.includes('@'))collect(decoded.split(/[,;]/),'Email link');
    }else if(/^tel:/i.test(href) && href.slice(4).trim()){
      phones.push(decodeSafe(href.slice(4).trim()));
    }
  }
  for(const value of fields)collect([value],'Contact field');
  const bodyText=body.join(' ').replace(/\s+/g,' ').trim();
  emails.push(
    ...(bodyText.replace(/\S{320,}/g, ' ').match(new RegExp(EMAIL_REGEX.source, 'g')) ?? []),
  );
  for (const raw of bodyText.match(new RegExp(PHONE_REGEX.source, 'g')) ?? []) {
    const digits = raw.replace(/\D/g, '');
    if (digits.length >= 7 && digits.length <= 15) phones.push(raw.trim());
  }
  const seenContact = new Set();
  links.forEach(({href,text:label})=>{
    if (!href || href.startsWith('#') || /^(javascript|mailto|tel):/i.test(href)) return;
    const abs = resolve(href, pageUrl);
    if (!abs) return;
    if (/^https?:/.test(abs) && isSocial(abs)) {
      socials.push(abs);
      return;
    }
    if (!origin || !(new URL(abs).origin === origin)) return;
    const pathPart = new URL(abs).pathname.toLowerCase();
    const last = pathPart.split('/').filter(Boolean).pop() ?? '';
    const text = label.trim().toLowerCase();
    const matches = (hints) =>
      hints.some(
        (h) =>
          last === h ||
          last.startsWith(h + '-') ||
          last.startsWith(h + '.') ||
          pathPart.includes(`/${h}/`),
      ) || hints.some((h) => text === h || text === `${h} us`);
    const clean = abs.split('#')[0];
    if (
      (matches(CONTACT_PATH_HINTS) || matches(['team','our-team','management','leadership']) ||
        (detailed &&
          matches([
            'team',
            'sales',
            'enquiries',
            'our-team',
            'staff',
            'people',
            'office',
            'locations',
          ]))) &&
      !seenContact.has(clean)
    ) {
      seenContact.add(clean);
      contactLinks.push(clean);
    }
  });
  let description=meta||og||ld.description.trim();
  if(!description){
    for(const {text} of paragraphs){
      const t=text.replace(/\s+/g,' ').trim();
      if(t.length>40 && t.length<500){description=t;break;}
    }
  }
  return {
    researchText: bodyText.slice(0,5000),
    emails: dedupeValidEmails(emails, detailed),
    ...(detailed ? { evidence } : {}),
    phones: dedupePhones(phones),
    description: description.slice(0, 500),
    contactLinks: contactLinks.slice(0, detailed ? 20 : 3),
  };
}
