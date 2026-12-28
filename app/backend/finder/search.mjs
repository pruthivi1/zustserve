import { cityHints, center, distance } from './locations.mjs';
import { inBangalore, inRegion, localSearch } from './local-map.mjs';
export { cityHints };
import { randomUUID } from 'node:crypto';
import { parse } from 'csv-parse/sync';
import { dedupeValidEmails, dedupePhones } from './extract.mjs';
import { websiteUrl } from './website.mjs';

const categories = {
  Dentists: 'amenity=dentist',
  Clinics: 'amenity=clinic',
  Doctors: 'amenity=doctors',
  Hospitals: 'amenity=hospital',
  Pharmacies: 'amenity=pharmacy',
  Restaurants: 'amenity=restaurant',
  Cafés: 'amenity=cafe',
  Bakeries: 'shop=bakery',
  Hotels: 'tourism=hotel',
  Gyms: 'leisure=fitness_centre',
  'Hair salons': 'shop=hairdresser',
  'Beauty salons': 'shop=beauty',
  'Car repair': 'shop=car_repair',
  'Real estate': 'office=estate_agent',
  'IT companies': 'office=it',
  'Law firms': 'office=lawyer',
  Accountants: 'office=accountant',
  Architects: 'office=architect',
  Schools: 'amenity=school',
  Supermarkets: 'shop=supermarket',
  Banks: 'amenity=bank',
  Veterinarians: 'amenity=veterinary',
  Plumbers: 'craft=plumber',
  Electricians: 'craft=electrician',
  Clothing: 'shop=clothes',
  Florists: 'shop=florist',
  'Fast food': 'amenity=fast_food',
  'Car dealers': 'shop=car',
};
export const industries = Object.keys(categories);
const clean = (v, limit = 200) =>
  String(v ?? '')
    .replace(/[\u0000-\u001f]/g, ' ')
    .trim()
    .slice(0, limit);
const norm = (v) =>
  clean(v).toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ');
function make(row) {
  const raw = clean(row.website, 450);
  const emails = dedupeValidEmails(clean(row.emails, 3200).split(/[,;\s|]+/)).slice(0, 8);
  return {
    id: randomUUID(),
    company: clean(row.company),
    industry: clean(row.industry, 100),
    address: clean(row.address, 260),
    website: websiteUrl(raw)?.href || '',
    emails,
    email: emails[0] || '',
    phone: dedupePhones(clean(row.phone, 200).split(/[,;|]/))[0] || '',
    name: clean(row.name, 100),
    description: clean(row.description, 480),
    osm: row.osm || '',
    ...(row.near ? { near: clean(row.near, 70) } : {}),
    ...(Number.isFinite(row.km) ? { meters: Math.round(row.km * 1000) } : {}),
  };
}
export function batch(input, label, source, limit = 100) {
  const rows = [],
    keys = new Set();
  let duplicates = 0,
    skipped = 0;
  for (const item of input) {
    const r = make(item);
    if (!r.company) {
      skipped++;
      continue;
    }
    const ids = [norm(r.company) + '|' + norm(r.address), ...r.emails.map((e) => 'mail:' + e)];
    if (r.website)
      ids.push(norm(r.company) + '|' + new URL(r.website).hostname.replace(/^www\./, ''));
    // Branches with separate OSM IDs can share a brand, URL or central contact.
    if (r.osm) ids.splice(0, ids.length, 'osm:' + r.osm);
    if (ids.some((k) => keys.has(k))) {
      duplicates++;
      continue;
    }
    if (rows.length >= limit) {
      skipped++;
      continue;
    }
    for (const k of ids) keys.add(k);
    rows.push(r);
  }
  return { rows, label, source, duplicates, skipped, at: Date.now() };
}
export function readExport(csv, check) {
  check(typeof csv === 'string' && csv.length <= 400000, 'Choose a CSV of up to 400 KB.');
  let raw;
  try {
    raw = parse(csv, {
      bom: true,
      skip_empty_lines: true,
      trim: true,
      columns: (h) => h.map((x) => x.toLowerCase().trim()),
      max_record_size: 150000,
    });
  } catch {
    check(false, 'Check the CSV column count and quoting. Use a UTF-8 comma-separated file.');
  }
  check(raw.length > 0 && raw.length <= 1000, 'Choose a file with 1–1,000 rows.');
  check(
    ['title', 'company', 'name', 'business name'].some((k) => Object.hasOwn(raw[0], k)),
    'Use a title, company or name column for the business.',
  );
  const result = batch(
    raw.map((r) => ({
      company: r.title || r.company || r['business name'] || r.name,
      name: r.company && r.name && r.company !== r.name ? r.name : r['contact name'],
      industry: r.category || r.industry,
      website: r.website || r.url,
      address: r.address || r.city,
      phone: r.phone || r.website_phones,
      emails: r.emails || r.email,
      description: r.website_description || r.description,
    })),
    'Imported businesses',
    'CSV',
  );
  check(result.rows.length, 'No company names found. Check the file.');
  return result;
}
const cache = new Map(),
  unavailable = new Map();
