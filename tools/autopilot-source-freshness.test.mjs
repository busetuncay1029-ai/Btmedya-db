import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source=readFileSync(new URL("../src/autopilot.js",import.meta.url),"utf8");
const queries=[...source.matchAll(/SELECT ni\.\* FROM news_intelligence ni LEFT JOIN news n ON n\.source_url=ni\.source_url[\s\S]*?LIMIT \??/g)].map(x=>x[0]);
assert.equal(queries.length,2,"both national and Balıkesir candidate lanes must be guarded");
for(const query of queries){
  assert.match(query,/ni\.source_published_at>=\?/, "source publication timestamp must use the indexable ISO lower bound");
  assert.match(query,/ni\.source_published_at<=\?/, "future-dated sources must be excluded");
  assert.match(query,/ni\.first_seen_at>=\?/, "discovery window must be indexable");
}
console.log("AUTOPILOT_SOURCE_FRESHNESS_TESTS_OK");
