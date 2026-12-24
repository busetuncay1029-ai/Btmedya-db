import assert from "node:assert/strict";
import fs from "node:fs";

const about=fs.readFileSync("public/hakkimizda/index.html","utf8");
const principles=fs.readFileSync("public/yayin-ilkeleri/index.html","utf8");
assert.match(about,/<title>Hakkımızda \| BTMEDYA Balıkesir Haber ve Medya Ajansı<\/title>/);
assert.match(about,/"@type":"Person"/);
assert.match(about,/"jobTitle":"Gazeteci, yapımcı ve genel yayın yönetmeni"/);
assert.doesNotMatch(about,/busetuncay74@gmail\\.com/,"personal work email must not be exposed in public structured data");
assert.match(about,/"alumniOf":\[\{"@type":"CollegeOrUniversity","name":"Gümüşhane Üniversitesi"/);
assert.match(about,/<span class="kariyer-yil">2017<\/span>[\s\S]*?<h3>Balıkesir TV<\/h3>/);
assert.match(about,/<span class="kariyer-yil">2018<\/span>[\s\S]*?<h3>Posta Gazetesi<\/h3>/);
assert.match(about,/<span class="kariyer-yil">2024<\/span>[\s\S]*?<h3>Merhaba Gazetesi<\/h3>/);
assert.match(about,/Üretim <span>alanlarımız\./);
assert.match(about,/href="\/yayin-ilkeleri\/"/);
assert.match(about,/href="\/kunye\/"/);
assert.match(about,/href="\/iletisim\/"/);
assert.match(principles,/Kaynak görünür, iddia ayrı, AI etiketli/);
assert.match(principles,/Düzeltme/);

console.log("BTMEDYA_ABOUT_EEAT_CONTENT_TESTS_OK");
