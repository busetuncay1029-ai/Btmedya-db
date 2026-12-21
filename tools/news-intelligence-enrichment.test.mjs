import assert from "node:assert/strict";
import { extractPublisherArticle, allowedResearchUrl } from "../src/news-intelligence.js";

const body=Array.from({length:8},(_,i)=>"<p>Balıkesir için doğrulanabilir kurumsal açıklama "+(i+1)+". Bu paragraf kaynak sayfasında yer alan tarih, kurum ve hizmet kapsamı gibi somut bilgileri açıkça içerir.</p>").join("");
const articleBody="Kaynakta yer alan doğrulanabilir açıklama. ".repeat(30);
const html='<!doctype html><html><head>'+
'<meta property="article:published_time" content="2026-12-21T08:30:00+03:00">'+
'<link rel="canonical" href="https://www.trthaber.com/haber/yerel/ornek-haber.html">'+
'<script type="application/ld+json">{"@type":"NewsArticle","datePublished":"2026-12-21T08:30:00+03:00","articleBody":"'+articleBody+'"}</script>'+
'</head><body><article>'+body+'</article></body></html>';
const parsed=extractPublisherArticle(html,"https://www.trthaber.com/haber/yerel/ornek-haber.html");
assert.ok(parsed.articleText.length>=600,"publisher article body should be extracted");
assert.equal(parsed.publishedAt,"2026-12-21T05:30:00.000Z");
assert.equal(parsed.canonicalUrl,"https://www.trthaber.com/haber/yerel/ornek-haber.html");
assert.ok(allowedResearchUrl("https://www.trthaber.com/haber/yerel/ornek.html","publisher"));
assert.ok(allowedResearchUrl("https://www.bandirma.edu.tr/haber/ornek","official"));
assert.equal(allowedResearchUrl("https://news.google.com/rss/articles/abc","discovery"),null);
assert.equal(allowedResearchUrl("http://127.0.0.1/admin","official"),null);
assert.equal(allowedResearchUrl("https://trthaber.com.evil.example/article","publisher"),null);
console.log("NEWS_INTELLIGENCE_ENRICHMENT_TESTS_OK");