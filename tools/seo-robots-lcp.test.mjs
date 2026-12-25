import assert from "node:assert/strict";
import fs from "node:fs";

const robots=fs.readFileSync("public/robots.txt","utf8");
const worker=fs.readFileSync("src/worker.js","utf8");
const home=fs.readFileSync("public/index.html","utf8");
const intro=fs.readFileSync("public/giris-v5.js","utf8");
const deploy=fs.readFileSync(".github/workflows/deploy.yml","utf8");
const observe=fs.readFileSync(".github/workflows/worker-observability.yml","utf8");
const seoHealth=fs.readFileSync(".github/workflows/seo-health.yml","utf8");
const video=home.match(/<video data-slot="hero-video"[\s\S]*?>/)?.[0]||"";

assert.doesNotMatch(robots,/^\s*Content-Signal\s*:/im,"robots.txt must not contain non-standard Content-Signal directives");
assert.doesNotMatch(worker,/if\(url\.pathname===['"]\/robots\.txt['"]/,"do not override Cloudflare's managed robots.txt policy in the Worker");
assert.ok(deploy.includes("jq -r '.degraded // false'"),"production smoke must inspect the top-level degraded flag, not nested media metadata");
assert.ok(deploy.includes("expected Cloudflare-managed Content-Signal policy retained."),"production smoke must preserve the intended Cloudflare content-signals policy");
const robotsSmoke=deploy.slice(deploy.indexOf("robots_body="),deploy.indexOf('check_http "sitemap"'));
assert.doesNotMatch(deploy,/^\s+<<<"\$robots_body"; then/m,"no orphaned robots shell continuation may escape the run block");
assert.match(robotsSmoke,/if grep -Eiq "Content-Signal:"/,"robots smoke must inspect Cloudflare's managed policy");
assert.match(robotsSmoke,/else[\s\S]*exit 1/,"robots smoke must reject unexpected Content-Signal values");
assert.match(robotsSmoke,/fi[\s\S]*canonical sitemap declared/,"robots smoke block must close and validate the canonical sitemap");
assert.ok(deploy.includes("EDGE_PRODUCTION_VERSION_VERIFIED"),"smoke must wait for the current Worker version on its pinned edge before probing");
assert.match(deploy,/news_published_at=.*items\[0\]\.published_at/,"last-good snapshot smoke must validate the newest published story date");
assert.match(deploy,/Latest published news is older than 48 hours/,"stale publication must surface a visible warning without blocking deployment");
assert.equal((deploy.match(/news_published_at=/g)||[]).length,2,"both production smoke paths must use the published story date");
assert.doesNotMatch(deploy,/home_cover_slug/,"do not require client-rendered news cards in raw homepage HTML");
assert.equal((deploy.match(/check_http "cover-/g)||[]).length,2,"both smoke paths must verify the actual cover image URLs");
assert.ok(observe.includes('workflows: ["BTMEDYA Production Verify"]'),"Lighthouse audit must run after a successful production deployment");
assert.ok(seoHealth.includes('workflows: ["BTMEDYA Production Verify"]'),"live SEO audit must run after a successful production deployment");
assert.ok(observe.includes("secrets.CLOUDFLARE_OBSERVABILITY_TOKEN"),"observability must use its dedicated read-scoped token only");

assert.ok(video.length>0,"homepage must include the entrance video");
assert.match(video,/fetchpriority="high"/,"hero poster/video request must receive high fetch priority");
assert.match(video,/\sposter="\/assets\/media\/web\/btmedya-giris-v8-dikey-poster\.jpg\?v=20261223-1"/,"the mobile poster must be present in initial HTML for first paint");
assert.doesNotMatch(video,/\sposter="\/assets\/media\/web\/btmedya-giris-v7-ses-genis-poster\.jpg/,"do not force the desktop poster onto mobile before responsive selection");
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

assert.match(html,/poster="\/assets\/media\/web\/btmedya-giris-v8-dikey-poster\.jpg\?v=20261223-1"/,"the hero video must expose its mobile poster in the initial HTML");
console.log("BTMEDYA_ROBOTS_LCP_PROGRESSIVE_VIDEO_TESTS_OK");
