import assert from "node:assert/strict";
import fs from "node:fs";

const workflow=fs.readFileSync(".github/workflows/deploy.yml","utf8");
const coverAutomation=fs.readFileSync("tools/kapak-otomasyonu.py","utf8");
const coverWorkflow=fs.readFileSync(".github/workflows/haber-kapak-otomasyonu.yml","utf8");
const coverQuery=workflow.split("\n").find(line=>line.includes("news_covers=")||line.includes("news_covers ="))||"";
assert.match(coverQuery,/api\/news\?limit=500/,"cover fixture query must request the full archive");
assert.doesNotMatch(coverQuery,/api\/news\?limit=20/,"cover fixture query must not use a short recency window");
assert.match(workflow,/SMOKE cover \$cover_slug/,"production smoke must still validate returned cover assets");
assert.match(workflow,/SMOKE news center/,"production smoke must verify the server-rendered news center");
assert.match(workflow,/class="hm-kat-sunucu-kart"/,"news center smoke must require server-rendered article cards");
assert.match(workflow,/data-hm-sur/,"news center smoke must verify the live feed container");
assert.ok(coverAutomation.includes('VARSAYILAN_KAYNAK = "https://btmedya.com.tr/api/news?limit=100&live=1"'),"cover automation must use the live 14-day news feed");
assert.ok(coverWorkflow.includes("push:")&&coverWorkflow.includes("branches: [main]"),"cover automation must run immediately when its script, workflow or plan changes");
console.log("BTMEDYA_NEWS_COVER_SMOKE_CONTRACT_OK");