export async function searchBusinesses(b, env, check) {
  const c = center(b.city, check),
    radius = Number(b.radius),
    limit = Number(b.count);
  check(
    [1, 3, 5, 10, 20].includes(radius) && [10, 25, 50, 100].includes(limit),
    'Select a radius and result limit.',
  );
  const name = clean(b.category, 75);
  const tag = Object.hasOwn(categories, name) ? categories[name] : name;
  check(
    /^(amenity|shop|office|tourism|craft|leisure|healthcare)=[a-z0-9_]{1,45}$/.test(tag),
    'Choose a business category or enter an OpenStreetMap tag such as shop=furniture.',
  );
  const [key, value] = tag.split('=');

  const byName = b.lookup === 'name';
  const term = byName ? clean(b.term, 65) : '';
  if (byName)
    check(term.length >= 2 && /[\p{L}\d]/u.test(term), 'Enter a business name or part of a name.');
  const title = term || name;
  const within = inRegion(c);
  const useLocal = within && !(byName ? env.LEAD_PHOTON_URL : env.LEAD_OVERPASS_URL);
  if (useLocal) {
    const snapshot = localSearch(c, radius, key, value, term);
    if (snapshot.elements.length) {
      return mapList(
        snapshot.elements,
        c,
        radius,
        name,
        title,
        limit,
        'OpenStreetMap · Karnataka · ' + snapshot.date,
        check, b.order === 'contacts',
      );
    }
    if (inBangalore(c) || c.region === 'Karnataka') {
      check(
        false,
        'No matching businesses in the Karnataka map extract for this area. Try a larger radius, a nearby locality or a different category.',
      );
    }
  }
  if (byName) return namedPlaces(c, radius, key, value, name, term, env, check);
  const query = `[out:json][timeout:12];nwr["${key}"="${value}"]["name"](around:${radius * 1000},${c.lat},${c.lon});out center ${Math.min(limit * 3, 300)};`;
  const endpoints = env.LEAD_OVERPASS_URL
    ? [env.LEAD_OVERPASS_URL]
    : [
        'https://overpass.private.coffee/api/interpreter',
        'https://maps.vk.com/osm/tools/overpass/api/interpreter',
      ];
  const cacheKey = JSON.stringify([endpoints, query]);
  const entry = cache.get(cacheKey);
  let elements = entry?.expiry > Date.now() ? entry.elements : null;
  const failures = [];
  if (!elements)
    for (const endpoint of endpoints) {
      try {
        if (!env.LEAD_OVERPASS_URL && unavailable.get(endpoint) > Date.now()) {
          failures.push('cooldown');
          continue;
        }
        const url = new URL(endpoint);
        url.searchParams.set('data', query);
        const r = await fetch(url, {
          redirect: 'manual',
          headers: {
            Accept: 'application/json',
            'User-Agent': 'Relaydesk/1.1 (manual business search)',
          },
          signal: AbortSignal.timeout(env.LEAD_OVERPASS_URL ? 28000 : 7000),
        });
        if (!r.ok) {
          await r.body?.cancel();
          throw Error([429, 503, 502, 504].includes(r.status) ? 'busy' : 'unavailable');
        }
        const data = await r.json();
        if (!Array.isArray(data?.elements) || data.remark) throw Error('unavailable');
        elements = data.elements.slice(0, 300);
        if (cache.size >= 32) cache.delete(cache.keys().next().value);
        cache.set(cacheKey, { elements, expiry: Date.now() + 900000 });
        break;
      } catch (error) {
        failures.push(
          error.name === 'TimeoutError'
            ? 'timeout'
            : error.message === 'busy'
              ? 'busy'
              : 'unavailable',
        );
        if (!env.LEAD_OVERPASS_URL) unavailable.set(endpoint, Date.now() + 60000);
      }
    }
  if (
    !elements &&
    c.iso === 'IN' &&
    !env.LEAD_OVERPASS_URL &&
    !env.LEAD_PHOTON_URL &&
    nameSearchAvailable(env)
  ) {
    return namedPlaces(c, radius, key, value, name, '', env, check, true);
  }
  if (!elements) {
    const reason = failures.includes('busy')
      ? 'The map service is busy.'
      : failures.includes('timeout')
        ? 'The map service timed out.'
        : 'The map service is unavailable.';
    check(
      false,
      reason +
        ' Your review list is unchanged. Retry in a minute' +
        (nameSearchAvailable(env) ? ' or try Search by name.' : '.'),
    );
  }
  return mapList(elements, c, radius, name, title, limit, 'OpenStreetMap', check, b.order === 'contacts');
}

