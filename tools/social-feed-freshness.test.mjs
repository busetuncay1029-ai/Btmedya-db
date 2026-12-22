import assert from "node:assert/strict";
import fs from "node:fs";

const source=fs.readFileSync("public/home.js","utf8");
assert.match(source,/MAX_SOCIAL_FEED_AGE_MS=72\*60\*60\*1000/);
assert.match(source,/isFreshSocialFeed\(data\)/);
assert.match(source,/Sosyal yayın verisi 72 saatten eski veya tarih bilgisi yok/);
const snapshot=JSON.parse(fs.readFileSync("public/data/social-feed.json","utf8"));
assert.equal(snapshot.items.length,0,"Expired social posts must not be retained in the public fallback");
assert.equal(snapshot.generated_at,"","An empty fallback must never claim a fresh generation timestamp");
assert.match(snapshot.note,/güncel yayın olarak gösterilmemesi/);
console.log("SOCIAL_FEED_FRESHNESS_TESTS_OK");