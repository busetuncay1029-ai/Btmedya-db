import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createDailyKvWriteGuard } from "../src/daily-kv-write-guard.js";

let clock = Date.UTC(2026, 11, 27, 23, 59, 59);
const writeGuard = createDailyKvWriteGuard(() => clock);
assert.equal(writeGuard.canWrite(), true, 'page cache writes begin enabled');
assert.equal(writeGuard.recordError(new Error('KV put() limit exceeded for the day')), 'daily-limit');
assert.equal(writeGuard.canWrite(), false, 'daily quota failure pauses further page cache writes');
assert.equal(writeGuard.recordError(new Error('KV put() limit exceeded for the day')), 'suppressed',
  'already-paused writes do not generate repeated quota warnings');
clock = Date.UTC(2026, 11, 28, 0, 0, 0);
assert.equal(writeGuard.canWrite(), true, 'page cache writes resume after the UTC daily reset');
assert.equal(writeGuard.recordError(new Error('temporary KV transport error')), 'other',
  'non-quota errors preserve the existing retry behavior');
assert.equal(writeGuard.canWrite(), true, 'temporary errors do not trip the daily quota guard');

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
assert.ok(route.includes("env.KV.get(stalePageCacheKey)"),
  'existing last-good article HTML remains readable during migration');
assert.ok(!route.includes("KV.put(stalePageCacheKey"),
  'legacy stale HTML entries must be read-only and allowed to expire naturally');
assert.ok(worker.includes("news:published-snapshot:v1:last-good"),
  'the combined published-news snapshot remains the durable fallback source');
const staleCacheAt = route.indexOf('env.KV.get(stalePageCacheKey)');
const staticFallbackAt = route.indexOf('if(!n && env.ASSETS)');
assert.ok(staleCacheAt >= 0 && staleCacheAt < staticFallbackAt,
  'D1 failures must try the last-good KV page before static archive fallback');
assert.ok(route.includes("pageResponse(staleHtml,'KV-STALE')"),
  'stale fallback must be explicitly marked in the response');
assert.ok(route.includes("pageResponse(cachedHtml,'KV-HIT')"),
  'hot cache hits must be explicitly marked in the response');
assert.ok(route.includes('const staticResponse=await servisEt(request,env)'),
  'static HTML archive fallback must be cached after it is served');
assert.ok(route.includes('staticResponse.clone().text()'),
  'static HTML response must be copied safely before KV storage');
assert.ok(route.includes('static HTML KV cache write failed'),
  'static archive cache failures must not break article rendering');

console.log('Public news page cache: hot entries stay short-lived; legacy stale entries remain readable while no longer being rewritten; published snapshot remains the durable fallback.');

assert.ok(worker.includes('newsPageKvWriteGuard.canWrite()'),
  'article HTML cache writes must consult the daily KV write guard');
assert.ok(worker.includes('newsPageKvWriteGuard.recordError(e)'),
  'article HTML cache failures must update the daily KV write guard');
