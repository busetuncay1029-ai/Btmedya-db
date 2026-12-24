import assert from "node:assert/strict";
import fs from "node:fs";

const robots=fs.readFileSync("public/robots.txt","utf8");
const worker=fs.readFileSync("src/worker.js","utf8");
const home=fs.readFileSync("public/index.html","utf8");
const intro=fs.readFileSync("public/giris-v5.js","utf8");
const video=home.match(/<video data-slot="hero-video"[\s\S]*?>/)?.[0]||"";

assert.doesNotMatch(robots,/^\s*Content-Signal\s*:/im,"robots.txt must not contain non-standard Content-Signal directives");
const robotsRoute=worker.indexOf("if(url.pathname==='/robots.txt'");
const adminRoute=worker.indexOf("if(url.pathname.startsWith('/admin/')",robotsRoute);
assert.ok(robotsRoute>=0 && adminRoute>robotsRoute,"robots.txt must be handled before generic routes");
assert.match(worker,/source\.split\(\/\r\?\\n\/\)\.filter\(line=>!\/\^\\s\*Content-Signal\\s\*:/i,"edge response must remove stale Content-Signal body directives");
assert.match(worker,/headers\.delete\('content-signal'\)/,"robots response must not inherit a Content-Signal header");

assert.ok(video.length>0,"homepage must include the entrance video");
assert.match(video,/fetchpriority="high"/,"hero poster/video request must receive high fetch priority");
assert.doesNotMatch(video,/\sposter=/,"avoid downloading the desktop poster before responsive poster selection");
assert.match(home,/rel="preload" as="image" href="\/assets\/media\/web\/btmedya-giris-v8-dikey-poster\.jpg[^"]*" media="\(max-aspect-ratio:4\/5\)" fetchpriority="high"/,"mobile poster must be preloaded with high priority");
assert.match(home,/rel="preload" as="image" href="\/assets\/media\/web\/btmedya-giris-v7-ses-genis-poster\.jpg[^"]*" media="\(min-aspect-ratio:4\/5\)" fetchpriority="high"/,"desktop poster must be preloaded with high priority");

assert.match(intro,/baglanti\.saveData/,"intro must respect the browser data-saver preference");
assert.match(intro,/slow-2g\|2g/,"intro must avoid multi-megabyte downloads on 2G");
const skipAt=intro.indexOf("if(dusukAg){bitir();return;}");
const videoLoadAt=intro.indexOf("  yukle();",intro.indexOf("const yukle=()=>"));
assert.ok(skipAt>=0 && videoLoadAt>skipAt,"data-saver users must skip before the video source is loaded");

console.log("BTMEDYA_ROBOTS_LCP_PROGRESSIVE_VIDEO_TESTS_OK");
