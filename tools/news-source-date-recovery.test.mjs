import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  verifyNewsSourceDates,
  inferTrustedSourceTier,
  allowedResearchUrl,
  extractPublisherArticle
} from "../src/news-intelligence.js";

assert.equal(inferTrustedSourceTier("https://www.trthaber.com/haber/ornek.html"),"publisher");
assert.equal(inferTrustedSourceTier("https://www.hurriyet.com.tr/egitim/ornek.html"),"publisher");
assert.equal(inferTrustedSourceTier("https://balikesir.bel.tr/haber/ornek"),"official");
assert.equal(inferTrustedSourceTier("https://www.gazetemerhaba.com/haber/ornek"),"");
assert.equal(inferTrustedSourceTier("https://news.google.com/rss/articles/example"),"");
assert.equal(allowedResearchUrl("https://www.hurriyet.com.tr/egitim/ornek","publisher") instanceof URL,true);
assert.equal(allowedResearchUrl("https://www.gazetemerhaba.com/haber/ornek","competitor"),null);

const genericDate=extractPublisherArticle(
  '<html><head><meta name="date" content="2026-12-22T09:00:00Z"></head><body><main><p>Kaynak metin.</p></main></body></html>',
  "https://www.trthaber.com/haber/ornek.html"
);
assert.equal(genericDate.publishedAt,null,"generic meta date may be last-modified and is not proof of first publication");

function makeDb(row,{intelligenceRows=[],failNewsUpdateError=null}={}){
  const statements=[];
  const db={
    statements,
    prepare(sql){
      const statement={
        sql,
        params:[],
        bind(...params){this.params=params;return this;},
        async all(){
          statements.push({sql,params:this.params});
          if(sql.includes("PRAGMA table_info(news)")||sql.includes("PRAGMA table_info(news_intelligence)"))
            return {results:[{name:"id"},{name:"source_date_kind"}]};
          if(sql.includes("FROM news_intelligence ni"))
            return {results:intelligenceRows.slice(0,Number(this.params[this.params.length-1]||0))};
          if(sql.includes("FROM news n LEFT JOIN news_intelligence")){
            if(!sql.includes("news_cover_credits") || !sql.includes("c.license_url") || !sql.includes("c.license") || !sql.includes("c.creator"))
              throw new Error("CMS recovery query omitted publication cover-credit guard");
            return {results:row?[row].slice(0,Number(this.params[this.params.length-1]||0)):[]};
          }
          return {results:[]};
        },
        async run(){
          statements.push({sql,params:this.params});
          if(failNewsUpdateError && sql.startsWith("UPDATE news SET original_date=?")) throw new Error(failNewsUpdateError);
          const changes=sql.startsWith("UPDATE news SET")?1:sql.startsWith("UPDATE news_intelligence SET")?1:0;
          return {success:true,meta:{changes}};
        }
      };
      return statement;
    }
  };
  return db;
}

