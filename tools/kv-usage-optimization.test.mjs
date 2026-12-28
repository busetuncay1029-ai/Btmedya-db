import assert from "node:assert/strict";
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

console.log("KV_MAINTENANCE_SCHEDULE_TESTS_OK");
