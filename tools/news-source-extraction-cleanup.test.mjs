import assert from "node:assert/strict";
import { extractPublisherArticle } from "../src/news-intelligence.js";

const realParagraphs=Array.from({length:8},(_,i)=>`<p>Ayvalık'taki eğitim programında motosiklet sürüş güvenliği, şehir içi sürüş, güvenli viraj alma ve frenleme teknikleri anlatıldı. Katılımcılara trafik kazalarının önlenmesi için uygulanabilecek yöntemler aktarıldı. Paragraf ${i+1}.</p>`).join("");
const html=`<!doctype html><html><body><main><article class="story">
${realParagraphs}
<p>Etiketler: motosiklet teori eğitimi Ayvalık Olcay Ergin Tuğba Akbaş</p>
<section class="related-posts"><h2>Diğer Gönderiler</h2><p>Yunusemre’de Kadınlar Yeni Yıl Coşkusunu El Emeği Kapı Süsleriyle Karşıladı</p></section>
<p>Ziyaret istatistikleri için analitik çerezler kullanıyoruz. Reklam çerezlerini yalnızca izninizle kullanırız. Çerez Politikası</p>
</article></main></body></html>`;
const parsed=extractPublisherArticle(html,"https://cumha.com.tr/ornek");
assert.ok(parsed.articleText.length>=600,"clean story body should remain above research threshold");
assert.ok(!parsed.articleText.includes("Etiketler:"),"tag list must not enter story body");
assert.ok(!parsed.articleText.includes("Diğer Gönderiler"),"related-post section must not enter story body");
assert.ok(!parsed.articleText.includes("Yunusemre"),"unrelated story title must not enter story body");
assert.ok(!parsed.articleText.includes("Ziyaret istatistikleri"),"cookie consent text must not enter story body");
assert.ok(!parsed.articleText.includes("Çerez Politikası"),"cookie policy text must not enter story body");
console.log("NEWS_SOURCE_EXTRACTION_CLEANUP_TESTS_OK");
