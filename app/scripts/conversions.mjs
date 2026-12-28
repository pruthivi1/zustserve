import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
if (!process.env.DATA_DIR) throw Error('Set DATA_DIR to the application data directory');
const db = new DatabaseSync(join(process.env.DATA_DIR,'relay.db'), {readOnly:true});
try {
  console.table(db.prepare(`SELECT day, event, total FROM conversion_counts
    WHERE day >= date('now','+330 minutes','-29 days') ORDER BY day DESC,event`).all());
  console.table(db.prepare(`SELECT date(approved/1000,'unixepoch','+330 minutes') AS day,
    plan, count(*) AS approvals FROM manual_payments
    WHERE approved >= ? GROUP BY day,plan ORDER BY day DESC`).all(Date.now()-30*86400000));
} finally { db.close(); }
