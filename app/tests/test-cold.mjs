import assert from 'node:assert/strict';
import {currentDomainCheck,approvedRecipient,canConfigureDelivery,verificationMode} from '../backend/verifier/delivery.mjs';
import {nextStatus} from '../backend/workflow.mjs';
import {verifyAddresses} from '../backend/verifier/checks.mjs';
const at=Date.now(),email='lead@domain.com',person={id:'p',email,stage:'New',domainCheck:{email,at,status:'Routable'}};
const msg={pid:'p',status:'Scheduled',due:at,liveApproved:true,recipient:email,checkAt:at,verification:'cold'};
const space={address:'Business',people:[person],campaigns:[]};
assert.equal(verificationMode({verification:'cold'}),'cold');
assert(canConfigureDelivery({verification:'cold',from:'hello@domain.com',mailKey:'key',live:true}));
assert(currentDomainCheck(person,at));
assert.equal(nextStatus(space,msg,true,at,'cold'),'Ready');
for(const modified of [
 {...person,email:'other@domain.com'},
 {...person,blocked:true},
 {...person,domainCheck:{email,at,status:'Invalid'}},
 {...person,domainCheck:{email,at,status:'Unknown'}},
 {...person,domainCheck:{email,at:at+1,status:'Routable'}},
 {...person,domainCheck:{email:'other@domain.com',at,status:'Routable'}}])
 assert(!approvedRecipient(space,modified,msg,'cold',at));
assert(!approvedRecipient(space,person,msg,'cold',at+7*86400000));
assert(!approvedRecipient(space,person,{...msg,checkAt:at-1},'cold',at));
assert(!approvedRecipient(space,person,msg,'mailbox',at));
const rows=await verifyAddresses([email,'bad-address','contact@mailinator.com'],[],async()=>({status:'Routable',reason:'Mailbox existence unconfirmed',route:'MX found',score:80}));
assert.equal(rows[0].status,'Routable');assert.equal(rows[1].status,'Invalid');assert.equal(rows[2].status,'Disposable');
console.log('PASS cold lead verification, address binding, expiry, suppression, mode changes and owner-approved scheduling boundaries');