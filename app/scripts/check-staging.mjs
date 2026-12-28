import assert from 'node:assert/strict';
const origin='http://127.0.0.1:'+Number(process.env.PORT||4173);
for(const path of ['/health','/ready']){
  const r=await fetch(origin+path,{signal:AbortSignal.timeout(5000)});
  assert.equal(r.status,200,path);
}
const page=await fetch(origin);
assert.equal(page.status,200);
assert.match(await page.text(),/<title>[^<]*Zustserve/i);
const state=await fetch(origin+'/api',{method:'POST',headers:{origin,'content-type':'application/json'},
  body:JSON.stringify({action:'state'})}).then(r=>r.json());
assert.equal(state.auth,false);
assert.equal(state.flags.demo,false);
assert.equal(state.flags.signup,false);
console.log('PASS private staging startup, readiness, home page and closed registration');
