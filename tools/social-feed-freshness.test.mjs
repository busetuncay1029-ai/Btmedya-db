import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const snapshot=JSON.parse(readFileSync(new URL("../public/data/social-feed.json",import.meta.url),"utf8"));
const worker=readFileSync(new URL("../src/worker.js",import.meta.url),"utf8");
const generatedAt=Date.parse(snapshot.generated_at);
assert.equal(snapshot.mode,"verified_snapshot","the feed must identify its data as a verified snapshot");
assert.equal(snapshot.source,"Metricool","the source must be the connected Metricool account");
assert.ok(Number.isFinite(generatedAt),"the snapshot must have a valid generation timestamp");
assert.ok(Array.isArray(snapshot.items)&&snapshot.items.length>0,"the feed must contain verified recent posts");
for(const item of snapshot.items){
  const publishedAt=Date.parse(item.published_at);
  assert.ok(Number.isFinite(publishedAt),`post ${item.id} must have a valid publication timestamp`);
  assert.ok(publishedAt<=generatedAt,`post ${item.id} cannot be newer than the snapshot`);
  assert.ok(generatedAt-publishedAt<=72*60*60*1000,`post ${item.id} must be within the 72-hour snapshot window`);
  assert.ok(item.title&&item.platform&&item.url,`post ${item.id} must have a title, platform and permalink`);
}
assert.match(worker,/generated_at:snapshot\.generated_at\|\|null/,"the public API must preserve the snapshot timestamp so stale feeds expire");
assert.match(worker,/source:snapshot\.source\|\|'snapshot-fallback'/,"the public API must preserve the verified data source");
console.log("SOCIAL_FEED_FRESHNESS_GUARD_OK");
