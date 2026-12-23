import assert from "node:assert/strict";
import fs from "node:fs";

const css=fs.readFileSync("public/btmedya-clean-interface-v1.css","utf8");
const home=fs.readFileSync("public/index.html","utf8");
const portal=fs.readFileSync("public/haberler/index.html","utf8");
const pkg=JSON.parse(fs.readFileSync("package.json","utf8"));
const navigation=fs.readFileSync("public/navigation-simplification.css","utf8");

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
assert.match(css,/\.bt-world,.ticker,.manifesto,.editorial-compass,.story-lab,.nextgen-proof-section,.revenue-section\{display:none!important\}/,"repeated decorative and duplicate sections should be suppressed");
assert.doesNotMatch(navigation,/\.mobile-quick-nav\s*\{\s*display\s*:\s*none\s*!important\s*\}/,"navigation simplification must not globally hide the mobile quick navigation");
assert.match(pkg.scripts["ci:verify"],/clean-interface\.test\.mjs/,"clean interface regression test must run in CI");
console.log("BTMEDYA_CLEAN_INTERFACE_TESTS_OK");
