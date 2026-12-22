import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isRecentSourceItem, NEWS_INTEL_FEEDS } from "../src/news-intelligence.js";

const now=Date.parse("2026-12-23T00:00:00.000Z");
assert.equal(isRecentSourceItem({publishedDate:"2026-12-22T23:00:00.000Z"},now),true,"one-hour-old source should pass");
assert.equal(isRecentSourceItem({date:"2026-12-20T00:00:00.000Z"},now),true,"source inside 72-hour window should pass");
assert.equal(isRecentSourceItem({publishedDate:"2026-12-19T23:59:59.000Z"},now),false,"source older than 72 hours should fail");
assert.equal(isRecentSourceItem({title:"No date"},now),false,"undated source must not become a fresh lead");
assert.equal(isRecentSourceItem({publishedDate:"2026-12-23T00:10:00.000Z"},now),false,"future-dated source beyond clock tolerance must fail");
assert.equal(NEWS_INTEL_FEEDS.some(x=>x.id==="balikesir-haber-tv"&&x.category==="Yerel"&&x.tier==="competitor"),true,"Balıkesir Haber TV RSS should be in the local discovery lane");
const source=readFileSync(new URL("../src/news-intelligence.js",import.meta.url),"utf8");
assert.match(source,/Math\.floor\(Date\.now\(\)\/3600000\)%feedBatchCount/,"hourly source rotation must advance one batch per hour");
console.log("NEWS_INTELLIGENCE_FRESHNESS_TESTS_OK");
