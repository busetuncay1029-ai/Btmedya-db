import assert from "node:assert/strict";
import {autopilotDraftInference} from "../src/autopilot.js";
for (const hata of [new Error("HTTP 503"), Object.assign(new Error("aborted"),{name:"TimeoutError"})]) {
  const denenen=[];
  const r=await autopilotDraftInference({GEMINI_API_KEY:"test"},{messages:[]},{geminiRequest:async(_e,m)=>{denenen.push(m);if(denenen.length===1)throw hata;return {response:"{}"};}});
  assert.deepEqual(denenen,["gemini-3.8-flash","gemini-3.5-flash-lite"]);
  assert.equal(r.provider,"gemini");
}
console.log("GEMINI_YEDEK_MODEL_OK");
