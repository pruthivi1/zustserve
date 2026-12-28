import {revenue} from './revenue.mjs';
import {accountMailer} from './account-mail.mjs';

const day = 86400000;
const offset = 330 * 60000;
const date = time => new Date(time + offset).toISOString().slice(0, 10);
const money = paise => (paise / 100).toFixed(2);

export function reportText(state, now, origin) {
  const end = Math.floor((now + offset) / day) * day - offset;
  const yesterday = time => time >= end - day && time < end;
  const rows = revenue(state);
  const open = (state.jobs || []).filter(job => !['Won','Lost'].includes(job.stage));
  const won = rows.filter(row => yesterday(row.wonAt));
  const receipts = rows.flatMap(row => row.receipts).filter(entry => yesterday(entry.at));
  const count = status => state.mail.filter(m => m.status === status && yesterday(m.at)).length;
  return [
    state.name + ' | Daily sales report | ' + date(end - day) + ' (India time)',
    '',
    'New sales jobs: ' + rows.filter(row => yesterday(row.created)).length,
    'Quotes marked sent: ' + (state.quotes || []).filter(q => yesterday(q.sentAt)).length,
    'Jobs won: ' + won.length,
    'Won value (INR): ' + money(won.reduce((sum,row) => sum + row.booked, 0)),
    'Net collections (INR): ' + money(receipts.reduce((sum,r) => sum + r.delta, 0)),
    'Messages marked sent (including simulations): ' + count('Sent'),
    'Replies recorded (including simulations): ' + count('Received'),
    '',
    'As of ' + date(now) + ' (India time)',
    'Open jobs: ' + open.length,
    'Overdue follow-ups: ' + open.filter(j => j.due && j.due < date(now)).length,
    'Follow-ups due today: ' + open.filter(j => j.due === date(now)).length,
    'Drafts awaiting approval: ' + state.mail.filter(m => m.status === 'Review').length,
    'Tracked balance (INR): ' + money(rows.reduce((sum,r) => sum + (r.balance || 0), 0)),
    '', 'View reports: ' + origin + '/#Reports',
    'Change or disable this email: ' + origin + '/#Settings'
  ].join('\n');
}

export function dailyReports(db, load, env, origin, send = accountMailer(env), restricted = () => false) {
  db.exec(`CREATE TABLE IF NOT EXISTS daily_reports(
    space TEXT PRIMARY KEY REFERENCES spaces(id) ON DELETE CASCADE,
    sent_day TEXT NOT NULL, status TEXT NOT NULL)`);
  const last = db.prepare('SELECT sent_day AS day,status FROM daily_reports WHERE space=?');
  const claim = db.prepare(`INSERT INTO daily_reports VALUES(?,?,'Pending confirmation')
    ON CONFLICT(space) DO UPDATE SET sent_day=excluded.sent_day,status=excluded.status
    WHERE daily_reports.sent_day < excluded.sent_day`);
  const finish = db.prepare('UPDATE daily_reports SET status=? WHERE space=? AND sent_day=?');
  let running = false;
  async function tick(now = Date.now()) {
    if (!send || running) return;
    running = true;
    try {
      const today = date(now);
      const time = new Date(now + offset).toISOString().slice(11,16);
      const due = db.prepare(`SELECT id FROM spaces LEFT JOIN daily_reports ON space=id
        WHERE json_extract(data,'$.reportTime') <= ? AND coalesce(sent_day,'') < ?`).all(time,today);
      for (const {id} of due) {
        if (restricted(id)) continue;
        const owner = db.prepare('SELECT email FROM users WHERE space=? AND owner=1').get(id);
        if (!owner) continue;
        const state = load(id);
        if (state.demo || state.deletionRequest || !state.reportTime || state.reportTime > time) continue;
        const body = reportText(state, now, origin);
        // Reserve before SMTP submission so an interrupted send cannot be repeated on restart.
        if (!claim.run(id,today).changes) continue;
        let status = 'Accepted by mail provider';
        try {
          await send(owner.email, 'Zustserve daily sales report | ' + date(now-day), body);
        } catch {
          status = 'Delivery unconfirmed';
          console.warn('Daily report submission unconfirmed. Check account mail.');
        }
        finish.run(status,id,today);
      }
    } finally {
      running = false;
    }
  }
  return {tick, available:!!send, last:id => last.get(id)};
}
