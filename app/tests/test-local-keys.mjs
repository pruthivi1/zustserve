import { strict as assert } from 'node:assert';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { localKeys } from '../backend/local-keys.mjs';
const data = mkdtempSync(join(tmpdir(), 'relaydesk-private-test-'));
const options = { DATA_DIR: data, LOCAL_KEY_SETUP: 'true' };
const origin = 'http://127.0.0.1:4173';
const open = () => localKeys(options, origin, {}, assert);
const vault = open();
const aiKey = 'sk-' + 'synthetic'.repeat(5),
  hunterKey = 'example'.repeat(4);
vault.update('one', { provider: 'openai', secret: aiKey });
assert.equal(open().get('one').aiKey, aiKey);
assert.equal(open().get('one').live, false);
assert.equal(open().get('two').aiKey, undefined);
assert.equal(open().get('one').hunterKey, undefined);
vault.update('one', { provider: 'hunter', secret: hunterKey });
assert.equal(open().get('one').hunterKey, hunterKey);
const indiaKey='mock-india-seller-12345';
vault.update('one',{provider:'indiamart',secret:indiaKey});
assert.equal(open().get('one').indiaKey,indiaKey);
assert.equal(open().get('two').indiaKey,undefined);
for (const key of [aiKey, hunterKey,indiaKey])
  assert.equal(readFileSync(join(data, 'local-providers.json'), 'utf8').includes(key), false);
vault.update('one', { provider: 'openai', remove: true });
assert.equal(open().get('one').aiKey, undefined);
assert.equal(open().get('one').hunterKey, hunterKey);
assert.throws(() => vault.update('one', { provider: 'openai', secret: 'something bad' }));
assert.throws(() => vault.update('one', { provider: 'hunter', secret: aiKey }));
assert.throws(() => vault.update('one', { provider: 'other', secret: hunterKey }));
assert(!localKeys(options, origin, { one: { aiKey: 'managed' } }, assert).editable('one'));
assert(!localKeys({ ...options, HOST: '0.0.0.0' }, origin, {}, assert).editable('one'));
assert(!localKeys(options, 'https://example.org', {}, assert).editable('one'));
console.log(
  'PASS private provider storage, optional Hunter, persistence, workspace separation, removal and local-only access',
);
