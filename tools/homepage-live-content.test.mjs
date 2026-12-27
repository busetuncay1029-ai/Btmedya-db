import assert from "node:assert/strict";
import { renderHomepageNewsCard, renderHomepageStoryCards, renderHomepageRadarCards, formatHomepageDate, buildHomepageContent } from "../src/homepage-live-content.js";

// Tarihler bugüne göre üretilir: sabit tarih 48 saatlik tazelik sınırını aşınca
// test kendiliğinden kırılıp bütün yayınları durduruyordu (23 Aralık).
const gunOnce=g=>new Date(Date.now()-g*86400000).toISOString();
const news={slug:"tcdd-77-isci-alimi",title:"TCDD 77 işçi alacak",category:"Ekonomi",excerpt:"Başvurular 25 Aralık'ta bitiyor.",cover_url:"/assets/haber-kapak/tcdd-77-isci-alimi-2026.svg",original_date:gunOnce(1),archive_note:"BTMEDYA özgün editoryal grafik; fotoğraf değildir."};
const card=renderHomepageNewsCard(news,0);
assert.match(card,/TCDD 77 işçi alacak/);
assert.match(card,/tcdd-77-isci-alimi/);
assert.match(card,/ÖZGÜN EDİTORYAL GRAFİK/,"without a verified square photo the homepage must render an editorial fallback");
assert.match(renderHomepageStoryCards([news]),/TCDD 77 işçi alacak/);
assert.match(renderHomepageRadarCards([{title:"Kepsut MYO buluşması",source_url:"https://balikesir.edu.tr/haberler/202612181757",source_name:"Balıkesir Üniversitesi",source_published_at:"2026-12-18T14:57:00.000Z"}]),/BALIKESİR ÜNİVERSİTESİ KAYNAĞI/);
assert.equal(formatHomepageDate("not-a-date"),"");

const staleStory={...news,slug:"stale-story",original_date:gunOnce(5)};
const unknownStory={...news,slug:"unknown-story",original_date:"",published_at:null};
const freshOnlyEnv={
  DB:{prepare(sql){const statement={bind(){return statement;},async all(){
    return sql.includes("news_intelligence")?{results:[]}: {results:[news,staleStory,unknownStory]};
  }};return statement;}}
};
const currentOnly=await buildHomepageContent(freshOnlyEnv);
assert.deepEqual(currentOnly.news.map(x=>x.slug),[news.slug],"homepage current-news rail must omit stale and undated articles");
assert.deepEqual(currentOnly.stories.map(x=>x.slug),[news.slug],"homepage story cards must not promote stale or undated articles");
const staleCache=new Map();
staleCache.set("homepage:live:v1:hot",JSON.stringify({news:[news,staleStory,unknownStory],stories:[news,staleStory],radar:[]}));
const filteredHot=await buildHomepageContent({KV:{async get(key,mode){const raw=staleCache.get(key);return raw?(mode==="json"?JSON.parse(raw):raw):null;}}});
assert.deepEqual(filteredHot.news.map(x=>x.slug),[news.slug],"old KV hot cache must be filtered too");

