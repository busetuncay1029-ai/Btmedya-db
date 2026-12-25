import assert from "node:assert/strict";
import {
  autopilotDraftInference,
  workersAiNextQuotaResetAt,
  workersAiQuotaError
} from "../src/autopilot.js";

const now=Date.UTC(2026,11,25,14,48,0);
assert.equal(new Date(workersAiNextQuotaResetAt(now)).toISOString(),"2026-12-26T00:05:00.000Z");
assert.equal(workersAiQuotaError(new Error("4006: you have used up your daily free allocation of 10,000 neurons")),true);
assert.equal(workersAiQuotaError(new Error("3040: out of capacity")),false);

const geminiEnv={
  GEMINI_API_KEY:"test-only-not-a-real-key",
  AI:{run:async()=>{throw new Error("Workers AI must not be called when Gemini succeeds");}},
  KV:{get:async()=>null,put:async()=>{}}
};
let geminiCalls=0;
const gemini=await autopilotDraftInference(geminiEnv,{messages:[],max_tokens:1000},{
  now,
  geminiRequest:async(_env,model,payload)=>{
    geminiCalls++;
    assert.equal(model,"gemini-3.8-flash");
    assert.equal(payload.max_tokens,1000);
    return {response:"{}",modelVersion:model};
  }
});
assert.equal(gemini.provider,"gemini");
assert.equal(geminiCalls,1);

const store=new Map();
const writes=[];
let workersCalls=0;
const workersEnv={
  AI_PRIMARY_MODEL:"@cf/openai/gpt-oss-120b",
  AI:{run:async()=>{workersCalls++;throw new Error("4006: you have used up your daily free allocation of 10,000 neurons");}},
  KV:{
    get:async key=>store.get(key)||null,
    put:async(key,value,options)=>{store.set(key,value);writes.push({key,value,options});}
  }
};
await assert.rejects(
  autopilotDraftInference(workersEnv,{messages:[]},{now,geminiRequest:async()=>{throw new Error("Gemini unavailable");}}),
  error=>error.code==="BTMEDYA_AI_QUOTA_WAIT"&&error.retryAt===workersAiNextQuotaResetAt(now)
);
assert.equal(workersCalls,1);
assert.equal(writes.length,1);
await assert.rejects(
  autopilotDraftInference(workersEnv,{messages:[]},{now:now+60_000,geminiRequest:async()=>{throw new Error("Gemini unavailable");}}),
  error=>error.code==="BTMEDYA_AI_QUOTA_WAIT"&&error.retryAt===workersAiNextQuotaResetAt(now)
);
assert.equal(workersCalls,1,"quota circuit must prevent repeated Workers AI calls");
console.log("AUTOPILOT_AI_PROVIDER_AND_QUOTA_TESTS_OK");
