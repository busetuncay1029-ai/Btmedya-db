import assert from "node:assert/strict";
import fs from "node:fs";

const homeMobile=fs.readFileSync("public/mobile-polish-v4.css","utf8");
const homeDesktop=fs.readFileSync("public/desktop-ux-v1.css","utf8");
const articleMobile=fs.readFileSync("public/mobil-tipografi.css","utf8");
const articleBase=fs.readFileSync("public/styles.css","utf8");

assert.match(homeMobile,/\.news-body p\{font-size:14px!important;line-height:1\.6!important\}/,"mobile news descriptions must remain comfortably readable");
assert.match(homeMobile,/\.portfoy-metin p,\.archive-live-card p\{font-size:13px!important;line-height:1\.5!important\}/,"mobile portfolio/archive descriptions must not collapse to 10px");
assert.match(homeDesktop,/\.news-body p\{font-size:14px!important;line-height:1\.6!important\}/,"desktop news descriptions must have a readable baseline");
assert.match(homeDesktop,/\.service-grid p,\.ai-grid p,\.source-grid p\{font-size:14px!important;line-height:1\.6!important\}/,"desktop service copy must have a readable baseline");
assert.match(articleMobile,/\.article-body p,\.article-body li\{font-size:17px!important;line-height:1\.78!important\}/,"mobile article text must be 17px with comfortable leading");
assert.match(articleMobile,/\.article-page h1\{font-size:clamp\(30px,8vw,40px\)!important/,"mobile article headlines must scale to device width");
assert.match(articleBase,/\.article-body p\{color:#c3d1db;font-size:17px;line-height:1\.82/,"desktop article copy must be at least 17px");
console.log("BTMEDYA_EDITORIAL_TYPOGRAPHY_TESTS_OK");