const duplicateCoverInventory=new Map();
duplicateCoverInventory.tekrarSlugs=new Set([news.slug]);
duplicateCoverInventory.assetExtensions=new Map();
const repeatedCoverCard=renderHomepageNewsCard(news,0,duplicateCoverInventory);
assert.match(repeatedCoverCard,/ÖZGÜN EDİTORYAL GRAFİK/,"repeated covers must fall back to a story-specific editorial graphic");
assert.match(repeatedCoverCard,/TCDD 77 işçi alacak/,"editorial fallback must identify the correct story");
assert.doesNotMatch(repeatedCoverCard,/KAPAK BEKLİYOR/,"public cards must not expose an unresolved cover placeholder");
const wrongCoverCard=renderHomepageNewsCard({...news,cover_url:"/assets/haber-kapak/another-story.webp"});
assert.match(wrongCoverCard,/ÖZGÜN EDİTORYAL GRAFİK/,"homepage must not show a cover whose filename belongs to another story");
const missingCoverCard=renderHomepageNewsCard({...news,cover_url:""});
assert.match(missingCoverCard,/ÖZGÜN EDİTORYAL GRAFİK/,"a story without an image must use its own editorial graphic fallback");
const missingStoryCards=renderHomepageStoryCards([{...news,cover_url:""}]);
assert.match(missingStoryCards,/ÖZGÜN EDİTORYAL GRAFİK/,"story cards without photos must render a branded per-story graphic");
assert.match(missingStoryCards,/TCDD 77 işçi alacak/,"story-card fallback must preserve the story headline");
assert.doesNotMatch(missingStoryCards,/GÖRSEL KAYDI BEKLENİYOR/,"story cards must not show an unresolved cover placeholder");
const cardVariantInventory=new Map([[news.slug,"grafik"]]);
cardVariantInventory.assetExtensions=new Map([[news.slug,"webp"]]);
cardVariantInventory.assetSlugs=new Set([news.slug]);
cardVariantInventory.cardSlugs=new Set([news.slug]);
const cardVariant=renderHomepageNewsCard(news,0,cardVariantInventory);
assert.match(cardVariant,/tcdd-77-isci-alimi-foto\.webp/,"homepage must use a square cover only when it exists in the media inventory");
const dateSuffixedCover=renderHomepageNewsCard(news,0);
assert.match(dateSuffixedCover,/ÖZGÜN EDİTORYAL GRAFİK/,"a composed headline cover is not used as a textless news-card photo when no square asset exists");
const verifiedDateCover=renderHomepageNewsCard({...news,cover_url:"/assets/haber-kapak/tcdd-77-isci-alimi-2026.svg"},0,cardVariantInventory);
assert.match(verifiedDateCover,/tcdd-77-isci-alimi-foto\.webp/,"date-suffixed main cover may use only its separately inventoried textless variant");

// KV hot cache avoids repeated D1 reads; last-good data survives temporary D1 quota failures.
const cache=new Map();
let homepageDbReads=0;
const cachedEnv={
  KV:{
    async get(key,mode){const value=cache.get(key);return value?(mode==="json"?JSON.parse(value):value):null;},
    async put(key,value,options){cache.set(key,value);if(key==="homepage:live:v1:hot") assert.equal(options?.expirationTtl,300,"homepage hot cache should limit D1 reads to one refresh per five minutes");}
  },
  DB:{prepare(sql){const statement={bind(){return statement;},async all(){
    homepageDbReads++;
    return sql.includes("news_intelligence")
      ? {results:[{title:"Resmî kaynak",source_url:"https://example.gov.tr/haber",source_published_at:"2026-12-22T10:00:00Z"}]}
      : {results:[news]};
  }};return statement;}}
};
const firstCached=await buildHomepageContent(cachedEnv);
const secondCached=await buildHomepageContent(cachedEnv);
assert.equal(homepageDbReads,2,"ikinci ana sayfa isteği D1'e yeniden gitmemeli");
assert.equal(secondCached.news[0].slug,firstCached.news[0].slug);
cache.delete("homepage:live:v1:hot");
const quotaEnv={...cachedEnv,DB:{prepare(){const statement={bind(){return statement;},async all(){throw new Error("D1 daily row limit");}};return statement;}}};
const staleCached=await buildHomepageContent(quotaEnv);
assert.equal(staleCached.news[0].slug,news.slug,"D1 kotası dolunca son doğrulanmış ana sayfa verisi korunmalı");
console.log("HOMEPAGE_KV_CACHE_AND_STALE_FALLBACK_TESTS_OK");
console.log("HOMEPAGE_LIVE_CONTENT_TESTS_OK");
import { renderHomepageUnavailableContent } from "../src/homepage-live-content.js";
const unavailable=renderHomepageUnavailableContent();
assert.match(unavailable.news,/Canlı haber akışı geçici olarak alınamıyor/);
assert.match(unavailable.news,/eski haberler bu alanda gösterilmiyor/);
assert.match(unavailable.stories,/Güncel haber verisi bekleniyor/);
assert.match(unavailable.radar,/Eski kurum kayıtları güncelmiş gibi gösterilmiyor/);
console.log("HOMEPAGE_STALE_CONTENT_GUARD_TESTS_OK");