function mapList(elements, c, radius, name, title, limit, source, check, contactsFirst = false) {
  const input = [];
  for (const e of elements) {
    const t = e.tags || {};
    const point = e.center || e;
    const hasPoint = Number.isFinite(point.lat) && Number.isFinite(point.lon);
    const km = hasPoint ? distance(c, point.lat, point.lon) : null;
    if (km != null && km > radius) continue;
    const locality =
      t['addr:suburb'] || t['addr:neighbourhood'] || t['addr:locality'] || t['addr:place'];
    const address = [
      [t['addr:housenumber'], t['addr:street']].filter(Boolean).join(' '),
      locality,
      t['addr:city'] || t['addr:town'] || t['addr:village'],
      t['addr:state'],
      t['addr:postcode'],
    ].filter(Boolean);
    input.push({
      company: t['name:en'] || t.name,
      industry: name,
      website: t.website || t['contact:website'] || t.url,
      phone: t['contact:phone'] || t.phone || t['contact:mobile'] || t.mobile,
      emails: t.email || t['contact:email'],
      address: t['addr:full'] || [...new Set(address)].join(', '),
      description: t.description,
      km,
      near: t.near,
      osm:
        ['node', 'way', 'relation'].includes(e.type) && Number.isSafeInteger(e.id)
          ? e.type + '/' + e.id
          : '',
    });
  }
  check(
    input.some((x) => x.company),
    'No named businesses found inside this radius. Try another locality, a wider radius or another category.',
  );
  // Rank before truncating. Reuse the same validation as the import path.
  if (contactsFirst) {
    for (const row of input) {
      const contact = make(row);
      row.priority = contact.email ? 3 : contact.phone ? 2 : contact.website ? 1 : 0;
    }
  }
  input.sort((a, b) => (contactsFirst && b.priority - a.priority) ||
    (a.km ?? Infinity) - (b.km ?? Infinity));
  const list = batch(input.slice(0, limit), `${title} · ${c.label} · ${radius} km`, source, limit);
  list.center = { label: c.label, lat: c.lat, lon: c.lon };
  if (contactsFirst) list.contactsFirst = true;
  list.matches = input.length;
  list.more = Math.max(0, input.length - limit);
  list.skipped = 0;
  return list;
}

