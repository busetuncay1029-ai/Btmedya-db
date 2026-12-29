import assert from "node:assert/strict";
import fs from "node:fs";

const source=fs.readFileSync("src/sabah-masasi.js","utf8");
const wrangler=fs.readFileSync("wrangler.toml","utf8");
assert.match(wrangler,/AI_PRIMARY_MODEL\s*=\s*"@cf\/meta\/llama-3\.1-8b-instruct-fp8-fast"/,"primary model should remain the efficient 8B model");
assert.match(wrangler,/AI_FALLBACK_MODEL\s*=\s*"@cf\/qwen\/qwen3\.8-27b"/,"fallback model must be current and structured-output capable");
assert.match(source,/hizmet kesintisi olmayacağı/,"fact-check prompt must explicitly audit service-interruption guarantees");
assert.match(source,/tamamlanma tarihi, çalışma süresi/,"fact-check prompt must explicitly audit unsupported dates and durations");
assert.match(source,/garanti/,"fact-check prompt must explicitly audit unsupported guarantees");
console.log("BTMEDYA_EDITORIAL_FACT_CHECK_PROMPT_OK");
