import assert from "node:assert/strict";
import fs from "node:fs";

const robots=fs.readFileSync("public/robots.txt","utf8");
const worker=fs.readFileSync("src/worker.js","utf8");
const home=fs.readFileSync("public/index.html","utf8");
const intro=fs.readFileSync("public/giris-v5.js","utf8");
const deploy=fs.readFileSync(".github/workflows/deploy.yml","utf8");
const observe=fs.readFileSync(".github/workflows/worker-observability.yml","utf8");
const video=home.match(/<video data-slot="hero-video"[\s\S]*?>/)?.[0]||"";

assert.doesNotMatch(robots,/^\s*Content-Signal\s*:/im,"robots.txt must not contain non-standard Content-Signal directives");
const robotsRoute=worker.indexOf("if(url.pathname==='/robots.txt'");
const adminRoute=worker.indexOf("if(url.pathname.startsWith('/admin/')",robotsRoute);
assert.ok(robotsRoute>=0 && adminRoute>robotsRoute,"robots.txt must be handled before generic routes");
assert.ok(worker.includes("source.split(/\\r?\\n/)"),"edge route must split robots.txt into lines");
assert.ok(worker.includes("filter(line=>!/^\\s*Content-Signal\\s*:/i.test(line))"),"edge response must remove stale Content-Signal body directives");
assert.match(worker,/headers\.delete\('content-signal'\)/,"robots response must not inherit a Content-Signal header");
assert.ok(deploy.includes("jq -r '.degraded // false'"),"production smoke must inspect the top-level degraded flag, not nested media metadata");
assert.ok(deploy.includes("SMOKE robots: no unsupported directives; canonical sitemap declared."),"production smoke must reject the unsupported robots directive");
assert.ok(deploy.includes("EDGE_PRODUCTION_VERSION_VERIFIED"),"smoke must wait for the current Worker version on its pinned edge before probing");
assert.ok(observe.includes('workflows: ["BTMEDYA Production Verify"]'),"Lighthouse audit must run after a successful production deployment");
assert.ok(observe.includes("secrets.CLOUDFLARE_OBSERVABILITY_TOKEN"),"observability must use its dedicated read-scoped token only");

assert.ok(video.length>0,"homepage must include the entrance video");
assert.match(video,/fetchpriority="high"/,"hero poster/video request must receive high fetch priority");
assert.doesNotMatch(video,/\sposter=/,"avoid downloading the desktop poster before responsive poster selection");
assert.match(home,/rel="preload" as="image" href="\/assets\/media\/web\/btmedya-giris-v8-dikey-poster\.jpg[^"]*" media="\(max-aspect-ratio:4\/5\)" fetchpriority="high"/,"mobile poster must be preloaded with high priority");
assert.match(home,/rel="preload" as="image" href="\/assets\/media\/web\/btmedya-giris-v7-ses-genis-poster\.jpg[^"]*" media="\(min-aspect-ratio:4\/5\)" fetchpriority="high"/,"desktop poster must be preloaded with high priority");

assert.match(intro,/webmDestekli&&webm\?webm:mp4/,"WebM-capable browsers must receive the smaller WebM video before MP4 fallback");
assert.match(home,/data-dikey-webm="\/assets\/media\/web\/btmedya-giris-v8-dikey\.webm/,"mobile intro must point to the compressed v8 WebM asset");
const mobileWebmBytes=fs.statSync("public/assets/media/web/btmedya-giris-v8-dikey.webm").size;
const mobileMp4Bytes=fs.statSync("public/assets/media/web/btmedya-giris-v8-dikey.mp4").size;
assert.ok(mobileWebmBytes<mobileMp4Bytes*0.5,"mobile WebM should be at least 50% smaller than MP4");
assert.match(intro,/baglanti\.saveData/,"intro must respect the browser data-saver preference");
assert.match(intro,/slow-2g\|2g/,"intro must avoid multi-megabyte downloads on 2G");
const skipAt=intro.indexOf("if(dusukAg){bitir();return;}");
const initialBootAt=intro.lastIndexOf("  kur();\n  yukle();\n  if(window.btYuvalar");
assert.ok(skipAt>=0 && initialBootAt>skipAt,"data-saver users must skip before the initial video boot sequence");

console.log("BTMEDYA_ROBOTS_LCP_PROGRESSIVE_VIDEO_TESTS_OK");
