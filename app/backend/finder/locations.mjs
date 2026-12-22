import { readFileSync } from 'node:fs';
const load = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'));
const fold = (s) =>
  String(s ?? '')
    .slice(0, 125)
    .normalize('NFC')
    .toLowerCase()
    .replace(/\p{Script=Latin}/gu, (c) => c.normalize('NFD').replace(/\p{M}/gu, ''))
    .replace(/[\s.,()'’_–-]+/g, '');
const regions = new Intl.DisplayNames(['en'], { type: 'region' });
let records;
function build() {
  const types = [],
    india = load('india.json');
  const add = (names, label, lat, lon, iso, region, part, kind) => {
    const variants = [...new Set(names.filter(Boolean))].map((name) => [name, fold(name)]);
    const country = regions.of(iso);
    const suffixes = ['', fold(iso), fold(country)];
    const pieces = [region, part, [part, region].filter(Boolean).join(' ')];
    if (kind === 'area')
      pieces.push(
        'Bangalore',
        'Bengaluru',
        'Bangalore Karnataka',
        'Bengaluru Karnataka',
        'Bangalore KA',
        'Bengaluru KA',
        'KA',
      );
    if (region === 'Karnataka') pieces.push('KA');
    const ends = new Set([
      ...suffixes,
      ...pieces.filter(Boolean).flatMap((n) => suffixes.map((c) => fold(n) + c)),
    ]);
    types.push({
      variants,
      ends,
      label,
      lat,
      lon,
      iso,
      region,
      kind,
      ambiguous: kind === 'city' && Boolean(part),
    });
  };
  const cities = load('cities.json');
  for (const [city, alt, iso, lat, lon] of cities) {
    if (iso !== 'IN') continue;
    const [state, district, aliases, localLat, localLon] = india[lat + ',' + lon] || ['', '', []];
    const label = [...new Set([alt || city, district, state, 'India'].filter(Boolean))].join(', ');
    add(
      [alt || city, city, ...aliases],
      label,
      localLat ?? lat,
      localLon ?? lon,
      iso,
      state,
      district,
      'city',
    );
  }
  for (const [area, lat, lon, aliases] of load('bengaluru.json')) {
    add(
      [area, ...aliases],
      area + ', Bengaluru, Karnataka, India',
      lat,
      lon,
      'IN',
      'Karnataka',
      'Bengaluru',
      'area',
    );
  }
  for (const [city, alt, iso, lat, lon] of cities) {
    if (iso !== 'IN')
      add(
        [alt || city, city],
        (alt || city) + ', ' + regions.of(iso),
        lat,
        lon,
        iso,
        '',
        '',
        'city',
      );
  }
  return types;
}
function index() {
  return (records ??= build());
}
function find(q) {
  const matches = [];
  for (const c of index()) {
    if (c.variants.some(([, k]) => q.startsWith(k) && c.ends.has(q.slice(k.length))))
      matches.push(c);
  }
  return matches;
}
export function cityHints(term) {
  const q = fold(term);
  if (q.length < 2 || /^-?\d+[.]\d+,\s*-?\d/.test(String(term))) return [];
  const top = [],
    other = [];
  for (const c of index()) {
    for (const [name, k] of c.variants) {
      if (!(k.startsWith(q) || q.startsWith(k))) continue;
      const exact = q.startsWith(k) && c.ends.has(q.slice(k.length));
      const texts = [c.label];
      if (c.iso === 'IN') {
        if (c.kind === 'area') texts.push(name + ', Bangalore, India', name + ', Bengaluru, India');
        else
          texts.push(
            [...new Set([name, c.region, 'India'].filter(Boolean))].join(', '),
            name + ', India',
          );
      }
      const options = texts.filter((t) => fold(t).startsWith(q));
      if (!options.length && !exact) continue;
      const bucket = exact ? top : other;
      if (bucket.length < 24) {
        bucket.push(options[0] || c.label);
        if (
          c.iso === 'IN' &&
          c.kind === 'city' &&
          options.includes(name + ', India') &&
          options[0] !== name + ', India' &&
          !c.ambiguous &&
          c.label.split(',').length <= 3
        )
          bucket.push(name + ', India');
      }
      break;
    }
  }
  return [...new Set([...top, ...other])].slice(0, 10);
}
export function center(term, check) {
  const raw = String(term ?? '').trim();
  const coords = raw.match(/^(-?\d{1,2}(?:\.\d{1,7})?),\s*(-?\d{1,3}(?:\.\d{1,7})?)$/);
  if (coords && Math.abs(+coords[1]) <= 90 && Math.abs(+coords[2]) <= 180)
    return { label: raw, lat: +coords[1], lon: +coords[2] };
  const q = fold(raw);
  let matches = q.length >= 2 ? find(q) : [];
  if (!matches.length) {
    const reverse = q.match(/^(bangalore|bengaluru)(.+)$/);
    if (reverse) matches = find(reverse[2]).filter((c) => c.kind === 'area');
  }
  const indian = matches.filter((x) => x.iso === 'IN');
  const candidates = indian.length ? indian : matches;
  check(
    candidates.length,
    'Choose a city or a Bengaluru locality from the suggestions, or enter latitude and longitude.',
  );
  const first = candidates[0];
  const distinct = candidates.find((c) => c.region !== first.region && c.iso === 'IN');
  if (distinct && !candidates.some((c) => c.kind === 'area'))
    check(false, 'More than one place matches. Choose a state from the location suggestions.');
  return candidates.find((c) => c.kind === 'area') || first;
}
// Great-circle distance between the search point and the mapped point or building centre.
export function distance(c, lat, lon) {
  const rad = Math.PI / 180;
  const a =
    Math.sin(((lat - c.lat) * rad) / 2) ** 2 +
    Math.cos(c.lat * rad) * Math.cos(lat * rad) * Math.sin(((lon - c.lon) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(a)));
}
