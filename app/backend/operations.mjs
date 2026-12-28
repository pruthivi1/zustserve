import { randomBytes, createHash } from 'node:crypto';
import { cancelPending, day } from './workflow.mjs';

export function log(s, title, detail = '', actor = 'Zustserve') {
  s.history = [{ title, detail, actor, at: Date.now() }, ...(s.history || [])].slice(0, 300);
}
export function validTimeZone(zone) {
  if (typeof zone !== 'string' || !zone) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}
export function withinWindow(s, p, time) {
  if (!s.hours?.enabled) return true;
  const zone = p.timezone || s.hours.zone;
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hourCycle: 'h23',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
    })
      .formatToParts(time)
      .map((x) => [x.type, x.value]),
  );
  const clock = parts.hour + ':' + parts.minute;
  if (s.hours.weekdays && ['Sun', 'Sat'].includes(parts.weekday)) return false;
  return clock >= s.hours.start && clock < s.hours.end;
}
export function setHours(s, b, check) {
  check(validTimeZone(b.zone), 'Enter a valid IANA time zone.');
  const valid = (t) => typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
  check(valid(b.start) && valid(b.end) && b.end > b.start, 'Choose an end time after the start.');
  s.hours = {
    enabled: !!b.enabled,
    weekdays: !!b.weekdays,
    zone: b.zone,
    start: b.start,
    end: b.end,
  };
  s.stopCompany = !!b.stopCompany;
}
export function coldBlocked(s, p) {
  return (
    !!s.stopCompany &&
    s.people.some(
      (x) =>
        x.id !== p.id &&
        p.company.trim().toLowerCase() === x.company.trim().toLowerCase() &&
        (x.responded || x.meeting),
    )
  );
}
export function stopPeers(s, p) {
  if (!s.stopCompany) return;
  for (const x of s.people)
    if (x.id !== p.id && x.company.trim().toLowerCase() === p.company.trim().toLowerCase())
      cancelPending(s, x, true);
}
export function fit(s, p) {
  const spec = s.target || {};
  function matches(list, text) {
    return String(list || '')
      .toLowerCase()
      .split(',')
      .map((v) => v.trim())
      .some(
        (v) =>
          v &&
          String(text || '')
            .toLowerCase()
            .includes(v),
      );
  }
  let tags = [];
  if (matches(spec.roles, p.role)) tags.push('Role');
  if (matches(spec.markets, [p.industry, p.company].join(' '))) tags.push('Market');
  if (p.verdict === 'valid') tags.push('Verified email');
  if (p.note) tags.push('Opening line');
  return {
    tags,
    score: tags.reduce(
      (n, k) => n + { Role: 35, Market: 35, 'Verified email': 20, 'Opening line': 10 }[k],
      0,
    ),
  };
}
const hash = (str) => createHash('sha256').update(str).digest('hex');
export function createBookings({ db, check, origin, load, save, restricted = () => false }) {
  db.exec(
    'CREATE TABLE IF NOT EXISTS booking_links(digest TEXT PRIMARY KEY,space TEXT,person TEXT,slots TEXT,expires INTEGER,UNIQUE(space,person))',
  );
  const free = (s, t, pid) =>
    !s.people.some(
      (x) => x.id !== pid && x.meeting && x.meetingAt && Math.abs(x.meetingAt - t) < 1800000,
    );
  const revoke = (id, pid) =>
    db.prepare('DELETE FROM booking_links WHERE space=? AND person=?').run(id, pid);
  function issue(id, s, p, slots) {
    check(
      p && !p.blocked && !p.meeting && !['Lost', 'Won'].includes(p.stage),
      'Choose an active prospect without a meeting.',
    );
    check(
      Array.isArray(slots) && slots.length >= 1 && slots.length <= 8,
      'Select one to eight times.',
    );
    const times = [...new Set(slots)].sort((a, b) => a - b);
    for (const t of times)
      check(
        Number.isSafeInteger(t) && t > Date.now() && t < Date.now() + 90 * day && free(s, t, p.id),
        'A slot is unavailable. Choose future times within 90 days.',
      );
    const code = randomBytes(32).toString('hex');
    db.prepare('INSERT OR REPLACE INTO booking_links VALUES(?,?,?,?,?)').run(
      hash(code),
      id,
      p.id,
      JSON.stringify(times),
      Math.min(times.at(-1), Date.now() + 7 * day),
    );
    return origin + '/#book-' + code;
  }
  function lookup(code, t, confirm) {
    const row = db
      .prepare('SELECT * FROM booking_links WHERE digest=? AND expires>?')
      .get(hash(String(code)), Date.now());
    check(row && !restricted(row.space), 'This link has expired or has already been used.');
    const s = load(row.space),
      p = s.people.find((p) => p.id === row.person);
    check(
      p && !p.blocked && !p.meeting && !['Lost', 'Won'].includes(p.stage),
      'This invitation is no longer available.',
    );
    const choices = JSON.parse(row.slots).filter((x) => x > Date.now() && free(s, x, p.id));
    if (!confirm) return { name: s.name, choices };
    check(choices.includes(t), 'This time is unavailable. Refresh for remaining times.');
    p.meetingAt = t;
    p.meeting = new Date(t).toISOString();
    p.stage = 'Meeting';
    cancelPending(s, p, true);
    stopPeers(s, p);
    log(s, 'Meeting booked', p.name + ' · ' + p.meeting, p.name);
    save(row.space, s);
    revoke(row.space, p.id);
    return { name: s.name, confirmed: t };
  }
  return { issue, lookup, revoke, free };
}
