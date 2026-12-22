import assert from "node:assert/strict";
import { renderHomepageNewsCard, renderHomepageStoryCards, renderHomepageRadarCards, formatHomepageDate } from "../src/homepage-live-content.js";

const news={slug:"tcdd-77-isci-alimi",title:"TCDD 77 işçi alacak",category:"Ekonomi",excerpt:"Başvurular 25 Aralık'ta bitiyor.",cover_url:"/assets/haber-kapak/tcdd-77-isci-alimi-2026.svg",original_date:"2026-12-21T09:57:00.000Z",archive_note:"BTMEDYA özgün editoryal grafik; fotoğraf değildir."};
const card=renderHomepageNewsCard(news,0);
assert.match(card,/TCDD 77 işçi alacak/);
assert.match(card,/tcdd-77-isci-alimi/);
assert.match(card,/BTMEDYA ÖZGÜN GRAFİK/);
assert.match(renderHomepageStoryCards([news]),/TCDD 77 işçi alacak/);
assert.match(renderHomepageRadarCards([{title:"Kepsut MYO buluşması",source_url:"https://balikesir.edu.tr/haberler/202612181757",source_name:"Balıkesir Üniversitesi",source_published_at:"2026-12-18T14:57:00.000Z"}]),/BALIKESİR ÜNİVERSİTESİ KAYNAĞI/);
assert.equal(formatHomepageDate("not-a-date"),"");
console.log("HOMEPAGE_LIVE_CONTENT_TESTS_OK");
import { renderHomepageUnavailableContent } from "../src/homepage-live-content.js";
const unavailable=renderHomepageUnavailableContent();
assert.match(unavailable.news,/Canlı haber akışı geçici olarak alınamıyor/);
assert.match(unavailable.news,/eski haberler bu alanda gösterilmiyor/);
assert.match(unavailable.stories,/Güncel haber verisi bekleniyor/);
assert.match(unavailable.radar,/Eski kurum kayıtları güncelmiş gibi gösterilmiyor/);
console.log("HOMEPAGE_STALE_CONTENT_GUARD_TESTS_OK");
