import assert from "node:assert/strict";
import { mediaTitleMatchesStory, editorialCoverPrompt } from "../src/autopilot.js";

assert.equal(
  mediaTitleMatchesStory(
    "BTMEDYA Haber - SPK'den Şirketlerin İhraç Başvurularına Onay",
    "TCDD İşletmesi Genel Müdürlüğü 77 işçi alacak"
  ),
  false,
  "A same-category SPK image must not be assigned to a TCDD recruitment story"
);
assert.equal(
  mediaTitleMatchesStory(
    "TCDD 77 İşçi Alımı - İş İlanı Görseli",
    "TCDD İşletmesi Genel Müdürlüğü 77 işçi alacak"
  ),
  true,
  "A subject-matched TCDD cover should pass"
);
assert.equal(
  mediaTitleMatchesStory(
    "Balıkesir Ekonomi Haberleri",
    "TCDD İşletmesi Genel Müdürlüğü 77 işçi alacak"
  ),
  false,
  "Category and generic editorial terms are not subject matches"
);
assert.equal(mediaTitleMatchesStory("", "TCDD 77 işçi alacak"), false);
assert.equal(mediaTitleMatchesStory("TCDD 77 işçi alacak", ""), false);

const generatedPrompt=editorialCoverPrompt({
  title:"Türkiye'nin rüzgâr ve güneş enerjisi gücü 45 bin megavatı aştı",
  excerpt:"Rüzgâr ve güneş enerjisinin toplam kurulu gücü yükseldi.",
  article_text:"Enerji ve Tabii Kaynaklar Bakanı açıklama yaptı."
});
assert.match(generatedPrompt,/rüzgâr ve güneş enerjisi/i);
assert.match(generatedPrompt,/Landscape 16:9/);
assert.match(generatedPrompt,/No words, no letters/);
assert.match(generatedPrompt,/not a generic category symbol/);
assert.match(generatedPrompt,/Do not invent or depict a real identifiable person/);
console.log("AUTOPILOT_MEDIA_RELEVANCE_TESTS_OK");