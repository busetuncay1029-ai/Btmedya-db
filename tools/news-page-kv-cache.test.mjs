import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const worker = readFileSync(new URL('../src/worker.js', import.meta.url), 'utf8');
const start = worker.indexOf('/* HABER SAYFASI');
const end = worker.indexOf('return servisEt(request, env);', start);
assert.ok(start >= 0 && end > start, 'public news route must exist');
const route = worker.slice(start, end);

const hotCacheAt = route.indexOf('env.KV.get(pageCacheKey)');
const d1QueryAt = route.indexOf('SELECT * FROM news WHERE slug=?');
assert.ok(hotCacheAt >= 0 && hotCacheAt < d1QueryAt,
  'hot KV cache must be checked before reading D1');
assert.ok(route.includes("expirationTtl:60"),
  'hot page cache must stay short-lived to preserve freshness');
assert.ok(route.includes("expirationTtl:21600"),
  'last-good article HTML must survive the daily D1 quota window');
const staleCacheAt = route.indexOf('env.KV.get(stalePageCacheKey)');
const staticFallbackAt = route.indexOf('if(!n && env.ASSETS)');
assert.ok(staleCacheAt >= 0 && staleCacheAt < staticFallbackAt,
  'D1 failures must try the last-good KV page before static archive fallback');
assert.ok(route.includes("pageResponse(staleHtml,'KV-STALE')"),
  'stale fallback must be explicitly marked in the response');
assert.ok(route.includes("pageResponse(cachedHtml,'KV-HIT')"),
  'hot cache hits must be explicitly marked in the response');

console.log('Public news page cache: D1 reads are reduced and last-good pages survive quota failures.');
