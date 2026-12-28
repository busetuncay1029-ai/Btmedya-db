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
assert.ok(route.includes("max-age=60, s-maxage=60, must-revalidate"),
  'article HTML cache must stay short-lived to preserve freshness');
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
  'static HTML archive fallback must remain available');
assert.ok(route.includes('return cacheArticleResponse(staticResponse)'),
  'static HTML archive fallback must use Cloudflare Cache API');
assert.ok(route.includes('const articleCache=caches.default'),
  'public article pages must use Cloudflare Cache API instead of writing KV');
assert.ok(route.includes('articleCache.match(articleCacheKey)'),
  'article cache must check the local edge cache before KV/D1 fallback');
assert.ok(route.includes('articleCache.put(articleCacheKey,response.clone())'),
  'article cache must use the existing 60-second public HTML response');
assert.ok(!route.includes('env.KV.put(pageCacheKey'),
  'article page cache must not consume KV writes');
assert.ok(!route.includes('newsPageKvWriteGuard'),
  'KV page write circuit breaker must no longer be necessary');

console.log('Public news page cache: hot entries stay short-lived; legacy stale entries remain readable while no longer being rewritten; published snapshot remains the durable fallback.');

assert.doesNotMatch(worker,/newsPageKvWriteGuard/,"article HTML no longer uses the KV write guard");
