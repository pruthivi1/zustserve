import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { distance } from './locations.mjs';

// This is a separate, attributed OpenStreetMap extract. Index only on first use.
const bengaluru = { lat: 12.97194, lon: 77.59369 };
let database;
function loadMap() {
  if (database) return database;
  const raw = JSON.parse(
    gunzipSync(readFileSync(new URL('karnataka.json.gz', import.meta.url))).toString(),
  );
  const grid = new Map();
  for (const row of raw.points) {
    const cell = Math.floor(row[2] * 10) * 10000 + Math.floor(row[3] * 10);
    if (!grid.has(cell)) grid.set(cell, []);
    grid.get(cell).push(row);
  }
  database = { grid, date: raw.date };
  return database;
}
export const inBangalore = (c) => distance(bengaluru, c.lat, c.lon) <= 35;
export const inRegion = (c) =>
  inBangalore(c) ||
  c.region === 'Karnataka' ||
  (!c.iso && c.lat >= 11.4 && c.lat <= 18.6 && c.lon >= 74 && c.lon <= 78.6);
const simple = (v) =>
  String(v ?? '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\d]/gu, '');
function match(t, k, v) {
  if (t[k] === v) return true;
  if (k === 'amenity' && ['clinic', 'dentist', 'hospital', 'doctors', 'pharmacy'].includes(v)) {
    return t.healthcare === (v === 'doctors' ? 'doctor' : v);
  }
  if (k === 'office' && v === 'it')
    return (
      t.office === 'software' ||
      (t.office === 'company' && ['it', 'software', 'information_technology'].includes(t.company))
    );
  return false;
}
export function localSearch(c, radius, key, value, term) {
  const { grid, date } = loadMap();
  const q = simple(term),
    elements = [];
  const latDelta = radius / 110,
    lonDelta = latDelta / Math.cos((c.lat * Math.PI) / 180);
  for (let y = Math.floor((c.lat - latDelta) * 10); y <= Math.floor((c.lat + latDelta) * 10); y++)
    for (
      let x = Math.floor((c.lon - lonDelta) * 10);
      x <= Math.floor((c.lon + lonDelta) * 10);
      x++
    ) {
      for (const [type, id, lat, lon, tags] of grid.get(y * 10000 + x) || []) {
        if (!match(tags, key, value)) continue;
        if (
          q &&
          ![tags.name, tags['name:en'], tags.alt_name, tags.brand].some((v) =>
            simple(v).includes(q),
          )
        )
          continue;
        const km = distance(c, lat, lon);
        if (km <= radius)
          elements.push({ type: type === 'n' ? 'node' : 'way', id, lat, lon, tags, km });
      }
    }
  return { elements, date };
}
