import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isRecentSourceItem, NEWS_INTEL_FEEDS, rssItems, sitemapItems, htmlFeedItems } from "../src/news-intelligence.js";

const now=Date.parse("2026-12-23T00:00:00.000Z");
assert.equal(isRecentSourceItem({publishedDate:"2026-12-22T23:00:00.000Z"},now),true,"one-hour-old source should pass");
assert.equal(isRecentSourceItem({date:"2026-12-20T00:00:00.000Z"},now),true,"source inside 72-hour window should pass");
assert.equal(isRecentSourceItem({publishedDate:"2026-12-19T23:59:59.000Z"},now),false,"source older than 72 hours should fail");
assert.equal(isRecentSourceItem({title:"No date"},now),false,"undated source must not become a fresh lead");
assert.equal(isRecentSourceItem({publishedDate:"2026-12-23T00:10:00.000Z"},now),false,"future-dated source beyond clock tolerance must fail");
assert.equal(isRecentSourceItem({updatedDate:"2026-12-22T23:00:00.000Z"},now),false,"updated-only items must never be treated as freshly published");
assert.equal(isRecentSourceItem({publishedDate:"2026-12-19T00:00:00.000Z",updatedDate:"2026-12-22T23:59:00.000Z"},now),false,"a recent edit must not revive an old publication");
const rssUpdatedOnly=rssItems(`<rss><channel><item><title>Güncellenen eski haber</title><link>https://example.com/eski</link><updated>Tue, 22 Dec 2026 23:00:00 GMT</updated></item></channel></rss>`)[0];
assert.equal(rssUpdatedOnly.date,"","RSS updated timestamp must not be copied into the publication date");
assert.equal(isRecentSourceItem(rssUpdatedOnly,now),false,"RSS updated-only item must be rejected");
const rssDcDateOnly=rssItems(`<rss><channel><item><title>Belirsiz dc tarihli kayıt</title><link>https://example.com/dc-date</link><dc:date>Tue, 22 Dec 2026 23:00:00 GMT</dc:date></item></channel></rss>`)[0];
assert.equal(isRecentSourceItem(rssDcDateOnly,now),false,"generic dc:date must not be assumed to mean original publication time");
const rssOldPublished=rssItems(`<rss><channel><item><title>Eski yayın</title><link>https://example.com/eski-yayin</link><pubDate>Sat, 19 Dec 2026 00:00:00 GMT</pubDate><updated>Tue, 22 Dec 2026 23:00:00 GMT</updated></item></channel></rss>`)[0];
assert.equal(isRecentSourceItem(rssOldPublished,now),false,"RSS edit date must not override an old pubDate");
const sitemapUpdatedOnly=sitemapItems(`<urlset><url><loc>https://balikesirtv.com/eski</loc><news:news><news:title>Eski sitemap haberi</news:title></news:news><lastmod>2026-12-22T23:00:00.000Z</lastmod></url></urlset>`)[0];
assert.equal(sitemapUpdatedOnly.date,"","sitemap lastmod must not be copied into publication date");
assert.equal(isRecentSourceItem(sitemapUpdatedOnly,now),false,"sitemap lastmod-only items must be rejected");

assert.equal(NEWS_INTEL_FEEDS.some(x=>x.id==="balikesir-haber-tv"&&x.category==="Yerel"&&x.tier==="competitor"),true,"Balıkesir Haber TV RSS should be in the local discovery lane");
const source=readFileSync(new URL("../src/news-intelligence.js",import.meta.url),"utf8");
assert.match(source,/Math\.floor\(Date\.now\(\)\/1800000\)%feedBatchCount/,"source rotation must advance one batch per half hour");
assert.equal(NEWS_INTEL_FEEDS.some(x=>x.id==="balikesir-belediye"&&x.tier==="official"&&x.category==="Yerel"),true,"official Balıkesir municipality page must feed the official auto-publish lane");
assert.match(source,/id:'balikesir-belediye'[^\n]*type:'html'/,"municipality page must be parsed as an HTML list feed");
assert.equal(NEWS_INTEL_FEEDS.some(x=>x.id==="balikesir-universite"&&x.tier==="official"),true,"official university page must feed the official auto-publish lane");
{ const items=htmlFeedItems('<a href="/haberler/buyuksehirin-ornek-projesi-yeni-acilis">Büyükşehir’in örnek projesi yeni açılışla hizmete girdi</a><small>24.12.2026</small><a href="/iletisim">İletişim sayfasına gitmek için tıklayın</a>', {url:"https://balikesir.bel.tr/haberler",pathPrefix:"/haberler/"}); assert.equal(items.length,1,"only same-section official news links should be extracted"); assert.equal(items[0].undated,false); assert.equal(items[0].publishedDate,"2026-12-24T12:00:00.000Z"); assert.equal(items[0].link,"https://balikesir.bel.tr/haberler/buyuksehirin-ornek-projesi-yeni-acilis"); }
assert.match(source,/source_date_kind TEXT NOT NULL DEFAULT 'unknown'/,"legacy intelligence rows must default to an untrusted publication-date state");
assert.match(source,/sourceDateKind=sourcePublishedAt\?'published':'unknown'/,"only explicit source publication dates may unlock the freshness candidate lane");
console.log("NEWS_INTELLIGENCE_FRESHNESS_TESTS_OK");
