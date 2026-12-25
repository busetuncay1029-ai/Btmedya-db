import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source=readFileSync(new URL("../src/autopilot.js",import.meta.url),"utf8");
const directSocial=readFileSync(new URL("../src/direct-social.js",import.meta.url),"utf8");
const metricool=readFileSync(new URL("../src/metricool-scheduler.js",import.meta.url),"utf8");
const quality=readFileSync(new URL("../src/news-quality.js",import.meta.url),"utf8");
const worker=readFileSync(new URL("../src/worker.js",import.meta.url),"utf8");
const queries=[...source.matchAll(/SELECT ni\.\* FROM news_intelligence ni LEFT JOIN news n ON n\.source_url=ni\.source_url[\s\S]*?LIMIT \??/g)].map(x=>x[0]);
assert.equal(queries.length,2,"both national and Balıkesir candidate lanes must be guarded");
for(const query of queries){
  assert.match(query,/ni\.source_published_at>=\?/, "source publication timestamp must use the indexable ISO lower bound");
  assert.match(query,/ni\.source_published_at<=\?/, "future-dated sources must be excluded");
  assert.match(query,/ni\.first_seen_at>=\?/, "discovery window must be indexable");
}
assert.match(source,/source_date_kind='published'/,"autopilot must require an authoritative publication date kind");
assert.match(source,/newsFreshness\(candidate,\{now:Date\.now\(\),maxAgeHours:48,sourceOnly:true\}\)/,"autopilot must use source dates, not CMS edit/publication dates");
assert.match(directSocial,/newsFreshness\(news,\{now:Date\.now\(\),maxAgeHours:48,sourceOnly:true\}\)/,"native social queue and dispatch must revalidate source freshness");
assert.match(metricool,/newsFreshness\(news\|\|\{\},\{now:Date\.now\(\),maxAgeHours:48,sourceOnly:true\}\)/,"Metricool handoff must revalidate source freshness");
assert.match(worker,/newsFreshness\(n,\{now:Date\.now\(\),maxAgeHours:48,sourceOnly:true\}\)/,"legacy autopilot schedule creation must require a source date");
assert.match(quality,/sourceOnly\s*&&\s*String\(record\?\.source_date_kind\|\|""\)\.toLowerCase\(\)!=="published"/,"source-only freshness must require verified provenance");
assert.match(source,/source_date_kind=CASE WHEN excluded\.source_date_kind='published'/,"newly verified dates must replace any legacy original_date on the matching news record");
assert.equal((directSocial.match(/source_date_kind FROM news WHERE slug/g)||[]).length,2,"direct social prequeue and delivery checks must fetch the provenance marker");
assert.match(metricool,/source_date_kind FROM news WHERE slug/,"Metricool gates must fetch the provenance marker");
assert.match(worker,/original_date,n\.source_date_kind,n\.updated_at/,"auto social drafts must fetch the provenance marker");
console.log("AUTOPILOT_SOURCE_FRESHNESS_TESTS_OK");