const verifiedRow={
  source_url:"https://www.trthaber.com/haber/turkiye/ornek-123.html",
  source_host:"trthaber.com",
  source_tier:"publisher",
  title:"Kaynak tarihi doğrulanacak örnek haber",
  record_id:100,
  attempts:0
};
const html='<!doctype html><html><head><meta property="article:published_time" content="2026-12-25T08:00:00+03:00"></head><body><main><p>Kaynağın ilk yayın tarihi resmi HTML metadata alanında açıkça belirtilmiştir. Bu içerik doğrulama testi için yeterli uzunluktadır.</p></main></body></html>';
const originalFetch=globalThis.fetch;
try{
  globalThis.fetch=async()=>new Response(html,{status:200,headers:{"content-type":"text/html; charset=utf-8"}});
  const db=makeDb(verifiedRow);
  const result=await verifyNewsSourceDates({DB:db},{limit:3});
  assert.equal(result.attempted,1);
  assert.equal(result.verified,1);
  assert.equal(result.verifiedNews,1);
  assert.equal(result.verifiedIntelligence,1);
  assert.ok(db.statements.some(x=>x.sql.startsWith("UPDATE news SET original_date=?")&&x.params[0]==="2026-12-25T05:00:00.000Z"));
  assert.ok(db.statements.some(x=>x.sql.startsWith("UPDATE news_intelligence SET source_published_at=?")&&x.params[0]==="2026-12-25T05:00:00.000Z"));
  assert.ok(db.statements.some(x=>x.sql.includes("status='verified'")));

  // A full batch must not let active intelligence candidates starve published CMS news.
  const fairShareIntelligence=[1,2,3].map(n=>({
    ...verifiedRow,
    source_url:`https://www.aa.com.tr/haber/fair-share-intel-${n}`,
    source_host:"aa.com.tr",
    source_tier:"publisher",
    record_id:200+n
  }));
  const fairShareCms={
    ...verifiedRow,
    source_url:"https://www.trthaber.com/haber/turkiye/fair-share-cms.html",
    record_id:300
  };
  const fairShareDb=makeDb(fairShareCms,{intelligenceRows:fairShareIntelligence});
  const fairShare=await verifyNewsSourceDates({DB:fairShareDb},{limit:3});
  assert.equal(fairShare.attempted,3);
  assert.ok(fairShareDb.statements.some(x=>
    x.sql.startsWith("UPDATE news SET original_date=?") &&
    x.params[1]===fairShareCms.source_url
  ),"a full three-item batch must reserve one slot for a published CMS article");

  // The live D1 publication guard rejects date correction if existing credits are incomplete.
  // Record this deterministic policy rejection for editorial review instead of retrying it.
  globalThis.fetch=async()=>new Response(html,{status:200,headers:{"content-type":"text/html; charset=utf-8"}});
  const guardDb=makeDb(verifiedRow,{failNewsUpdateError:"D1_ERROR: Haber yayımlanamaz: doğrulanmış kaynak tarihi, lisanslı gerçek fotoğraf ve eksiksiz atıf gerekli."});
  const guarded=await verifyNewsSourceDates({DB:guardDb},{limit:1});
  assert.equal(guarded.failed,1);
  assert.ok(guardDb.statements.some(x=>x.params?.includes("manual_review")),"a permanent editorial guard failure must be marked manual_review");

  globalThis.fetch=async()=>new Response('<html><head><meta name="date" content="2026-12-25T08:00:00Z"></head><body><main><p>Yalnızca genel tarih metadata alanı vardır; ilk yayın tarihi doğrulanamaz.</p></main></body></html>',{status:200,headers:{"content-type":"text/html"}});
  const noDateDb=makeDb({...verifiedRow,source_url:"https://www.trthaber.com/haber/turkiye/tarihsiz-456.html"});
  const noDate=await verifyNewsSourceDates({DB:noDateDb},{limit:1});
  assert.equal(noDate.attempted,1);
  assert.equal(noDate.noDate,1);
  assert.ok(noDateDb.statements.some(x=>x.sql.includes("status='no_publication_date'")));
  assert.ok(!noDateDb.statements.some(x=>x.sql.startsWith("UPDATE news SET original_date=?")),
    "an ambiguous source date must never update the CMS date");
}finally{
  globalThis.fetch=originalFetch;
}

const worker=readFileSync(new URL("../src/worker.js",import.meta.url),"utf8");
assert.match(worker,/verifyNewsSourceDates\(env,\{limit:3\}\)/,"the 5-minute maintenance lane must run bounded source-date recovery");
const intelligence=readFileSync(new URL("../src/news-intelligence.js",import.meta.url),"utf8");
assert.match(intelligence,/ni\.first_seen_at>=\?/,"only currently eligible 48-hour intelligence candidates may be date-backfilled into automation");
assert.match(intelligence,/news_source_date_recovery/,"recovery attempts must be recorded to prevent repeated scraping");
assert.match(intelligence,/NEWS_CMS_CREDIT_GUARD_SQL/,"CMS date corrections must preserve the live publication photo-credit guard");
assert.match(intelligence,/editorialGuard\|\|attempts>=3\?'manual_review':'failed'/,"deterministic editorial-guard failures must go to manual review without repeated retries");
console.log("NEWS_SOURCE_DATE_RECOVERY_TESTS_OK");
