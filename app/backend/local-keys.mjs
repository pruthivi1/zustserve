// Local installations only. Each workspace owner can supply optional
// provider keys. External server configuration always takes precedence.
import { existsSync, readFileSync, writeFileSync, renameSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes, createCipheriv, createDecipheriv } from 'node:crypto';

export function localKeys(env, origin, managed, check) {
  const enabled =
    env.LOCAL_KEY_SETUP === 'true' &&
    (env.HOST || '127.0.0.1') === '127.0.0.1' &&
    origin === 'http://127.0.0.1:' + (env.PORT || 4173);
  const path = join(env.DATA_DIR || 'data', 'local-providers.json');
  const keyFile = join(env.DATA_DIR || 'data', '.provider-key');
  const records =
    enabled && existsSync(path)
      ? JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''))
      : {};
  const model = env.LOCAL_AI_MODEL || 'gpt-5.4-mini';
  const editable = (id) => enabled && !Object.hasOwn(managed, id);
  function master() {
    if (!existsSync(keyFile)) {
      if (Object.keys(records).length) throw Error('Local provider key file missing');
      writeFileSync(keyFile, randomBytes(32), { mode: 0o600, flag: 'wx' });
    }
    return readFileSync(keyFile);
  }
  function seal(id, values) {
    const nonce = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', master(), nonce);
    cipher.setAAD(Buffer.from(id));
    return Buffer.concat([
      nonce,
      cipher.update(JSON.stringify(values), 'utf8'),
      cipher.final(),
      cipher.getAuthTag(),
    ]).toString('base64');
  }
  function reveal(id) {
    if (!records[id]) return {};
    const input = Buffer.from(records[id], 'base64');
    const decipher = createDecipheriv('aes-256-gcm', master(), input.subarray(0, 12));
    decipher.setAAD(Buffer.from(id));
    decipher.setAuthTag(input.subarray(-16));
    return JSON.parse(
      Buffer.concat([decipher.update(input.subarray(12, -16)), decipher.final()]).toString('utf8'),
    );
  }
  function get(id) {
    if (!editable(id)) return managed[id] || {};
    const { aiKey, hunterKey, indiaKey, from, mailKey, live, verification } = reveal(id);
    return { aiKey, hunterKey, indiaKey, aiModel: model, from, mailKey, verification: verification || 'mailbox', live:live === true };
  }
  function update(id, body) {
    check(editable(id), 'Local provider setup is disabled.');
    const field =
      body.provider === 'indiamart' ? 'indiaKey' : body.provider === 'openai' ? 'aiKey' : body.provider === 'hunter' ? 'hunterKey' : null;
    check(field, 'Choose OpenAI, IndiaMART or Hunter.');
    const values = reveal(id);
    if (body.remove === true) delete values[field];
    else {
      const value = typeof body.secret === 'string' ? body.secret.trim() : '';
      check(
        value.length >= 16 && value.length <= 512 && !/\s/.test(value),
        'Enter a complete provider key.',
      );
      if (field === 'aiKey')
        check(/^sk-[A-Za-z0-9_-]+$/.test(value), 'Enter an OpenAI API key starting with sk-.');
      else
        check(
          !value.startsWith('sk-') && value !== 'test-api-key',
          'Use a valid provider key.',
        );
      values[field] = value;
    }
    persist(id, values);
  }
  function delivery(id, action, from, secret) {
    check(editable(id), 'Settings are managed by the server.');
    const values = reveal(id);
    if (action === 'cold' || action === 'mailbox') {
      values.verification = action;
    } else if (action === 'setup') {
      check(typeof secret === 'string' && /^re_[a-zA-Z0-9_-]{13,509}$/.test(secret.trim()),'Enter a complete Resend key beginning with re_.');
      values.from = from;
      values.mailKey = secret.trim();
      values.live = false;
    } else if (action === 'remove') {
      delete values.mailKey;
      delete values.from;
      delete values.live;
    } else {
      check(action === 'enable' || action === 'disable','Choose a delivery setting.');
      check(action === 'disable' || (values.from && values.mailKey),'Save a Resend sender first.');
      values.live = action === 'enable';
    }
    persist(id, values);
  }
  function persist(id, values) {
    const next = { ...records };
    if (Object.keys(values).length) next[id] = seal(id, values);
    else delete next[id];
    const temp = path + '.' + randomBytes(8).toString('hex') + '.tmp';
    try {
      writeFileSync(temp, JSON.stringify(next, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
      renameSync(temp, path);
    } finally {
      if (existsSync(temp)) unlinkSync(temp);
    }
    if (next[id]) records[id] = next[id];
    else delete records[id];
  }
  return { editable, get, update, delivery, model };
}
