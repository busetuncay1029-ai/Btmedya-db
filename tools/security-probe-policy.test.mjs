import assert from 'node:assert/strict';
import { isSecurityProbeFailure, isUnexpectedSecurityProbeSuccess } from './security-probe-policy.mjs';

for (const status of [200,201,202,204,206]) {
  assert.equal(isUnexpectedSecurityProbeSuccess(status),true,`HTTP ${status} must be treated as exposed`);
  assert.equal(isSecurityProbeFailure({status}),true);
}
for (const status of [301,302,303,307,308,401,403,404,410]) {
  assert.equal(isUnexpectedSecurityProbeSuccess(status),false);
  assert.equal(isSecurityProbeFailure({status}),false,`HTTP ${status} is a redirect or denied/missing path`);
}
for (const status of [0,500,502,503]) {
  assert.equal(isSecurityProbeFailure({status}),true,`HTTP ${status} must fail the probe`);
}
assert.equal(isSecurityProbeFailure({status:404,error:'not found'}),false);
console.log('WORKER_SECURITY_PROBE_POLICY_TESTS_OK');
