import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { shouldRunKvMaintenance } from "../src/kv-maintenance-schedule.js";

for (const minute of [0, 15, 30, 45]) {
  assert.equal(shouldRunKvMaintenance("*/5 * * * *", minute), true, `5-minute cron at :${minute} must run 15-minute maintenance`);
}
for (const minute of [5, 10, 20, 25, 35, 40, 50, 55]) {
  assert.equal(shouldRunKvMaintenance("*/5 * * * *", minute), false, `5-minute cron at :${minute} must skip KV maintenance checks`);
}
assert.equal(shouldRunKvMaintenance("0 5 * * *", 0), true);
assert.equal(shouldRunKvMaintenance("0 11 * * *", 0), true);
assert.equal(shouldRunKvMaintenance("*/15 * * * *", 15), true);
assert.equal(shouldRunKvMaintenance("0 * * * *", 0), false);
assert.equal(shouldRunKvMaintenance("*/5 * * * *", -1), false);
assert.equal(shouldRunKvMaintenance("*/5 * * * *", 60), false);

const worker = await readFile(new URL("../src/worker.js", import.meta.url), "utf8");
assert.match(worker, /if\(shouldRunKvMaintenance\(cron,minute\)\)/, "maintenance must use the 15-minute cadence guard");
assert.doesNotMatch(worker, /async function overlayStaticArchiveOnPublishedSnapshot/, "separate static-overlay KV job must be removed");
assert.doesNotMatch(worker, /await overlayStaticArchiveOnPublishedSnapshot\(env\)/, "scheduled path must not call the removed overlay job");
assert.doesNotMatch(worker, /KV\.put\(stalePageCacheKey/, "legacy stale article HTML must be read-only");
const refresh = worker.match(/async function refreshPublishedNewsSnapshot\(env\)\{[\s\S]*?\n\}/)?.[0] || "";
assert.ok(refresh, "combined published snapshot refresher must exist");
assert.match(refresh, /refresh_after:/, "cooldown must be embedded in the published snapshot");
assert.equal((refresh.match(/env\.KV\.put\(/g) || []).length, 1, "combined D1 + static archive snapshot must use one KV write");

const homepage = await readFile(new URL("../src/homepage-live-content.js", import.meta.url), "utf8");
assert.match(homepage, /JSON\.stringify\(homepageFreshData\(stale\)\)!==value/, "homepage last-good KV writes must be skipped when payload is unchanged");

console.log("KV_USAGE_OPTIMIZATION_REGRESSION_TESTS_OK");
