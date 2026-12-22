import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const worker=readFileSync(new URL("../src/worker.js",import.meta.url),"utf8");
const auto=readFileSync(new URL("../src/autopilot.js",import.meta.url),"utf8");
const covers=readFileSync(new URL("../src/sabah-masasi.js",import.meta.url),"utf8");
const guard=readFileSync(new URL("../src/editorial-guardrails.js",import.meta.url),"utf8");

assert.match(worker,/idx_news_pub_category_date/,"category/date index bootstrap is required");
assert.match(worker,/idx_news_source_url/,"source join index is required");
assert.match(worker,/idx_news_pub_cover/,"duplicate cover index is required");
assert.match(worker,/idx_media_pub_slot_created/,"media slot index is required");
assert.match(worker,/ensureD1ReadIndexes\(env\)/,"scheduled job must install indexes");
assert.match(worker,/refreshPublishedNewsSnapshot\(env\)/,"scheduled job must refresh a last-good published-news snapshot");
assert.match(worker,/syncCuratedArchiveCorrections\(env\)/,"scheduled job must sync curated archive corrections into existing live D1 records");
assert.match(worker,/ARCHIVE_SOURCE_FIX_SLUGS/,"verified legacy source fixes must have a one-time sync list");
assert.match(worker,/ARCHIVE_COPY_FIX_SLUGS/,"verified copy rewrites must have a one-time sync list");
assert.match(worker,/UPDATE news SET source_url=\? WHERE slug=\? AND status='published'/,"source updates must only touch published news rows");
assert.match(worker,/UPDATE news SET excerpt=\?,body=\?,updated_at=\? WHERE slug=\? AND status='published'/,"copy updates must only touch published news rows");
assert.match(worker,/news:archive-corrections-sync:v1:complete/,"archive-to-D1 sync must be idempotent");
assert.match(worker,/news:published-snapshot:v1:last-good/,"published article fallback snapshot must use a stable KV key");
assert.match(worker,/newsLookupFailed/,"article pages must use KV snapshot only after failed D1 lookup");
assert.match(worker,/readPublishedNewsSnapshot\(env\)/,"article and sitemap routes must read the last-good snapshot");
assert.match(worker,/Sitemap requests use the same bounded KV snapshot/,"sitemap must not scan D1 on every crawler request");
assert.match(worker,/news:cover-duplicates:v1/,"duplicate cover scan must use shared KV cache");
assert.match(worker,/news:cover-duplicates:v1[\s\S]*?expirationTtl:900/,"duplicate cover cache must expire");
assert.match(worker,/category=\? AND slug<>\? ORDER BY published_at DESC LIMIT 3/,"related news must use category index");
assert.doesNotMatch(worker,/ORDER BY CASE WHEN category=\? THEN 0 ELSE 1 END/,"related news must not sort the entire published table");
assert.match(worker,/duplicatePlaceholders/,"admin cover filters must use cached duplicate slugs");
assert.match(covers,/news:cover-text:v1/,"cover text metadata must be cached in KV");
assert.doesNotMatch(auto,/localRequiresApproval/,"local news must not be unconditionally forced into drafts");
assert.match(auto,/approvalRequiredCategories: \["Gündem","Sağlık","Asayiş"\]/,"default manual review must stay focused on editorially sensitive categories");
assert.match(auto,/p\.autoPublishCategories\.push\('Balıkesir'\)/,"persisted policy must migrate the Balıkesir lane");
assert.match(auto,/p\.autoPublishSourceTiers\.push\('official'\)/,"official sources should be eligible for the trusted lane");
assert.match(guard,/words >= 120/,"short-form news word count gate must be consistent");
assert.match(guard,/paragraphs >= 3/,"short-form news paragraph gate must be consistent");

console.log("D1_READ_OPTIMIZATION_TESTS_OK");
