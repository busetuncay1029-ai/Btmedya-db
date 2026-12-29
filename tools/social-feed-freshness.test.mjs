import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const snapshot=JSON.parse(readFileSync(new URL("../public/data/social-feed.json",import.meta.url),"utf8"));
const worker=readFileSync(new URL("../src/worker.js",import.meta.url),"utf8");
const generatedAt=Date.parse(snapshot.generated_at);
assert.equal(snapshot.mode,"oauth-status-only","the public feed must show OAuth status until direct posts are verifiably available");
assert.equal(snapshot.source,"BTMEDYA Direct Social","the active feed must use the native publisher, not the retired scheduler");
assert.ok(Number.isFinite(generatedAt),"the snapshot must have a valid generation timestamp");
assert.ok(Array.isArray(snapshot.profiles)&&snapshot.profiles.length>=5,"the public feed must retain official profile links");
assert.ok(Array.isArray(snapshot.items)&&snapshot.items.length===0,"unverified legacy posts must not be shown as current");
assert.doesNotMatch(JSON.stringify(snapshot),/Metricool|METRICOOL/i,"the active public snapshot must not expose retired provider metadata");
for(const profile of snapshot.profiles){
  assert.ok(profile.key&&profile.label&&profile.url&&profile.status,"each profile must have identity, link and status");
}
assert.match(worker,/generated_at:snapshot\.generated_at\|\|null/,"the public API must preserve the snapshot timestamp so stale feeds expire");
assert.match(worker,/source:snapshot\.source\|\|'snapshot-fallback'/,"the public API must preserve the native data source");
console.log("SOCIAL_FEED_FRESHNESS_GUARD_OK");
