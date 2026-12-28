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
assert.ok(refresh.includes("let nextRefreshAt=Date.now()+15*60*1000"),"last-good public news snapshot must refresh within 15 minutes for freshness");
const articleStart=worker.indexOf("/* HABER SAYFASI");
const articleEnd=worker.indexOf("return servisEt(request, env);",articleStart);
const articleRoute=worker.slice(articleStart,articleEnd);
assert.ok(articleRoute.includes("const articleCache=caches.default"),"article HTML should use Cloudflare Cache API");
assert.ok(!articleRoute.includes("env.KV.put(pageCacheKey"),"article HTML must not add one KV write per unique page");
assert.ok(articleRoute.includes("articleCache.put(articleCacheKey,response.clone())"),"article HTML responses should be cached outside KV");
const cronStart=worker.indexOf('if(cron==="*/5 * * * *"){');
assert.ok(cronStart>=0,"5-minute automation cron must exist");
const heartbeatSlot=worker.slice(worker.indexOf("if(slot===0){",cronStart),worker.indexOf("}else if(slot===1){",cronStart));
assert.ok(heartbeatSlot.includes("if(minute===0){") && heartbeatSlot.includes("const h=await recordAutomationHeartbeat(env);"),"heartbeat telemetry should write at most once per hour");
const socialSlot=worker.slice(worker.indexOf("}else if(slot===1){",cronStart),worker.indexOf("}else if(slot===2){",cronStart));
assert.ok(socialSlot.includes("if(env.KV && minute===5) await env.KV.put('automation:direct-social:last'"),"direct-social telemetry should write once per hour");
assert.ok(socialSlot.includes("processDirectSocialQueue(env,5)"),"direct-social queue must keep its existing processing cadence");
const autopilotSlot=worker.slice(worker.indexOf("}else if(slot===3){",cronStart),worker.indexOf("}else if(slot===4){",cronStart));
assert.ok(autopilotSlot.includes("if(env.KV && minute===15) await env.KV.put('automation:autopilot:last'"),"autopilot telemetry should write once per hour");
assert.ok(autopilotSlot.includes("runAutopilot(env,{force:false,limit:2,skipRecentIntelligence:true})"),"autopilot execution must remain enabled on the existing half-hour schedule");

const homepage = await readFile(new URL("../src/homepage-live-content.js", import.meta.url), "utf8");
assert.match(homepage, /JSON\.stringify\(homepageFreshData\(stale\)\)!==value/, "homepage last-good KV writes must be skipped when payload is unchanged");

console.log("KV_USAGE_OPTIMIZATION_REGRESSION_TESTS_OK");
