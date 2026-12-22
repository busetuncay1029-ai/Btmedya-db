import assert from "node:assert/strict";
import { govde } from "../src/news-page.js";

const excerpt="Balıkesir’in Cuma Pazarı, kentin en yoğun alışveriş noktalarından biri olarak sebze ve meyveden tekstile kadar geniş bir ürün çeşitliliği sunuyor.";
const body=[excerpt,"İkinci paragraf farklı bilgi içeriyor.","Üçüncü paragraf haberin kalan ayrıntılarını aktarıyor."].join("\n\n");
const html=govde(body,excerpt);
assert.equal((html.match(/Balıkesir’in Cuma Pazarı/g)||[]).length,0,"the excerpt must not repeat as the first body paragraph");
assert.match(html,/İkinci paragraf/);
assert.match(html,/Üçüncü paragraf/);
const distinct=govde("İlk paragraf ayrı bir ayrıntı verir.\n\nİkinci paragraf devam eder.",excerpt);
assert.match(distinct,/İlk paragraf ayrı bir ayrıntı verir/,"distinct first body paragraphs must stay");
const rich=govde("<p>"+excerpt+"</p><p>İkinci paragraf.</p>",excerpt);
assert.doesNotMatch(rich,/Cuma Pazarı/,"duplicate rich-text lead must be removed");
assert.match(rich,/İkinci paragraf/);
console.log("NEWS_PAGE_EXCERPT_DEDUPE_TESTS_OK");
