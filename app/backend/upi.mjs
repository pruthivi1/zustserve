import {createHash} from 'node:crypto';

export const plans = {
  starter: {label:'Starter', rupees:199, seats:2},
  professional: {label:'Professional', rupees:499, seats:5}
};
export function initPayments(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS manual_payments(
    receipt TEXT PRIMARY KEY, space TEXT NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
    plan TEXT NOT NULL, amount INTEGER NOT NULL, approved INTEGER NOT NULL,
    starts INTEGER NOT NULL, ends INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS manual_expiry ON manual_payments(space,ends);`);
}

export function currentPayment(db,id,at=Date.now()){
  return db.prepare('SELECT plan,ends FROM manual_payments WHERE space=? AND starts<=? AND ends>? ORDER BY ends DESC LIMIT 1').get(id,at,at);
}

// Only called by the server operator after matching the credit in the bank.
// Never expose this function to a workspace admin or an HTTP route.
export function approve(db, id, plan, amount, reference, at=Date.now()){
  if(!Object.hasOwn(plans,plan) || amount!==plans[plan].rupees) throw Error('Check plan and INR amount');
  if(!/^\d{12}$/.test(reference)) throw Error('Expected a 12-digit UPI reference');
  const receipt=createHash('sha256').update(reference).digest('hex');
  db.exec('BEGIN IMMEDIATE');
  try {
    const row=db.prepare('SELECT data,paid,customer FROM spaces WHERE id=?').get(id);
    if(!row || row.paid || row.customer) throw Error('Unknown workspace or Stripe billing history. Review before accepting payment.');
    const s=JSON.parse(row.data);
    if(s.demo || s.deletionRequest) throw Error('Cannot activate this workspace');
    const members=db.prepare('SELECT count(*) AS n FROM users WHERE space=?').get(id).n;
    if(!members || members>plans[plan].seats) throw Error('Check workspace member count before approval');
    if(db.prepare('SELECT 1 FROM manual_payments WHERE receipt=?').get(receipt)) throw Error('Already approved');
    const prior=currentPayment(db,id,at);
    if(prior && prior.plan!==plan) throw Error('Wait until expiry to change plans');
    const end=Math.max(at,Number(s.trialEndsAt)||0,prior?.ends||0)+30*86400000;
    db.prepare('INSERT INTO manual_payments VALUES(?,?,?,?,?,?,?)').run(receipt,id,plan,amount,at,at,end);
    db.exec('COMMIT');
    return new Date(end).toISOString();
  } catch(e) { db.exec('ROLLBACK'); throw e; }
}
