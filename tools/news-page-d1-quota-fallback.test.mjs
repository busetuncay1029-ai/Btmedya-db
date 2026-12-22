import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const worker = readFileSync(new URL('../src/worker.js', import.meta.url), 'utf8');
const start = worker.indexOf('/* HABER SAYFASI');
const end = worker.indexOf('return servis', start);
assert.ok(start >= 0 && end > start, 'dynamic news route must exist');
const route = worker.slice(start, end);

assert.match(route, /try\s*\{\s*n\s*=\s*await env\.DB\.prepare\([\s\S]*?\.first\(\);\s*\}\s*catch\(e\)/,
  'D1 news lookup must catch quota/connection failures');
assert.match(route, /if\(!n && env\.ASSETS\)\s*\{/,
  'static archive must be attempted after a missing or unavailable D1 row');
assert.match(route, /if\(env\.DB\)\s*\{\s*try\s*\{\s*const vsrc/,
  'video-library reads must be optional when D1 is unavailable');
assert.match(route, /video library unavailable; rendering article without library metadata/,
  'video-library failures must not break article rendering');
assert.match(route, /if\\(env\\.DB\\)\\s*\\{\\s*try\\s*\\{[\\s\\S]*?if\\(!vlib\\) vlib=await env\\.DB\\.prepare[\\s\\S]*?catch\\(e\\)/,
  'video-library lookup must remain inside the protected D1 try/catch');

console.log('News page D1 quota fallback: static archive survives database read failures.');
