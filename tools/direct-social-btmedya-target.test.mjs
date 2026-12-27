import assert from "node:assert/strict";
import { buildDirectSocialTargetFilter, workspaceExists } from "../src/direct-social.js";

const targets=[
  {provider:"facebook",external_id:"575215109000565",workspace_id:"btmedya"},
  {provider:"instagram",external_id:"17841408084433281",workspace_id:"buse-tuncay"},
  {provider:"wordpress",external_id:"ignored",workspace_id:"btmedya"},
  {provider:"instagram",external_id:"",workspace_id:"buse-tuncay"}
];
const filter=buildDirectSocialTargetFilter(targets);
assert.equal((filter.sql.match(/c\.provider=\?/g)||[]).length,2);
assert.deepEqual(filter.params,[
  "facebook","575215109000565","btmedya",
  "instagram","17841408084433281","buse-tuncay"
]);
assert.equal(buildDirectSocialTargetFilter([]).sql,"");
assert.deepEqual(buildDirectSocialTargetFilter([]).params,[]);
assert.equal(await workspaceExists({},"agency","btmedya"),true,"BTMEDYA corporate workspace may connect Meta");
assert.equal(await workspaceExists({},"agency","btmedya-haber"),true,"BThaber news workspace may connect Meta");
assert.equal(await workspaceExists({},"agency","buse-tuncay"),false,"personal workspace cannot be used through agency OAuth");
console.log("DIRECT_SOCIAL_BTMEDYA_TARGET_FILTER_TESTS_OK");
