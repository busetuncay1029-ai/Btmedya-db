import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { extractPublisherArticle, allowedResearchUrl, sourceImageEvidenceKey } from "../src/news-intelligence.js";
import { renderNewsPage } from "../src/news-page.js";

const body=Array.from({length:8},(_,i)=>"<p>Balıkesir için doğrulanabilir kurumsal açıklama "+(i+1)+". Bu paragraf kaynak sayfasında yer alan tarih, kurum ve hizmet kapsamı gibi somut bilgileri açıkça içerir.</p>").join("");
const articleBody="Kaynakta yer alan doğrulanabilir açıklama. ".repeat(30);
const html='<!doctype html><html><head>'+
'<meta property="article:published_time" content="2026-12-21T08:30:00+03:00">'+
'<link rel="canonical" href="https://www.trthaber.com/haber/yerel/ornek-haber.html">'+
'<script type="application/ld+json">{"@type":"NewsArticle","datePublished":"2026-12-21T08:30:00+03:00","articleBody":"'+articleBody+'"}</script>'+
'</head><body><article>'+body+'</article></body></html>';
const evidenceKey=await sourceImageEvidenceKey("https://www.trthaber.com/haber/yerel/ornek-haber.html");
assert.match(evidenceKey,/^news-intelligence:image:[a-f0-9]{64}$/);
assert.equal(evidenceKey,await sourceImageEvidenceKey("https://www.trthaber.com/haber/yerel/ornek-haber.html"),
  "source image evidence keys must be deterministic");
const parsed=extractPublisherArticle(html,"https://www.trthaber.com/haber/yerel/ornek-haber.html");
assert.ok(parsed.articleText.length>=600,"publisher article body should be extracted");
assert.equal(parsed.publishedAt,"2026-12-21T05:30:00.000Z");
assert.equal(parsed.canonicalUrl,"https://www.trthaber.com/haber/yerel/ornek-haber.html");
const licensedImage=extractPublisherArticle('<html><head><script type="application/ld+json">{"@type":"NewsArticle","image":{"@type":"ImageObject","url":"https://www.trthaber.com/images/ornek.jpg","caption":"Kaynak fotoğrafı","license":"https://creativecommons.org/licenses/by/4.0/"}}</script></head><body><main><p>Kaynak metin.</p></main></body></html>',"https://www.trthaber.com/haber/yerel/ornek-haber.html");
assert.equal(licensedImage.sourceImageUrl,"https://www.trthaber.com/images/ornek.jpg");
assert.equal(licensedImage.sourceImageAlt,"Kaynak fotoğrafı");
assert.equal(licensedImage.sourceImageRights,"open","explicit image-level CC BY license may be reused with attribution");
const unlicensedImage=extractPublisherArticle('<html><head><meta property="og:image" content="/images/kapak.jpg"></head><body><main><p>Kaynak metin.</p></main></body></html>',"https://www.trthaber.com/haber/yerel/ornek-haber.html");
assert.equal(unlicensedImage.sourceImageUrl,"https://www.trthaber.com/images/kapak.jpg");
assert.equal(unlicensedImage.sourceImageRights,"unknown","og:image alone is not a reuse license");
const multipleImages=extractPublisherArticle('<html><head><script type="application/ld+json">{"@type":"NewsArticle","image":["https://www.trthaber.com/images/thumb.jpg",{"@type":"ImageObject","url":"https://www.trthaber.com/images/licensed.jpg","license":"https://creativecommons.org/licenses/by-sa/4.0/"}]}</script><meta property="og:image" content="/images/og.jpg"></head><body><main><p>Kaynak metin.</p></main></body></html>',"https://www.trthaber.com/haber/yerel/ornek-haber.html");
assert.equal(multipleImages.sourceImageUrl,"https://www.trthaber.com/images/licensed.jpg","licensed image must win over earlier unlicensed thumbnail");
assert.equal(multipleImages.sourceImageRights,"open");

assert.ok(allowedResearchUrl("https://www.trthaber.com/haber/yerel/ornek.html","publisher"));
assert.ok(allowedResearchUrl("https://www.bandirma.edu.tr/haber/ornek","official"));
assert.equal(allowedResearchUrl("https://news.google.com/rss/articles/abc","discovery"),null);
assert.equal(allowedResearchUrl("http://127.0.0.1/admin","official"),null);
assert.equal(allowedResearchUrl("https://trthaber.com.evil.example/article","publisher"),null);

const sourceCoverPage=renderNewsPage({
  slug:"kaynak-fotografli-haber",title:"Kaynak fotoğraflı haber",excerpt:"Kaynak görsel kullanımı.",
  body:"Kaynak metni.",cover_url:"/pub/source-covers%2Flicensed.jpg",kapak_turu:"gercek",
  cover_credit:"Kaynak: TRT Haber · Lisans: https://creativecommons.org/licenses/by/4.0/"
},"https://btmedya.com.tr");
assert.ok(sourceCoverPage.includes("<figcaption>Kaynak: TRT Haber · Lisans: https://creativecommons.org/licenses/by/4.0/</figcaption>"),
  "source publisher and license credit should be visible below the source photo");
const aiCoverPage=renderNewsPage({
  slug:"temsili-kapakli-haber",title:"Temsili kapaklı haber",excerpt:"Özgün görsel.",
  body:"Kaynak metni.",cover_url:"/pub/ai-lab%2Fgenerated.jpg",kapak_turu:"ai"
},"https://btmedya.com.tr");
assert.ok(aiCoverPage.includes("Temsili editoryal görsel · BTMEDYA AI tarafından üretildi"),
  "AI cover must be visibly labelled as illustrative");


// News pages may contain a short recommended-story <article> before the real <main>.
const teaser='<article class="recommended"><p>Bu kısa öneri kartı haber metni değildir ve tek başına araştırma eşiğini karşılamaz.</p></article>';
const mainArticle=Array.from({length:9},(_,i)=>'<p>Asıl haber metninde doğrulanabilir bilgi, tarih, kurum, açıklama ve gelişmenin kapsamı ayrıntılı biçimde aktarılmaktadır. Paragraf '+(i+1)+' içerik araştırma eşiği için yeterli uzunluktadır.</p>').join('');
const mixed=extractPublisherArticle('<html><body>'+teaser+'<main><article class="story">'+mainArticle+'</article></main></body></html>');
assert.ok(mixed.articleText.length>=600,'extractor should prefer the full main article over a short leading teaser card');

const workerSource=readFileSync(new URL("../src/worker.js",import.meta.url),"utf8");
assert.match(workerSource,/enrichNewsIntelligenceSources\(env,\{limit:3\}\)/,"scheduled maintenance lane should drain three trusted research records per run");
const intelligenceSource=readFileSync(new URL("../src/news-intelligence.js",import.meta.url),"utf8");
assert.match(intelligenceSource,/ORDER BY CASE WHEN ni\.category=.Yerel./,"trusted Balıkesir/local publisher and official records must be researched before national backlog");
console.log("NEWS_INTELLIGENCE_ENRICHMENT_TESTS_OK");