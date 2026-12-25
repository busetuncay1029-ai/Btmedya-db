import assert from "node:assert/strict";
import fs from "node:fs";

const headers=fs.readFileSync("public/_headers","utf8");
const fonts=fs.readFileSync("public/assets/fonts/fonts.css","utf8");

assert.match(headers,/\/assets\/\*\s+Cache-Control: public, max-age=3600, stale-while-revalidate=86400/);
assert.match(headers,/\/assets\/fonts\/\*\s+! Cache-Control\s+Cache-Control: public, max-age=31536000, immutable/);
assert.match(headers,/\/assets\/logo\/\*-v\*\s+! Cache-Control\s+Cache-Control: public, max-age=31536000, immutable/);
assert.match(headers,/\/assets\/media\/web\/btmedya-giris-v9-dikey-poster\.jpg\s+! Cache-Control\s+Cache-Control: public, max-age=31536000, immutable/);
assert.equal((fonts.match(/\.woff2\?v=20261225-1/g)||[]).length,8,"all font files must use the versioned cache key");
assert.doesNotMatch(headers,/\/assets\/haber-kapak\/\*\s+! Cache-Control/,"article covers must keep the short refresh policy");
assert.doesNotMatch(headers,/\/assets\/kategori-kapak\/\*\s+! Cache-Control/,"category covers must keep the short refresh policy");
console.log("STATIC_ASSET_CACHE_POLICY_TESTS_OK");
