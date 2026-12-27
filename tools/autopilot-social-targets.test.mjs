import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const worker=readFileSync(new URL("../src/worker.js",import.meta.url),"utf8");
const start=worker.indexOf("const native=await queueAutopilotSocial(env,{");
assert.notEqual(start,-1,"autopilot must use the native social queue");
const end=worker.indexOf("});",start);
assert.notEqual(end,-1,"native social target configuration must close");
const block=worker.slice(start,end);
assert.match(block,/workspace_id:"btmedya-haber"/,"news must route to the BThaber workspace");
assert.match(block,/external_id:"1485951311258323",workspace_id:"btmedya-haber"/,"Facebook news target must be BThaber");
assert.match(block,/external_id:"17841472055154668",workspace_id:"btmedya-haber"/,"Instagram news target must be BThaber professional account");
assert.doesNotMatch(block,/107923075188798|17841408084433281|575215109000565/,"personal and corporate agency profiles must not receive automatic news");
console.log("AUTOPILOT_SOCIAL_TARGETS_TESTS_OK");
