import assert from 'node:assert/strict';
import {clientAddressResolver} from '../backend/client-address.mjs';

const request=(peer,header)=>({socket:{remoteAddress:peer},headers:header===undefined?{}:{'x-real-ip':header}});
const direct=clientAddressResolver();
assert.equal(direct(request('203.0.113.9','198.51.100.4')),'203.0.113.9');
const proxy=clientAddressResolver('127.0.0.1,172.30.0.0/24,::1');
assert.equal(proxy(request('::ffff:127.0.0.1','198.51.100.4')),'198.51.100.4');
assert.equal(proxy(request('172.30.0.7','198.51.100.5')),'198.51.100.5');
assert.equal(proxy(request('172.30.0.7','198.51.100.5, 203.0.113.9')),'172.30.0.7');
assert.equal(proxy(request('203.0.113.9','198.51.100.4')),'203.0.113.9');
assert.equal(proxy(request('::1','2001:db8::1')),'2001:db8::1');
assert.throws(()=>clientAddressResolver('not-a-network'));
console.log('PASS trusted proxy address handling, spoofed headers and IPv4-mapped peers');
