import {accountMailer} from './account-mail.mjs';
import { randomInt, randomBytes, createHash, scrypt, scryptSync, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
let activeHashes = 0;
export class PasswordBusy extends Error {}
async function scryptAsync(...args) {
  if (activeHashes >= 8) throw new PasswordBusy();
  activeHashes++;
  try {
    return await derive(...args);
  } finally {
    activeHashes--;
  }
}

export function passwordHash(password) {
  const salt = randomBytes(32).toString('hex');
  return salt + ':' + scryptSync(password, salt, 32).toString('hex');
}
export function matches(password, record) {
  const [salt, hash] = (record || 'invalid:').split(':');
  const actual = scryptSync(password, salt, 32);
  return !!hash && timingSafeEqual(actual, Buffer.from(hash, 'hex'));
}
export async function passwordHashAsync(password) {
  const salt = randomBytes(32).toString('hex');
  const derived = await scryptAsync(password, salt, 32);
  return salt + ':' + derived.toString('hex');
}
export async function matchesAsync(password, record) {
  const [salt, hash] = (record || 'invalid:').split(':');
  const actual = await scryptAsync(password, salt, 32);
  return !!hash && timingSafeEqual(actual, Buffer.from(hash, 'hex'));
}

export function createIdentity({ db, check, env, limit }) {
  const deliver = accountMailer(env);
  const enabled = !!deliver;
  const pending = new Set();
  const required = env.VERIFY_SIGNUPS === 'true';
  if (required && !enabled) throw Error('VERIFY_SIGNUPS requires configured Resend or SMTP account mail');
  const flags = {
    recovery: enabled,
    verification: required,
    signup: env.ALLOW_SIGNUPS !== 'false',
    demo: env.ALLOW_DEMO !== 'false',
  };
  db.exec(
    'CREATE TABLE IF NOT EXISTS codes(email TEXT,purpose TEXT,digest TEXT,expires INTEGER,attempts INTEGER,PRIMARY KEY(email,purpose))',
  );
  const digest = (email, purpose, code) =>
    createHash('sha256').update([email, purpose, code].join('|')).digest('hex');
  function consume(email, purpose, code, apply) {
    const row = db.prepare('SELECT * FROM codes WHERE email=? AND purpose=?').get(email, purpose);
    const message = 'Code expired or incorrect. Request a new code if needed.';
    check(row && row.expires > Date.now() && row.attempts < 5, message);
    db.prepare('UPDATE codes SET attempts=attempts+1 WHERE email=? AND purpose=?').run(
      email,
      purpose,
    );
    check(digest(email, purpose, String(code).trim()) === row.digest, message);
    // Count wrong guesses even if a reset transaction subsequently fails.
    db.exec('BEGIN IMMEDIATE');
    try {
      check(db.prepare('DELETE FROM codes WHERE email=? AND purpose=? AND digest=? AND expires>?')
        .run(email,purpose,row.digest,Date.now()).changes===1,message);
      if(apply)apply();
      db.exec('COMMIT');
    }catch(error){
      db.exec('ROLLBACK');
      throw error;
    }
  }
  async function send(email, purpose) {
    check(
      enabled && ['signup', 'reset'].includes(purpose),
      'Account mail needs server configuration.',
    );
    limit('code:' + purpose + ':' + email, 2);
    const code = String(randomInt(10000000, 100000000));
    const account = db.prepare('SELECT hash FROM users WHERE email=?').get(email);
    const response = {
      notice: 'If the address is eligible, check your email for an eight-digit code.',
    };
    if (purpose === 'reset' ? !account?.hash : !!account) {
      console.info('Account mail: request skipped (account state does not match purpose)');
      return response;
    }
    const sign = purpose === 'signup';
    const key = purpose + ':' + email;
    if(pending.has(key))return response;
    pending.add(key);
    try {
      await deliver(email,sign ? 'Confirm your Zustserve email' : 'Reset your Zustserve password',
        'Your Zustserve '+(sign?'signup':'password reset')+' code is '+code+
        '. It expires in ten minutes. If you did not request this, ignore this message.');
      console.info('Account mail: provider accepted submission');
      // A delayed reply must not re-enable a code after a reset, password change or removal.
      const latest=db.prepare('SELECT hash FROM users WHERE email=?').get(email);
      if(latest?.hash===account?.hash){
        db.prepare('INSERT OR REPLACE INTO codes VALUES(?,?,?,?,0)').run(
          email,purpose,digest(email,purpose,code),Date.now()+600000);
      }
    } catch (error) {
      // Keep the last accepted code and its original expiry and attempt count.
      const status = error?.status || error?.responseCode;
      const reason = Number.isInteger(status) ? 'status ' + status :
        ['EAUTH','ETIMEDOUT','ECONNECTION','EDNS','ESOCKET'].includes(error?.code)
          ? error.code : 'check provider and code storage';
      console.warn('Account email submission failed. ' + reason);
    } finally {
      pending.delete(key);
    }
    return response;
  }
  function reset(email, code, password) {
    check(
      enabled && typeof password === 'string' && password.length >= 10 && password.length <= 128,
      'Enter a new password with 10–128 characters.',
    );
    consume(email, 'reset', code, ()=>{
      check(db.prepare("UPDATE users SET hash=? WHERE email=? AND hash!=''").run(
        passwordHash(password),email).changes===1,'Code expired or incorrect. Request a new code if needed.');
      db.prepare('DELETE FROM codes WHERE email=?').run(email);
      db.prepare('DELETE FROM sessions WHERE email=?').run(email);
    });
  }
  function change(user, current, password, key) {
    check(
      user.hash && typeof password === 'string' && password.length >= 10 && password.length <= 128,
      'Enter a password with 10–128 characters.',
    );
    check(matches(String(current), user.hash), 'Current password is incorrect.');
    db.prepare('UPDATE users SET hash=? WHERE email=?').run(passwordHash(password), user.email);
    db.prepare('DELETE FROM codes WHERE email=?').run(user.email);
    db.prepare('DELETE FROM sessions WHERE email=? AND token<>?').run(user.email, key);
  }
  async function resetAsync(email, code, password) {
    check(
      enabled && typeof password === 'string' && password.length >= 10 && password.length <= 128,
      'Enter a new password with 10–128 characters.',
    );
    const nextHash = await passwordHashAsync(password);
    consume(email, 'reset', code, ()=>{
      check(db.prepare("UPDATE users SET hash=? WHERE email=? AND hash!=''").run(
        nextHash,email).changes===1,'Code expired or incorrect. Request a new code if needed.');
      db.prepare('DELETE FROM codes WHERE email=?').run(email);
      db.prepare('DELETE FROM sessions WHERE email=?').run(email);
    });
  }
  async function changeAsync(user, current, password, key) {
    check(
      user.hash && typeof password === 'string' && password.length >= 10 && password.length <= 128,
      'Enter a password with 10–128 characters.',
    );
    check(typeof current === 'string' && current.length <= 128 && await matchesAsync(current, user.hash), 'Current password is incorrect.');
    const nextHash = await passwordHashAsync(password);
    db.exec('BEGIN IMMEDIATE');
    try {
      const updated = db.prepare(`UPDATE users SET hash=? WHERE email=? AND hash=?
        AND EXISTS (SELECT 1 FROM sessions WHERE email=? AND token=? AND expires>?)`)
        .run(nextHash, user.email, user.hash, user.email, key, Date.now());
      check(updated.changes === 1, 'Session changed. Sign in again.');
      db.prepare('DELETE FROM codes WHERE email=?').run(user.email);
      db.prepare('DELETE FROM sessions WHERE email=? AND token<>?').run(user.email, key);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  return { flags, consume, send, reset, change, resetAsync, changeAsync };
}
