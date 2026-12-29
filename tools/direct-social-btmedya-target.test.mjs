import assert from "node:assert/strict";
import { buildDirectSocialTargetFilter, workspaceExists, metaPageTargetsForWorkspace } from "../src/direct-social.js";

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

const metaPages=[
  {id:"575215109000565",name:"BTmedya",instagram_business_account:{id:"17841408084433281"}},
  {id:"1485951311258323",name:"BThaber",instagram_business_account:{id:"17841472055154668"}},
  {id:"999999999",name:"Unrelated Page",instagram_business_account:{id:"199999999"}}
];
const corporate=metaPageTargetsForWorkspace(metaPages,"agency","btmedya");
assert.deepEqual(corporate.map(x=>({id:x.page.id,facebook:x.allowFacebook,instagram:x.allowInstagram})),[
  {id:"575215109000565",facebook:true,instagram:false}
],"BTMEDYA workspace must not import unrelated Instagram or BThaber");
const newsroom=metaPageTargetsForWorkspace(metaPages,"agency","btmedya-haber");
assert.deepEqual(newsroom.map(x=>({id:x.page.id,facebook:x.allowFacebook,instagram:x.allowInstagram})),[
  {id:"1485951311258323",facebook:true,instagram:true}
],"BThaber workspace may import only its Facebook Page and linked bthaber10 Instagram account");
assert.deepEqual(metaPageTargetsForWorkspace(metaPages,"agency","unknown-workspace"),[],"unknown agency workspaces fail closed");
assert.equal(metaPageTargetsForWorkspace(metaPages,"client","client-workspace").length,3,"client workspaces retain existing behavior");

console.log("DIRECT_SOCIAL_BTMEDYA_TARGET_FILTER_TESTS_OK");
