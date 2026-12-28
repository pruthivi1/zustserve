import assert from 'node:assert/strict';
import { cityHints, searchBusinesses, industries } from '../backend/finder/search.mjs';
import { center, distance } from '../backend/finder/locations.mjs';
const check = (v, msg) => {
  if (!v) throw Error(msg);
};
const place = (name) => center(name, check);
const blr = place('Bengaluru, Karnataka, India');
assert.equal(blr.iso, 'IN');
assert(Math.abs(blr.lat - 12.97) < 0.02 && Math.abs(blr.lon - 77.59) < 0.02);
for (const city of [
  'Bangalore',
  'Bangalore, India',
  'bangalore, Karnataka',
  'BENGALURU',
  'Bangalore KA',
  'ಬೆಂಗಳೂರು',
  'BLR',
]) {
  assert.equal(place(city).label, blr.label, city);
}
for (const [term, x, y] of [
  ['Koramangala, Bangalore', 12.935, 77.624],
  ['Whitefield', 12.97, 77.75],
  ['Indira Nagar, Bengaluru', 12.973, 77.64],
  ['560034', 12.93, 77.63],
  ['Bangalore HSR Layout', 12.912, 77.64],
  ['MG Road', 12.974, 77.61],
  ['Electronic City', 12.844, 77.669],
  ['JP Nagar', 12.91, 77.587],
]) {
  assert(distance(place(term), x, y) < 1, term);
}
for (const prefix of [
  'Bangal',
  'Koraman',
  '56003',
  'Whitefield',
  'Gurgaon',
  'Vizag',
  'Mysore',
  'Hyderab',
  'Indira Nagar',
  'Delhi',
  'Aurangabad',
]) {
  const hints = cityHints(prefix);
  assert(hints.length > 0, prefix);
  for (const hint of hints) assert(place(hint).label, hint);
}
assert.equal(place('Hyderabad, India').iso, 'IN');
assert.equal(place('Hyderabad, Pakistan').iso, 'PK');
assert.equal(place('Mysore').region, 'Karnataka');
assert.equal(place('Gurgaon').region, 'Haryana');
assert.equal(place('Vizag').region, 'Andhra Pradesh');
assert.equal(place('Aurangabad, Maharashtra').region, 'Maharashtra');
assert.equal(place('Aurangabad, Bihar').region, 'Bihar');
assert.throws(() => place('Aurangabad'), /state/);
assert.throws(() => place('Bangalore, Texas'), /city/);
assert.throws(() => place('91,190'), /city/);
const orig = globalThis.fetch;
let requests = 0;
globalThis.fetch = async () => {
  requests++;
  throw Error('No network');
};
const search = (city, options = {}, env = {}) =>
  searchBusinesses({ city, category: 'Dentists', radius: 5, count: 25, ...options }, env, check);
try {
  const clothing = {category:'Clothing',radius:5,count:25};
  const nearest = await search('Koramangala', clothing);
  const ranked = await search('Koramangala', {...clothing,order:'contacts'});
  const reachable = list => list.rows.filter(row => row.email || row.phone).length;
  assert.ok(reachable(ranked) >= reachable(nearest));
  assert.ok(reachable(ranked) > 0);
  assert.equal(ranked.contactsFirst,true);
  assert.equal(ranked.rows.length,25);
  assert.equal(ranked.matches,nearest.matches);
  const a = await search('Bangalore'),
    b = await search('Bengaluru');
  assert.deepEqual(
    a.rows.map((r) => r.osm),
    b.rows.map((r) => r.osm),
  );
  assert.equal(a.rows.length, 25);
  assert.match(a.source, /Karnataka/);
  const locations = [
    'Bangalore',
    'Koramangala',
    'Indiranagar',
    'Whitefield',
    'HSR Layout',
    'Electronic City',
    'Mysuru',
    'Mangalore',
    '560034',
    '12.97194,77.59369',
  ];
  for (const city of locations) {
    const r = await search(city, { category: 'Restaurants', radius: 3, count: 10 });
    assert(r.rows.length > 0 && r.rows.length <= 10);
    assert(
      r.rows.every(
        (row, i) =>
          row.meters >= 0 &&
          row.meters <= 3000 &&
          row.osm &&
          (!i || r.rows[i - 1].meters <= row.meters),
      ),
    );
  }
  for (const category of industries) {
    const r = await search('Bangalore', { category, radius: 20, count: 10 });
    assert(r.rows.length > 0 && r.rows.every((r) => r.industry === category), category);
  }
  const named = await search('Bangalore', { lookup: 'name', term: 'Dental' });
  assert(named.rows.length && named.rows.every((r) => r.company.toLowerCase().includes('dental')));
  await assert.rejects(
    search('Bangalore', { lookup: 'name', term: 'no-such-place-567890' }),
    /No matching/,
  );
  await assert.rejects(search('Bangalore', { category: 'amenity=restaurant;out;' }), /category/);
  assert.equal(requests, 0);
  const online = { LEAD_OVERPASS_URL: 'https://fixture.invalid/' };
  globalThis.fetch = async (url) => {
    requests++;
    assert.equal(url.hostname, 'fixture.invalid');
    assert(url.searchParams.get('data').includes('out center'));
    return Response.json({
      elements: [
        {
          type: 'way',
          id: 12,
          center: { lat: 12.976, lon: 77.594 },
          tags: { name: 'Second', 'addr:suburb': 'Central' },
        },
        { type: 'node', id: 10, lat: 12.972, lon: 77.594, tags: { name: 'First' } },
        { type: 'node', id: 11, lat: 12.67, lon: 77.51, tags: { name: 'Too far' } },
      ],
    });
  };
  const remote = await search('Bangalore', {}, online);
  assert.deepEqual(
    remote.rows.map((r) => r.company),
    ['First', 'Second'],
  );
  assert.equal(remote.rows[0].address, '');
  assert.equal(requests, 1);
  globalThis.fetch = async () => new Response('<html>outage</html>');
  await assert.rejects(search('Chennai', {}, online), /unavailable/);
  assert.equal((await search('Bangalore')).rows[0].company, a.rows[0].company);
  let fallbacks = 0;
  globalThis.fetch = async (url) => {
    if (url.hostname !== 'photon.komoot.io') return new Response('<html>error</html>');
    fallbacks++;
    assert.equal(url.pathname, '/reverse');
    assert.equal(url.searchParams.get('osm_tag'), 'amenity:dentist');
    assert.equal(url.searchParams.get('radius'), '5');
    const point = (name, lon, key = 'dentist') => ({
      properties: { name, osm_key: 'amenity', osm_value: key },
      geometry: { coordinates: [lon, 17.384] },
    });
    return Response.json({
      features: [
        point('Hyderabad', 78.456),
        point('Distant', 77.56),
        point('Wrong category', 78.456, 'school'),
      ],
    });
  };
  const result = await search('Hyderabad, India');
  assert.match(result.source, /limited fallback/);
  assert.deepEqual(
    result.rows.map((r) => r.company),
    ['Hyderabad'],
  );
  assert.equal((await search('Hyderabad, India')).rows.length, 1);
  assert.equal(fallbacks, 1);
  await assert.rejects(search('Chennai'), /wait a minute/);
  await assert.rejects(search('Chennai', {}, { HOST: '0.0.0.0' }), /unavailable/);
  assert.equal(fallbacks, 1);
  console.log(
    'PASS Bengaluru aliases, localities, PINs, offline category and name search, Indian states, nearest-first radius, provider isolation and failure handling',
  );
} finally {
  globalThis.fetch = orig;
}
