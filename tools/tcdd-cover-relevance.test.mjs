import assert from "node:assert/strict";
import fs from "node:fs";
import { mediaTitleMatchesStory } from "../src/autopilot.js";

const path="public/assets/haber-kapak/tcdd-77-isci-alimi-2026.svg";
const svg=fs.readFileSync(path,"utf8");
assert.match(svg,/<svg[^>]+viewBox="0 0 1200 675"/);
assert.match(svg,/TCDD 77 işçi alımı/);
assert.match(svg,/FOTOĞRAF DEĞİLDİR/);
assert.equal(mediaTitleMatchesStory("TCDD 77 İşçi Alımı · BTMEDYA özgün grafik","TCDD İşletmesi Genel Müdürlüğü 77 işçi alacak"),true);
assert.equal(mediaTitleMatchesStory("SPK şirket ihraç başvurusu görseli","TCDD İşletmesi Genel Müdürlüğü 77 işçi alacak"),false);
console.log("TCDD_COVER_RELEVANCE_TESTS_OK");