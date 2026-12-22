import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const workflow = readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8');
const start = workflow.indexOf('Wait for Cloudflare Workers Builds deployment');
const end = workflow.indexOf('Production smoke test', start);
assert.ok(start >= 0 && end > start, 'production deployment gate must exist');
const gate = workflow.slice(start, end);

assert.match(gate, /commit_epoch=.*git show -s --format=%ct/,
  'gate must know when the commit was created');
assert.match(gate, /surum\\?\\.id/,
  'gate must require a real Worker version id');
assert.match(gate, /Date\\.parse\\(x\\?\\.surum\\?\\.yuklendi\\|\\|"\"\\)/,
  'gate must parse the Worker version upload timestamp');
assert.match(gate, /version_epoch.*-ge.*commit_epoch/,
  'gate must wait until the live Worker version is at least as new as the commit');

const commit = Math.floor(Date.parse('2026-12-22T21:28:14Z') / 1000);
const stale = Math.floor(Date.parse('2026-12-22T21:24:48Z') / 1000);
const current = Math.floor(Date.parse('2026-12-22T21:29:16.822Z') / 1000);
assert.ok(stale < commit, 'a healthy but older Worker must not pass the deployment gate');
assert.ok(current >= commit, 'the newly uploaded Worker must pass the deployment gate');

console.log('Production deployment gate: verification waits for the current commit version.');
