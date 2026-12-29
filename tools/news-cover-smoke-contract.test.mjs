import assert from "node:assert/strict";
import fs from "node:fs";

const workflow=fs.readFileSync(".github/workflows/deploy.yml","utf8");
const coverQuery=workflow.split("\n").find(line=>line.includes("news_covers=")||line.includes("news_covers ="))||"";
assert.match(coverQuery,/api\/news\?limit=500/,"cover fixture query must request the full archive");
assert.doesNotMatch(coverQuery,/api\/news\?limit=20/,"cover fixture query must not use a short recency window");
assert.match(workflow,/SMOKE cover \$cover_slug/,"production smoke must still validate returned cover assets");
console.log("BTMEDYA_NEWS_COVER_SMOKE_CONTRACT_OK");
