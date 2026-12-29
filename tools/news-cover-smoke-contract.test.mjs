import assert from "node:assert/strict";
import fs from "node:fs";

const workflow=fs.readFileSync(".github/workflows/deploy.yml","utf8");
assert.match(workflow,/api\/news\?limit=500/,"production cover smoke must query the full archive, not only the latest 20 records");
assert.doesNotMatch(workflow,/api\/news\?limit=20/,"fixed archive cover fixtures must not be hidden by a short recency window");
assert.match(workflow,/SMOKE cover \$cover_slug/,"production smoke must still validate returned cover assets");
console.log("BTMEDYA_NEWS_COVER_SMOKE_CONTRACT_OK");
