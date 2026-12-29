import assert from "node:assert/strict";
import { renderNewsCenterFeed } from "../src/news-center-renderer.js";

const now=Date.parse("2026-12-29T08:00:00Z");
const result=renderNewsCenterFeed([
 {slug:"gonen-haber",title:"Gönen'de İçme Suyu Çalışması",excerpt:"Güncel haber spotu",category:"Balıkesir",kategori_anahtari:"balikesir",published_at:"2026-12-29T06:00:00Z",status:"published",cover_url:"/assets/kategori-kapak/balikesir-sosyal.jpg",cover_card_url:"/assets/kategori-kapak/balikesir-sosyal.jpg"},
 {slug:"old-haber",title:"Eski haber",excerpt:"Arşiv",category:"Balıkesir",published_at:"2026-11-01T06:00:00Z",status:"published"},
 {slug:"future-haber",title:"Gelecek tarihli haber",excerpt:"İleri tarih",category:"Balıkesir",published_at:"2026-12-30T06:00:00Z",status:"published"},
 {slug:"draft-haber",title:"Taslak",excerpt:"Yayın değil",category:"Balıkesir",published_at:"2026-12-29T06:00:00Z",status:"draft"}
],{now});

assert.equal(result.count,1,"only current published stories should be server-rendered");
assert.match(result.cardsHtml,/Gönen&#39;de İçme Suyu Çalışması/,"headlines must be HTML escaped");
assert.match(result.cardsHtml,/ÖZGÜN EDİTORYAL GRAFİK/,"category placeholder cover must become a labelled original graphic, not a misleading photo");
assert.doesNotMatch(result.cardsHtml,/balikesir-sosyal\.jpg/,"generic category art must not be shown as a story-specific photo");
assert.match(result.cardsHtml,/href="\/haberler\/gonen-haber"/,"cards must link to the canonical article route");
assert.match(result.timelineHtml,/Gönen&#39;de İçme Suyu Çalışması/,"live timeline must include the same current story");
const empty=renderNewsCenterFeed([],{now});
assert.equal(empty.count,0);
assert.match(empty.cardsHtml,/Son 14 gün içinde yayımlanmış haber bulunmuyor/);
console.log("BTMEDYA_NEWS_CENTER_SSR_TESTS_OK");
