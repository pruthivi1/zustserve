import MailComposer from 'nodemailer/lib/mail-composer/index.js';
import { confirmationOnly } from './verifier/confirmation.mjs';
import { randomBytes, createCipheriv, createDecipheriv, createHash, randomUUID } from 'node:crypto';

const random = () => randomBytes(32).toString('base64url');
const digest = (x) => createHash('sha256').update(x).digest('base64url');
const graph = 'https://graph.microsoft.com/v1.0/me';
const gmail = 'https://gmail.googleapis.com/gmail/v1/users/me';
const ms = 'https://login.microsoftonline.com/common/oauth2/v2.0/';
const minute = 60000;

async function request(url, opts = {}) {
  const r = await fetch(url, { ...opts, redirect: 'error', signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw Error('Inbox provider failed');
  return r.json();
}
function address(text) {
  const field = String(text || '');
  return (field.match(/<([^<>]+)>/)?.[1] || field).trim().toLowerCase();
}
function plainPart(part) {
  if (!part || part.filename) return '';
  if (part.mimeType === 'text/plain' && part.body?.data)
    return Buffer.from(part.body.data, 'base64url').toString('utf8');
  for (const child of part.parts || []) {
    const value = plainPart(child);
    if (value) return value;
  }
  return '';
}
async function readMessages(kind, access, after, known, seen) {
  const headers = { Authorization: 'Bearer ' + access };
  const results = [];
  if (kind === 'google') {
    const params = new URLSearchParams({
      q: 'in:inbox after:' + Math.floor(after / 1000),
      maxResults: '100',
    });
    let page;
    do {
      const data = await request(gmail + '/messages?' + params, { headers });
      for (const { id } of data.messages || []) {
        if (seen.has(id)) continue;
        const path = gmail + '/messages/' + encodeURIComponent(id);
        const meta = await request(path + '?format=metadata&metadataHeaders=From', { headers });
        const from = address(
          meta.payload?.headers?.find((h) => h.name.toLowerCase() === 'from')?.value,
        );
        if (!known.has(from)) continue;
        const mail = await request(path + '?format=full', { headers });
        const header=name=>mail.payload?.headers?.find(h=>h.name.toLowerCase()===name)?.value;
        results.push({
          id,
          threadId:mail.threadId,subject:header('subject'),reference:header('message-id'),
          from,
          at: Number(mail.internalDate),
          body: plainPart(mail.payload) || mail.snippet || 'Message received. Review in Gmail.',
        });
      }
      page = data.nextPageToken;
      if (page) params.set('pageToken', page);
    } while (page);
  } else {
    const params = new URLSearchParams({
      $filter: 'receivedDateTime ge ' + new Date(after).toISOString(),
      $select: 'id,from,receivedDateTime,body,subject,internetMessageId',
      $top: '50',
    });
    let url = graph + '/mailFolders/inbox/messages?' + params;
    while (url) {
      if (new URL(url).origin !== 'https://graph.microsoft.com')
        throw Error('Unexpected mail endpoint');
      const data = await request(url, {
        headers: { ...headers, Prefer: 'outlook.body-content-type="text"' },
      });
      for (const mail of data.value) {
        const from = address(mail.from?.emailAddress?.address);
        if (!known.has(from) || seen.has(mail.id)) continue;
        results.push({
          id: mail.id,
          subject:mail.subject,reference:mail.internetMessageId,
          from,
          at: Date.parse(mail.receivedDateTime),
          body: mail.body?.content || 'Message received. Review in Outlook.',
        });
      }
      url = data['@odata.nextLink'];
    }
  }
  return results.sort((a, b) => a.at - b.at);
}

export function createMailbox({ db, env, origin, check, load, save, reply, log }) {
  const configs = {
    google: {
      name: 'Gmail',
      id: env.GOOGLE_CLIENT_ID,
      secret: env.GOOGLE_CLIENT_SECRET,
      auth: 'https://accounts.google.com/o/oauth2/v2/auth',
      token: 'https://oauth2.googleapis.com/token',
      scope: 'https://www.googleapis.com/auth/gmail.readonly',
    },
    microsoft: {
      name: 'Microsoft 365',
      id: env.MICROSOFT_CLIENT_ID,
      secret: env.MICROSOFT_CLIENT_SECRET,
      auth: ms + 'authorize',
      token: ms + 'token',
      scope:
        'offline_access https://graph.microsoft.com/User.Read https://graph.microsoft.com/Mail.Read',
    },
  };
  const vault = Buffer.from(env.MAILBOX_SECRET || '', 'hex');
  const available = Object.keys(configs).filter(
    (k) => configs[k].id && configs[k].secret && vault.length === 32,
  );
  db.exec(
    'CREATE TABLE IF NOT EXISTS inbox_link(space TEXT PRIMARY KEY,link TEXT,kind TEXT,address TEXT,secret TEXT,since INTEGER,last_ok INTEGER DEFAULT 0,problem INTEGER DEFAULT 0)',
  );
  const get = (id) => db.prepare('SELECT * FROM inbox_link WHERE space=?').get(id);
  if(!db.prepare('PRAGMA table_info(inbox_link)').all().some(c=>c.name==='outbound'))
    db.exec("ALTER TABLE inbox_link ADD COLUMN outbound TEXT DEFAULT ''");
  const setMode=(id,mode)=>db.prepare('UPDATE inbox_link SET outbound=? WHERE space=?').run(mode,id);
  const pending = new Map(),
    working = new Set();
  function seal(value, id) {
    const nonce = randomBytes(12),
      cipher = createCipheriv('aes-256-gcm', vault, nonce);
    cipher.setAAD(Buffer.from(id));
    return Buffer.concat([
      nonce,
      cipher.update(value, 'utf8'),
      cipher.final(),
      cipher.getAuthTag(),
    ]).toString('base64');
  }
  function open(secret, id) {
    const data = Buffer.from(secret, 'base64'),
      cipher = createDecipheriv('aes-256-gcm', vault, data.subarray(0, 12));
    cipher.setAAD(Buffer.from(id));
    cipher.setAuthTag(data.subarray(-16));
    return Buffer.concat([cipher.update(data.subarray(12, -16)), cipher.final()]).toString('utf8');
  }
  function info(id) {
    const row = get(id);
    if (!row) return { available };
    return {
      available,
      kind: row.kind,
      name: configs[row.kind].name,
      outbound: row.outbound||'',
      address: row.address,
      last: row.last_ok,
      problem: !!row.problem,
      held: !!row.problem || !row.last_ok || Date.now() - row.last_ok > 5 * minute,
      busy: working.has(id),
    };
  }
  const redirect = origin + '/oauth/mailbox';
  function begin(id, key, kind, send=false) {
    check(available.includes(kind), 'Configure this mailbox provider on the server.');
    for (const [code, item] of pending)
      if (item.expires < Date.now() || item.id === id) pending.delete(code);
    const state = random(),
      verifier = random(),
      cfg = configs[kind];
    pending.set(state, { id, key, kind, verifier, send, expires: Date.now() + 10 * minute });
    const params = new URLSearchParams({
      client_id: cfg.id,
      redirect_uri: redirect,
      response_type: 'code',
      scope: cfg.scope+(send?(kind==='google'?' https://www.googleapis.com/auth/gmail.send':' https://graph.microsoft.com/Mail.Send'):''),
      state,
      code_challenge: digest(verifier),
      code_challenge_method: 'S256',
      prompt: 'consent',
    });
    if (kind === 'google') params.set('access_type', 'offline');
    return cfg.auth + '?' + params;
  }
  function exchange(kind, params) {
    const cfg = configs[kind];
    return request(cfg.token, {
      method: 'POST',
      body: new URLSearchParams({ client_id: cfg.id, client_secret: cfg.secret, ...params }),
    });
  }
  function resetDelivery(s) {
    s.paused = true;
    for (const m of s.mail)
      if (m.status === 'Scheduled') {
        m.status = 'Review';
        m.due = 0;
      }
  }
  async function finish(params, key) {
    const state = params.get('state'),
      item = pending.get(state);
    check(
      item && item.expires > Date.now() && item.key === key,
      'Connection expired. Retry from Settings.',
    );
    pending.delete(state);
    const { id, kind, verifier } = item,
      code = params.get('code');
    check(code, 'Mailbox connection cancelled.');
    const grant = await exchange(kind, {
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirect,
      code_verifier: verifier,
    });
    check(grant.refresh_token && grant.access_token, 'Offline mailbox permission is required.');
    const profile = await request(
      kind === 'google' ? gmail + '/profile' : graph + '?$select=mail,userPrincipalName',
      { headers: { Authorization: 'Bearer ' + grant.access_token } },
    );
    const from = address(profile.emailAddress || profile.mail || profile.userPrincipalName);
    check(/^[^\s@,<>]+@[^\s@,<>]+$/.test(from), 'Could not confirm your mailbox address.');
    check(
      db
        .prepare(
          'SELECT 1 FROM sessions JOIN users USING(email) WHERE token=? AND space=? AND owner=1 AND expires>?',
        )
        .get(key, id, Date.now()),
    );
    const s = load(id);
    resetDelivery(s);
    db.prepare(
      'INSERT OR REPLACE INTO inbox_link(space,link,kind,address,secret,since) VALUES(?,?,?,?,?,?)',
    ).run(id, randomUUID(), kind, from, seal(grant.refresh_token, id), Date.now());
    if(item.send)setMode(id,'setup');
    log(s, 'Mailbox connected', from);
    save(id, s);
    await sync(id);
  }
  function disconnect(id, s) {
    db.prepare('DELETE FROM inbox_link WHERE space=?').run(id);
    for (const [state, p] of pending) if (p.id === id) pending.delete(state);
    resetDelivery(s);
    log(s, 'Mailbox disconnected', 'Sending paused. Scheduled messages returned to review.');
  }
  async function sync(id) {
    const row = get(id);
    if (!row || working.has(id)) return;
    working.add(id);
    const started = Date.now();
    try {
      const grant = await exchange(row.kind, {
        grant_type: 'refresh_token',
        refresh_token: open(row.secret, id),
      });
      if (!grant.access_token) throw Error('Missing token');
      if (grant.refresh_token)
        db.prepare('UPDATE inbox_link SET secret=? WHERE link=?').run(
          seal(grant.refresh_token, id),
          row.link,
        );
      const snapshot = load(id),
        prefix = row.kind + ':' + row.address + ':';
      const seen = new Set(
        snapshot.mail
          .filter((m) => m.external?.startsWith(prefix))
          .map((m) => m.external.slice(prefix.length)),
      );
      const known = new Set(snapshot.people.map((p) => p.email));
      const rows = await readMessages(
        row.kind,
        grant.access_token,
        Math.max(row.since, row.last_ok - 2 * minute),
        known,
        seen,
      );
      if (get(id)?.link !== row.link) return;
      const s = load(id);
      let count = 0;
      for (const message of rows) {
        const p = s.people.find((p) => p.email === message.from);
        if (
          !p ||
          !message.id ||
          message.at < row.since ||
          confirmationOnly(s, message.from, message.body) ||
          s.mail.some((m) => m.external === prefix + message.id)
        )
          continue;
        reply(
          s,
          p,
          String(message.body).trim().slice(0, 8000) || 'Review this message in your mailbox.',
        );
        Object.assign(s.mail.at(-1), { at: message.at || started, external: prefix + message.id });
        const incoming=s.mail.at(-1);
        if(message.subject)incoming.subject=String(message.subject).replace(/[\r\n]/g,' ').slice(0,250);
        if(/^<[^<>\s]{1,300}>$/.test(message.reference||'')){
          incoming.reference=message.reference;
          incoming.threadId=message.threadId;
          incoming.mailLink=row.link;
        }
        count++;
      }
      if (count || row.problem) {
        log(s, 'Inbox synchronized', count + ' new messages');
        save(id, s);
      }
      db.prepare('UPDATE inbox_link SET last_ok=?,problem=0 WHERE link=?').run(started, row.link);
    } catch {
      if (get(id)?.link === row.link) {
        db.prepare('UPDATE inbox_link SET problem=1 WHERE link=?').run(row.link);
        if (!row.problem) {
          const s = load(id);
          log(s, 'Mailbox sync failed', 'Sending held. Retry or reconnect from Settings.');
          save(id, s);
        }
      }
    } finally {
      working.delete(id);
    }
  }
  function poll() {
    const links = db.prepare('SELECT space FROM inbox_link').all();
    return Promise.allSettled(links.map(({space}) => sync(space)));
  }
  async function send(id,message,valid,test=false){
    const row=get(id);
    if(!row?.outbound || working.has(id) || info(id).held || (!test && row.outbound!=='live'))return {status:'Review'};
    working.add(id);
    let submitted=false;
    try{
      const grant=await exchange(row.kind,{grant_type:'refresh_token',refresh_token:open(row.secret,id)});
      if(!grant.access_token)throw Error();
      if(grant.refresh_token)db.prepare('UPDATE inbox_link SET secret=? WHERE link=?').run(seal(grant.refresh_token,id),row.link);
      const google=row.kind==='google';
      const parent=message.parent?.mailLink===row.link?message.parent:null;
      const to=test?row.address:message.to;
      if(!/^[^\s@,;<>]+@[^\s@,;<>]+$/.test(to))return {status:'Review'};
      const raw=await new MailComposer({
        from:{address:row.address},to:{address:to},subject:message.subject,text:message.text,
        inReplyTo:parent?.reference,references:parent?.reference,
        disableFileAccess:true,disableUrlAccess:true
      }).compile().build();
      const current=get(id);
      if(current?.link!==row.link || current.outbound!==row.outbound || info(id).held || !valid())return {status:'Review'};
      submitted=true;
      const result=await fetch(google?gmail+'/messages/send':graph+'/sendMail',{
        method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
        headers:{Authorization:'Bearer '+grant.access_token,'Content-Type':google?'application/json':'text/plain'},
        body:google?JSON.stringify({raw:raw.toString('base64url'),threadId:parent?.threadId}):raw.toString('base64')
      });
      if(!result.ok)return {status:result.status>=500||result.status===408?'Uncertain':'Failed'};
      const providerId=google?(await result.json()).id:undefined;
      if(google?!providerId:result.status!==202)return {status:'Uncertain'};
      if(test && get(id)?.link===row.link && get(id).outbound==='setup')setMode(id,'tested');
      return {status:'Sent',providerId};
    }catch{return {status:submitted?'Uncertain':'Failed'};}
    finally{working.delete(id);}
  }
  return { begin, finish, info, disconnect, sync, poll, send, setMode };
}
