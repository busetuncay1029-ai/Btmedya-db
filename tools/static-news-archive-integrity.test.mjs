import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const news=JSON.parse(readFileSync(new URL("../public/data/haberler.json",import.meta.url),"utf8"));
const credits=JSON.parse(readFileSync(new URL("../public/data/haber-kapak-kaynagi.json",import.meta.url),"utf8"));
const media=JSON.parse(readFileSync(new URL("../public/data/medya-listesi.json",import.meta.url),"utf8"));
const assets=new Set(media.map(x=>String(x.path||"").toLowerCase()));
const problems=[];
for(const item of news){
  if(!item.source_url || !/^https:\/\//i.test(item.source_url)) problems.push(item.slug+":source");
  if(!credits[item.slug]) problems.push(item.slug+":cover-metadata");
  const hasCover=["webp","svg","png","jpg","jpeg","avif"].some(ext=>assets.has("haber-kapak/"+item.slug+"."+ext));
  if(!hasCover) problems.push(item.slug+":cover-asset");
  const paragraphs=(Array.isArray(item.body)?item.body:[String(item.body||"")]).map(x=>x.trim()).filter(Boolean);
  const normalized=paragraphs.map(x=>x.toLocaleLowerCase("tr-TR").replace(/\s+/g," "));
  if(new Set(normalized).size!==normalized.length) problems.push(item.slug+":duplicate-paragraph");
  if(item.original_date && /\d{1,2}\s+[\p{L}]+\s+\d{4}/u.test(item.original_date) && !/^\d{4}-\d{2}-\d{2}/.test(String(item.published_at||""))) problems.push(item.slug+":missing-iso-date");
}
assert.deepEqual(problems,[]);
const expectedSources={
  "balikesir-in-en-kalabalik-pazari": "https://gazetemerhaba.com/gundem/balikesirin-en-kalabalik-pazari-79132",
  "balikesir-de-berber-ve-kuafor-fiyatlari-el-yakiyor": "https://gazetemerhaba.com/gundem/balikesirde-berber-ve-kuafor-fiyatlari-el-79005",
  "okul-doneminde-ayakkabicilar-carsisi-na-yogun-ilgi": "https://gazetemerhaba.com/gundem/okul-doneminde-ayakkabicilar-carsisina-yogun-78939",
  "mangalin-yeni-gozdesi-istiridye-mantari": "https://gazetemerhaba.com/gundem/mangalin-yeni-gozdesi-istiridye-mantari-76209",
  "balikesir-de-genclik-asisi-estetik-dunyasini-buyuluyor": "https://gazetemerhaba.com/gundem/balikesirde-genclik-asisi-estetik-dunyasi-75730",
  "kiralik-evlerde-yeni-donem-basliyor": "https://gazetemerhaba.com/gundem/kiralik-evlerde-yeni-donem-basliyor-74509",
  "balikesir-in-gelin-ayakkabilari-ve-kina-terlikleri-modasi": "https://gazetemerhaba.com/gundem/gelin-ayakkabilari-ve-kina-terlikleri-modasi-74507",
  "uzmanlardan-kilo-alma-ve-verme-stratejileri": "https://gazetemerhaba.com/gundem/uzmanlardan-kilo-alma-ve-verme-stratejileri-71736",
  "beydonoglu-yaprak-satarken-festival-yonetiyor": "https://gazetemerhaba.com/gundem/beydonoglu-yaprak-satarken-festival-yonetiyor-70253"
};
for(const [slug,url] of Object.entries(expectedSources)) assert.equal(news.find(x=>x.slug===slug)?.source_url,url,slug+" source link mismatch");
assert.equal(news.find(x=>x.slug==="balikesir-de-kira-fiyatlarinda-30-artis-bekleniyor").source_url,"https://gazetemerhaba.com/etiket/kiralik-konutlar");
assert.equal(news.find(x=>x.slug==="karesi-kocaavsar-orman-yangini-kontrol-altina-alindi").source_url,"https://www.aa.com.tr/tr/gundem/balikesirde-orman-yanginina-mudahale-ediliyor/4063262");
const officialCoverUrls={
 "balikesir-itfaiyesine-8-yeni-arac-katildi":"https://balikesir.bel.tr/Dosyalar/Haberler/AF_btr_Haberler_image_Fotograf_a783cb05-c295-48f7-889a-5d314602499c/Foto4.jpg?v=1",
 "edremit-altinkum-kanalizasyon-altyapi-yatirimi":"https://balikesir.bel.tr/Dosyalar/Haberler/AF_btr_Haberler_image_Fotograf_98332480-89dc-479d-a7ae-42ffbeedf89b/Foto1.jpg?v=1",
 "balikesir-tarim-ve-hayvancilik-fuari-kapilarini-acti":"https://balikesir.bel.tr/Dosyalar/Haberler/AF_btr_Haberler_image_Fotograf_14e18f5e-9958-4776-a134-5e6108f126cb/Foto8.jpg?v=1"
};
for(const [slug,url] of Object.entries(officialCoverUrls)){
 assert.equal(news.find(x=>x.slug===slug)?.cover_url,url,slug+" must use the matching official source photo");
}
console.log("STATIC_NEWS_ARCHIVE_INTEGRITY_TESTS_OK",news.length);
