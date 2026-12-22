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
assert.notEqual(news.find(x=>x.slug==="balikesir-de-kira-fiyatlarinda-30-artis-bekleniyor").source_url,"https://gazetemerhaba.com/etiket/buse-tuncay");
assert.match(news.find(x=>x.slug==="karesi-kocaavsar-orman-yangini-kontrol-altina-alindi").source_url,/yanginina-mudahale-ediliyor\/4063262$/);
console.log("STATIC_NEWS_ARCHIVE_INTEGRITY_TESTS_OK",news.length);
