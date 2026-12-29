import assert from "node:assert/strict";
import fs from "node:fs";

const wrangler=fs.readFileSync("wrangler.toml","utf8");
const worker=fs.readFileSync("src/worker.js","utf8");
const home=fs.readFileSync("public/index.html","utf8");
const measure=fs.readFileSync("public/olcum.js","utf8");
const deploy=fs.readFileSync(".github/workflows/deploy.yml","utf8");
const secretSync=fs.readFileSync(".github/workflows/sync-worker-secrets.yml","utf8");

assert.match(wrangler,/BTMEDYA_SOCIAL_PUBLISHER\s*=\s*"direct"/,"native Direct Social must be the only configured publisher");
assert.match(wrangler,/AI_PRIMARY_MODEL\s*=\s*"@cf\/meta\/llama-3\.1-8b-instruct-fp8-fast"/,"use a free-tier efficient primary model");
assert.match(wrangler,/AI_FALLBACK_MODEL\s*=\s*"@cf\/meta\/llama-3\.2-1b-instruct"/,"use a low-neuron fallback model");
assert.doesNotMatch(wrangler,/^\s*METRICOOL_[A-Z0-9_]+\s*=/m,"paid Metricool environment variables must not be configured");
assert.doesNotMatch(worker,/https:\/\/tracker\.metricool\.com/i,"Metricool must not be allowed by the production CSP");
assert.doesNotMatch(home,/tracker\.metricool\.com/i,"homepage must not preconnect to Metricool");
assert.doesNotMatch(measure,/tracker\.metricool\.com|c8e19cd28971fcef340713b1f1b81555/i,"public measurement must not load or identify a Metricool tracker");
assert.doesNotMatch(deploy,/wrangler deploy[^\n]*--keep-vars/i,"production deployment must reconcile and remove retired dashboard variables");
assert.doesNotMatch(secretSync,/METRICOOL/i,"secret sync workflow must not recreate or validate retired Metricool credentials");
console.log("BTMEDYA_NO_METRICOOL_RUNTIME_TESTS_OK");
