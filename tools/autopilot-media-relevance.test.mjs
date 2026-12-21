import assert from "node:assert/strict";
import { mediaTitleMatchesStory } from "../src/autopilot.js";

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
console.log("AUTOPILOT_MEDIA_RELEVANCE_TESTS_OK");