// Only user-initiated queries. The public desktop lookup and fallback share a quota.
export function nameSearchAvailable(env) {
  return Boolean(
    env.LEAD_PHOTON_URL ||
    (!env.LEAD_OVERPASS_URL &&
      (env.HOST || '127.0.0.1') === '127.0.0.1' &&
      (!env.ORIGIN || env.ORIGIN === 'http://127.0.0.1:' + (env.PORT || 4173))),
  );
}
const nameCache = new Map();
const recent = [];
async function namedPlaces(c, radius, key, value, industry, term, env, check, reverse = false) {
  check(
    nameSearchAvailable(env),
    'Name search requires a configured Photon endpoint on this server.',
  );
  const q = clean(term, 65);
  check(reverse || q.length >= 2, 'Enter a business name or part of a name.');
  const d = radius / 111.32,
    w = d / Math.max(0.001, Math.cos((c.lat * Math.PI) / 180));
  const bounds = [
    Math.max(-180, c.lon - w),
    Math.max(-90, c.lat - d),
    Math.min(180, c.lon + w),
    Math.min(90, c.lat + d),
  ];
  const url = new URL(
    reverse
      ? 'https://photon.komoot.io/reverse'
      : env.LEAD_PHOTON_URL || 'https://photon.komoot.io/api/',
  );
  for (const [k, v] of Object.entries({
    lat: c.lat,
    lon: c.lon,
    limit: 10,
    ...(reverse ? { radius, lang: 'en' } : { q, bbox: bounds.map((n) => n.toFixed(5)).join(',') }),
    osm_tag: key + ':' + value,
  }))
    url.searchParams.set(k, v);
  const entry = nameCache.get(url.href);
  let features;
  if (entry?.expiry > Date.now()) features = entry.features;
  else {
    if (!env.LEAD_PHOTON_URL) {
      const now = Date.now();
      while (recent.length && now - recent[0] > 86400000) recent.shift();
      check(
        recent.length < 10,
        'Desktop Photon search has reached its daily limit. Use a dedicated Photon server for regular searches.',
      );
      check(
        !recent.length || now - recent.at(-1) > 60000,
        'Please wait a minute between Photon searches. Your review list is unchanged.',
      );
      recent.push(now);
    }
    try {
      const result = await fetch(url, {
        headers: { 'User-Agent': 'Relaydesk/1.0 (local place lookup)', Accept: 'application/json' },
        signal: AbortSignal.timeout(reverse ? 8000 : 20000),
        redirect: 'error',
      });
      if (result.ok) features = (await result.json()).features;
    } catch {
      /* report a readable error below */
    }
    check(
      Array.isArray(features),
      reverse
        ? 'Map services are unavailable. Your review list is unchanged. Retry in a minute.'
        : 'Place-name search is unavailable. Try importing a CSV or add a business.',
    );
    if (nameCache.size > 30) nameCache.delete(nameCache.keys().next().value);
    nameCache.set(url.href, { features, expiry: Date.now() + 3600000 });
  }
  const input = [];
  for (const item of features) {
    const p = item.properties || {},
      [lon, lat] = item.geometry?.coordinates || [];
    if (
      !p.name ||
      !Number.isFinite(lon) ||
      !Number.isFinite(lat) ||
      p.osm_key !== key ||
      p.osm_value !== value
    )
      continue;
    const km = distance(c, lat, lon);
    if (km > radius) continue;
    const type = { N: 'node', W: 'way', R: 'relation' }[p.osm_type];
    const tags = p.extra || {};
    input.push({
      company: p.name,
      km,
      industry,
      address: [
        [p.housenumber, p.street].filter(Boolean).join(' '),
        p.locality || p.district,
        p.city,
        p.state,
        p.postcode,
      ]
        .filter(Boolean)
        .join(', '),
      osm: type && Number.isSafeInteger(p.osm_id) ? type + '/' + p.osm_id : '',
      website: tags.website || tags['contact:website'],
      phone: tags.phone || tags['contact:phone'],
      emails: tags.email || tags['contact:email'],
    });
  }
  check(
    input.length,
    reverse
      ? 'The backup map found no matching businesses in range. Try another area or a wider radius.'
      : 'No matching place names in the selected area. Check the category or try a wider radius.',
  );
  input.sort((a, b) => a.km - b.km);
  const list = batch(
    input,
    [q || industry, c.label, radius + ' km'].join(' · '),
    reverse ? 'OpenStreetMap via Photon · limited fallback (up to 10)' : 'OpenStreetMap via Photon',
    10,
  );
  list.center = { label: c.label, lat: c.lat, lon: c.lon };
  return list;
}
