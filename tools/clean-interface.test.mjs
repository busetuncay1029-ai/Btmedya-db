import assert from "node:assert/strict";
import fs from "node:fs";

const css=fs.readFileSync("public/btmedya-clean-interface-v1.css","utf8");
const home=fs.readFileSync("public/index.html","utf8");
const homeJs=fs.readFileSync("public/home.js","utf8");
const homeCss=fs.readFileSync("public/home.css","utf8");
const mobilePolish=fs.readFileSync("public/mobile-polish-v4.css","utf8");
const portal=fs.readFileSync("public/haberler/index.html","utf8");
const pkg=JSON.parse(fs.readFileSync("package.json","utf8"));
const navigation=fs.readFileSync("public/navigation-simplification.css","utf8");
const menuJs=fs.readFileSync("public/kategori-menu.js","utf8");
const menuCss=fs.readFileSync("public/kategori-menu.css","utf8");

assert.match(home,/btmedya-clean-interface-v1\.css\?v=20261224-1/,"homepage must load the clean interface stylesheet");
assert.match(portal,/btmedya-clean-interface-v1\.css\?v=20261224-1/,"newsroom and category pages must load the same interface stylesheet");
assert.match(css,/@media\(max-width:720px\)/,"mobile breakpoint must exist");
assert.match(css,/@media\(max-width:980px\)/,"tablet breakpoint must exist");
assert.match(css,/@media\(prefers-reduced-motion:reduce\)/,"reduced-motion support must exist");
assert.match(css,/\.hero-paths-grid>a/,"homepage's three primary paths must be styled");
assert.match(css,/\.hm-kat-manset/,"category lead story must be styled");
assert.match(css,/\.hm-kart/,"news cards must be styled");
assert.match(css,/\.hm-ray/,"news category navigation must be styled");
assert.match(css,/outline:2px solid var\(--bt-clean-accent\)/,"keyboard focus must remain visible");

for(const [name,source] of [
  ["homepage markup",home],["homepage JavaScript",homeJs],
  ["homepage stylesheet",homeCss],["mobile polish stylesheet",mobilePolish],
  ["clean interface stylesheet",css]
]){
  assert.doesNotMatch(source,/bt-world|nextgen-proof-section|revenue-section|story-lab|story-stage|story-copy|story-cards|story-card(?![\w-])|story-progress|story-scroll|\.ticker\b|\.manifesto\b/i,
    name+" must not retain removed legacy homepage sections or styling/controllers");
}
assert.doesNotMatch(home,/class="ticker"|class="manifesto"|class="bt-world"|class="section nextgen-proof-section"|class="revenue-section"/,
  "duplicate homepage sections must be removed from HTML");
assert.doesNotMatch(home,/bt-home-hero-v3|revenue-engine\.css/,"inactive v3 hero CSS and revenue stylesheet must not load");
assert.doesNotMatch(homeJs,/BT WORLD NAVIGATOR|storyLab|renderStoryLab|International Growth Bridge|growth-bridge\\.css/,"removed homepage sections must not keep dead JavaScript controllers");
assert.doesNotMatch(css,/\.bt-world,.ticker,.manifesto/,"clean interface must not rely on display:none for removed blocks");
assert.equal(fs.existsSync("public/revenue-engine.css"),false,"unused revenue-only stylesheet must be deleted");

for(const id of ["news","medya","programlar","hizli-baslangic","portfoy","sosyal-akis","gercek-arsiv","ai-lab","kaynaklar","dosyalar","iletisim"]){
  assert.ok(home.includes('id="'+id+'"'),"active homepage section must remain: "+id);
}
assert.match(home,/data-giris-v5/,"current v10 intro experience must remain");
assert.match(home,/class="hero-paths-static"/,"primary three-path navigation must remain");
assert.match(home,/class="mobile-quick-nav"/,"mobile quick navigation must remain");
assert.match(home,/id="menuToggle"[^>]*aria-controls="siteMenu"/,"hamburger must retain its accessible menu target");
assert.match(home,/kategori-menu\\.js\\?v=20261011-v4c/,"the simplified category menu controller must remain loaded");
assert.match(menuJs,/role=['"]tablist['"]/,"the category menu must retain its accessible tab list");
assert.match(menuJs,/aria-selected=/,"category menu tabs must retain their selection state");
assert.match(menuJs,/const SIRA=\['haber','tanitim','sosyal'\]/,"the three primary menu groups must remain in editorial order");
assert.match(menuCss,/\.btkm-sekmeler/,"the simplified menu tab strip must remain styled");
assert.doesNotMatch(navigation,/\.mobile-quick-nav\s*\{\s*display\s*:\s*none\s*!important\s*\}/,
  "navigation simplification must not globally hide mobile quick navigation");
assert.match(pkg.scripts["ci:verify"],/clean-interface\.test\.mjs/,"clean interface regression test must run in CI");
console.log("BTMEDYA_CLEAN_INTERFACE_TESTS_OK");
