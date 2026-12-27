// Haber portalı (/haberler/) V14 testi. Ağ ve Cloudflare gerektirmez.
// Çalıştır: node tools/haber-portali-testi.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { register } from 'node:module';

// Worker 'cloudflare:workers' içe aktarır; Node bu şemayı yükleyemez. Test
// yalnız fetch yolunu çağırdığı için sınıflar boş kabuk olarak verilir.
register('data:text/javascript,' + encodeURIComponent(`
export async function resolve(s, c, n) { return s.startsWith('cloudflare:') ? { url: 'data:text/javascript,' + encodeURIComponent('export class WorkerEntrypoint{} export class WorkflowEntrypoint{} export class DurableObject{}'), shortCircuit: true } : n(s, c); }
`));
const { default: worker } = await import('../src/worker.js');

// 1) /api/news?ozet=1 haber gövdesini düşürür; parametresiz çağrı aynı kalır.
const satirlar = [
  { id: 1, slug: 'yeni-haber', title: 'Yeni', excerpt: 'Ö', body: 'uzun gövde '.repeat(200), category: 'Spor', status: 'published', published_at: '2026-10-04T05:00:00Z', cover_url: '/assets/haber-kapak/yeni-haber.webp' },
  // Sabah Masası plakası + üretilmiş kapak var: kapak gösterilmeli.
  { id: 2, slug: 'plakali', title: 'Plakalı', excerpt: '', body: 'x', category: 'Spor', status: 'published', published_at: '2026-10-04T04:00:00Z', cover_url: '/assets/kategori-kapak/spor.webp' },
  // Panelden seçilmiş otomasyon karesi: kapak olsa bile dokunulmaz.
  { id: 3, slug: 'panel-secimi', title: 'Panel', excerpt: '', body: 'x', category: 'Spor', status: 'published', published_at: '2026-10-04T03:00:00Z', cover_url: '/gorsel/otomasyon/kare.webp' },
  // Genel paylaşım plakası: haber fotoğrafı gibi kullanılmaz, boş bırakılır.
  { id: 4, slug: 'kapaksiz', title: 'Kapaksız', excerpt: '', body: 'x', category: 'Spor', status: 'published', published_at: '2026-10-04T02:00:00Z', cover_url: '/assets/paylasim/haberler.webp' },
  // Başka haberin statik kapak dosyası bu habere bağlanmış: kendi kapağı varsa değiştirilir.
  { id: 5, slug: 'yanlis-kapakli', title: 'Yanlış kapaklı', excerpt: '', body: 'x', category: 'Spor', status: 'published', published_at: '2026-10-04T01:00:00Z', cover_url: '/assets/haber-kapak/baska-haber.webp' },
  { id: 6, slug: 'yanlis-kapak-yok', title: 'Doğru kapak bulunamadı', excerpt: '', body: 'x', category: 'Spor', status: 'published', published_at: '2026-10-04T00:00:00Z', cover_url: '/assets/haber-kapak/baska-bir-haber.webp' }
];
const env = {
  DB: { prepare: sql => ({ all: async () => ({ results: sql.includes('WITH real_covers AS') ? [] : satirlar }), bind() { return this; } }) },
  ASSETS: { fetch: async (r) => {
    const path = new URL(r.url).pathname;
    const data = path === '/data/haber-kapak-kaynagi.json'
      ? { plakali: 'temsili', 'panel-secimi': 'temsili', 'yanlis-kapakli': 'temsili' }
      : path === '/data/medya-listesi.json'
        ? [{ path: 'haber-kapak/plakali.webp', id: 'static-plakali' }, { path: 'haber-kapak/yanlis-kapakli.webp', id: 'static-correct-cover' }]
        : [{ slug: 'arsiv-haber', title: 'Arşiv', body: ['eski gövde'], published_at: '2024-05-02T10:00:00Z' }];
    return new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json' } });
  } }
};
const al = async q => (await (await worker.fetch(new Request('https://btmedya.com.tr/api/news' + q), env, { waitUntil() {} })).json());
const tam = await al('?limit=10');
assert.equal(tam.items.length, 7);
assert.ok(tam.items.every(n => 'body' in n), 'parametresiz yanıt gövdeyi taşımalı');
const ozet = await al('?limit=10&ozet=1');
assert.equal(ozet.items.length, 7);
const live = await al('?limit=10&live=1');
assert.equal(live.source, 'd1');
assert.equal(live.items.length, 6, 'live-only feed must return published D1 records without static archive merge');
assert.ok(live.items.every(n => !('body' in n)), 'live-only homepage feed must omit article bodies');
// Public archive feed is cached in KV so repeat portal visits do not reread 500 D1 rows.
const archiveCache=new Map();
let archiveDbReads=0;
const archiveEnv={
  ...env,
  KV:{
    async get(key,mode){const value=archiveCache.get(key);return value?(mode==='json'?JSON.parse(value):value):null;},
    async put(key,value){archiveCache.set(key,value);}
  },
  DB:{prepare(sql){return {bind(){return this;},async all(){
    archiveDbReads++;
    return {results:sql.includes('WITH real_covers AS')?[]:satirlar};
  }};}}
};
const archiveRequest=()=>worker.fetch(new Request('https://btmedya.com.tr/api/news?limit=10&ozet=1'),archiveEnv,{waitUntil(){}});
const firstArchive=await (await archiveRequest()).json();
const readsAfterFirst=archiveDbReads;
const secondArchive=await (await archiveRequest()).json();
assert.equal(secondArchive.source,firstArchive.source,'cache must preserve the original D1/static source classification');
assert.equal(secondArchive.cache,'kv','repeat portal feed should report KV cache use');
assert.equal(archiveDbReads,readsAfterFirst,'repeat portal visit must not reread D1');
assert.equal(secondArchive.items.length,firstArchive.items.length);
const kapak = slug => ozet.items.find(n => n.slug === slug).cover_url;
assert.equal(kapak('plakali'), '/assets/haber-kapak/plakali.webp', 'üretilmiş kapak plakanın önüne geçmeli');
assert.equal(kapak('panel-secimi'), '/gorsel/otomasyon/kare.webp', 'panel seçimi değişmemeli');
assert.equal(kapak('kapaksiz'), '', 'genel paylaşım plakası gerçek haber fotoğrafı gibi gösterilmemeli');
assert.equal(kapak('yanlis-kapakli'), '/assets/haber-kapak/yanlis-kapakli.webp', 'başka haberin kapağı yerine haberin kendi kapağı seçilmeli');
assert.equal(kapak('yanlis-kapak-yok'), '', 'doğru kapak bulunamazsa başka haberin fotoğrafı boş bırakılmalı');
assert.ok(ozet.items.every(n => !('body' in n)), 'ozet=1 gövdeyi düşürmeli');
assert.equal(ozet.items[0].title, 'Yeni');

// 2) Sayfa: kendi stil ve betiğini yükler, satır içi çalışan betik yok, ölçüm var.
const sayfa = readFileSync('public/haberler/index.html', 'utf8');
assert.match(sayfa, /href="\/haberler\/portal\.css\?v=[^"]+"/);
assert.match(sayfa, /<script src="\/haberler-akisi\.js\?v=[^"]+" defer><\/script>/);
assert.match(sayfa, /<script src="\/olcum\.js\?v=[^"]+" defer><\/script>/);
assert.ok(!/<script(?![^>]*\bsrc=)(?![^>]*application\/ld\+json)[^>]*>/.test(sayfa), 'satır içi betik var');
// Sekiz kategori rayda, anasayfadaki anahtarlarla aynı. 4 Ekim'den beri
// kategoriler sunucuda işlenen temiz adreslerde (/haberler/spor/);
// ?kategori= biçimi 301 ile oraya yönlenir.
for (const k of ['balikesir', 'turkiye', 'dunya', 'gundem', 'ekonomi', 'kultur', 'yasam', 'egitim', 'saglik', 'spor', 'teknoloji'])
  assert.match(sayfa, new RegExp(`href="/haberler/${k}/" data-hm-kategori="${k}"`));

// 3) Akış kuralları (kaynak kodda): özet isteği, 3 saat kuralı, kapak üstüne başlık yok.
const betik = readFileSync('public/haberler-akisi.js', 'utf8');
// Gövdesiz (ozet=1) istek şart; limit tüm yayını kapsar ki çekmece sayaçları
// bölüm sayfasıyla aynı olsun (11 Ekim: 100 limitle "Tümü 100" yazıyordu).
assert.match(betik, /\/api\/news\?limit=500&ozet=1/);
assert.match(betik, /3 \* 3600 \* 1000[\s\S]{0,600}'SON DAKİKA' : 'SON HABERLER'/);
assert.ok(!/ARŞİVDEN BUGÜNE/.test(betik), 'güncel habere arşiv etiketi basılmamalı');
// Temiz kategori adresi istemcide de tanınmalı: 4 Ekim'de regex sonuna
// kaçışlı '\\$' yazılmış, '/haberler/spor/' hiç eşleşmiyordu.
const yolKalibi = betik.match(/location\.pathname\.match\((\/.*\/)\);/);
assert.ok(yolKalibi, 'kategori yol kalıbı bulunamadı');
assert.ok(eval(yolKalibi[1]).test('/haberler/spor/'), 'temiz kategori adresi eşleşmiyor');
assert.ok(!/href="\/haberler\/\?kategori=' \+/.test(betik), 'blok bağlantısı eski ?kategori= biçiminde');
assert.match(betik, /function kapak\(n\) \{ return kapakYoluDogrula\(n, n\.cover_url\); \}/, "ana kapak yalnız haberle eşleştiğinde kullanılmalı");
assert.match(betik, /function kare\(n\) \{ return kapakYoluDogrula\(n, n\.cover_card_url\); \}/, "kart fotoğrafı yalnız Worker tarafından envanterde doğrulanan kare URL'den gelmeli");
assert.doesNotMatch(betik, /haberler\.webp|GÖRSEL KAYDI YOK|Kapak bekliyor/, "haber akışı genel yer tutucu fotoğraf veya eski kapak uyarısı kullanmamalı");
assert.match(betik, /ÖZGÜN EDİTORYAL GRAFİK/, "kare kapak bulunamadığında haber-özel BTMEDYA editoryal grafiği gösterilmeli");

// 4) Kategori eşlemesi: betiğin kendi işleviyle, gerçek kategori yazımlarıyla.
const kum = { document: { querySelector: () => null }, matchMedia: () => ({ matches: false }) };
const kaynak = betik.replace("if (!kok) return;", "if (!kok) { globalThis.kategoriBul = kategori; return; }");
vm.runInNewContext(kaynak, Object.assign(kum, { globalThis: kum }));
const k = (category, title = '') => kum.kategoriBul({ category, title });
assert.equal(k('Yerel · Pazar'), 'balikesir');
assert.equal(k('Ekonomi', 'Balıkesir’de yeni pazar düzenlemesi'), 'balikesir');
assert.equal(k('Teknoloji', 'Balıkesir’de yeni dijital portal hizmete girdi'), 'balikesir');
assert.equal(k('Yapay Zekâ'), 'teknoloji');
assert.equal(k('Kültür · Zanaat'), 'kultur');
assert.equal(k('Ekonomi · Emlak'), 'ekonomi');
assert.equal(k('Gündem · Asayiş'), 'gundem');
assert.equal(k('Sağlık · Beslenme'), 'saglik');
assert.equal(k('Spor'), 'spor');
assert.equal(k('Eğitim'), 'egitim');
// 6 Ekim: açık kategori alanı esastır; metindeki "dünya" spor haberini taşımaz.
assert.equal(k('Dünya'), 'dunya');
assert.equal(k('Yaşam'), 'yasam');
assert.equal(k('Türkiye'), 'turkiye');
assert.equal(k('Spor', 'Milli güreşçi dünya şampiyonu oldu'), 'spor');
assert.equal(k('', 'Balıkesir Büyükşehir yeni hat açtı'), 'balikesir');
// Genel kelime yer adı değildir: başka şehrin belediyesi, "pazar" (piyasa ya
// da gün) ve "ulaşım" geçen ulusal haber Balıkesir etiketi almaz.
assert.equal(k('Eğitim', 'Büyükçekmece Belediyesi bilim şenliği düzenledi'), 'egitim');
assert.equal(k('Ekonomi', 'Küresel pazar rafineri kapasitesini tartışıyor'), 'ekonomi');
assert.equal(k('Dünya', 'Zirve pazar günü toplanacak'), 'dunya');
assert.equal(k('Türkiye', 'Bakanlık şehirler arası ulaşım planını açıkladı'), 'turkiye');
assert.equal(k('Yerel · Pazar'), 'balikesir');
// İlgili haberler kartı görselli: kapak varsa metinsiz "-foto" kare ve kaynak
// etiketi basılır; kapaksız haber kırık <img> değil yazılı kart olur.
const { renderNewsPage } = await import('../src/news-page.js');
const ilgili = renderNewsPage({ slug: 'ana', title: 'Ana haber', body: 'g' }, 'https://btmedya.com.tr', null, [
  { slug: 'a', title: 'A', category: 'Spor', cover_url: '/assets/haber-kapak/a.webp', kapak_turu: 'arsiv' },
  { slug: 'b', title: 'B', category: 'Spor', cover_url: '/assets/kategori-kapak/spor.webp', kapak_turu: '' },
  { slug: 'c', title: 'C', category: 'Spor', cover_url: null },
]).match(/<section class="related-news"[\s\S]*?<\/section>/)[0];
assert.match(ilgili, /src="\/assets\/haber-kapak\/a-foto\.webp"[^>]*loading="lazy"/);
assert.match(ilgili, /Arşiv fotoğrafı/);
assert.match(ilgili, /src="\/assets\/kategori-kapak\/spor\.webp"[\s\S]*?BTMEDYA grafik/);
assert.equal((ilgili.match(/<img/g) || []).length, 2, 'kapaksız ilgili habere görsel basılmamalı');
 
// RICH_V1 body must render as safe HTML, not escaped markup.
const richPage=renderNewsPage({
  slug:'rich-govde',title:'Zengin gövde',
  body:'<!--BTMEDYA_RICH_V1--><p>İlk paragraf</p><figure><img src="https://btmedya.com.tr/assets/haber-kapak/ornek.webp" alt="Örnek" onerror="alert(1)"><figcaption>Fotoğraf künyesi</figcaption></figure><script>alert(1)</script><p>Son paragraf</p>'
},'https://btmedya.com.tr');
const richBody=richPage.slice(richPage.indexOf('<div class="article-body">'),richPage.indexOf('</div>',richPage.indexOf('<div class="article-body">')));
assert.ok(richBody.includes('<p>İlk paragraf</p>'),'rich paragraphs should render as HTML');
assert.ok(richBody.includes('<figure><img src="https://btmedya.com.tr/assets/haber-kapak/ornek.webp" alt="Örnek" loading="lazy" decoding="async"><figcaption>Fotoğraf künyesi</figcaption></figure>'),'allowed figure and image markup should survive');
assert.ok(richBody.includes('<p>Son paragraf</p>'),'content after removed scripts should survive');
assert.ok(!richBody.includes('&lt;p&gt;'),'rich body must not be escaped');
assert.ok(!richBody.includes('onerror')&&!richBody.includes('alert(1)'),'event handlers and script contents must be removed');
const plainPage=renderNewsPage({slug:'plain',title:'Düz metin',body:'Birinci paragraf\n\nİkinci paragraf'},'https://btmedya.com.tr');
assert.ok(plainPage.includes('<p>Birinci paragraf</p><p>İkinci paragraf</p>'),'plain text paragraph behavior should remain');
const graphicPublishedAt=new Date(Date.now()-60*60*1000).toISOString();
const graphicModifiedAt=new Date(Date.now()-50*60*1000).toISOString();
const graphicPage=renderNewsPage({slug:'graphic',title:'Grafik kapaklı haber',body:'Gövde',original_date:graphicPublishedAt,published_at:graphicPublishedAt,updated_at:graphicModifiedAt,cover_url:'/assets/haber-kapak/graphic.webp',cover_credit:'BTMEDYA özgün editoryal grafik · gerçek fotoğraf değildir',kapak_turu:'grafik',archive_note:'Kaynak haberden derlenmiştir. Kapak: ARŞİV FOTOĞRAFI · eski fotoğraf kredisi. SEO değerlendirmesi: 90/100. | Kapak fotoğrafı: Wikimedia Commons.'},'https://btmedya.com.tr');
assert.match(graphicPage,/BTMEDYA özgün editoryal grafik · gerçek fotoğraf değildir/,'original BTMEDYA graphics must show their correct credit');
assert.doesNotMatch(graphicPage,/<span class="archive-badge">ARŞİV/,'an archive-photo credit must not label a current article as an archive article');
const staleNewsPage=renderNewsPage({slug:'stale-article',title:'18 Aralık tarihli haber',body:'Gövde',original_date:'2026-12-18T09:00:00Z',published_at:'2026-12-18T09:00:00Z',updated_at:'2026-12-23T08:00:00Z'},'https://btmedya.com.tr');
assert.match(staleNewsPage,/<span class="archive-badge">ARŞİV · GEÇMİŞ İÇERİK<\/span>/,'updating an old story must not hide its archive state');
assert.match(staleNewsPage,/<meta property="article:published_time" content="2026-12-18T09:00:00.000Z"\/>/,'structured publication time must stay on source/original date');
assert.match(staleNewsPage,/<meta property="article:modified_time" content="2026-12-23T08:00:00Z"\/>/,'modification time may change independently');
const undatedNewsPage=renderNewsPage({slug:'undated',title:'Tarihi belirsiz haber',body:'Gövde'},'https://btmedya.com.tr');
assert.match(undatedNewsPage,/<span class="archive-badge">TARİHİ DOĞRULANAMADI<\/span>/,'undated news must not look current');
const noCoverPage=renderNewsPage({slug:'no-cover',title:'Kapak bekleyen haber',body:'Gövde'},'https://btmedya.com.tr');
assert.match(noCoverPage,/article-cover-missing/,'unverified covers should be replaced by an editorial placeholder');
assert.match(noCoverPage,/<meta property="og:image" content="https:\/\/btmedya\.com\.tr\/assets\/paylasim\/btmedya-og-v2\.jpg"\/>/,'kapaksız haberde paylaşım görseli jenerik görsele düşmeli');
assert.doesNotMatch(noCoverPage,/content=""\/>\s*<meta property="og:image:alt"/,'boş og:image etiketi kalmamalı');
assert.ok(!/<script(?![^>]*\bsrc=)(?![^>]*application\/ld\+json)[^>]*>/.test(noCoverPage),'dinamik haber sayfasında satır içi betik olmamalı (CSP)');
assert.match(noCoverPage,/<script src="\/haber-sayfasi\.js\?v=[^"]+"><\/script>/,'haber sayfası etkileşimleri dış betikten gelmeli');
assert.doesNotMatch(noCoverPage,/<img class="article-cover" src="https:\/\/btmedya\.com\.tr\/assets\/haber-kapak\/no-cover\.webp"/,'missing cover must not become a guessed URL');
assert.match(plainPage, /@media\(max-width:680px\)\{\.article-page\{padding:30px 15px 64px\}/, 'mobil haber sayfası başlık, gövde ve dokunma alanları için ayrı düzen taşımalı');
const workerSource=readFileSync('src/worker.js','utf8');
assert.match(workerSource, /baskaHabereAit/, 'başka haberin kapak dosyası eşleşme hatası algılanmalı');
assert.ok(workerSource.includes("instr(lower(cover_url),'/assets/haber-kapak/')>0"), 'yönetim paneli yanlış haber kapağını sorun filtresinde göstermeli');
const taxonomySource=readFileSync('src/kategori-sistemi.js','utf8');
assert.match(taxonomySource,/maxAgeMs = 14 \* 24 \* 60 \* 60 \* 1000/,'shared category classifier must preserve the 14-day current-news window');
assert.match(workerSource,/haberleriGuncellikteAyir/,'server category pages must use the shared current/archive classifier');
assert.match(workerSource,/news:category-index:v1:last-good/,'category page D1 quota fallback must use a cached last-good index');
assert.match(workerSource,/const yedekGorsel=\(n,kompakt=false\)/,'category pages must render a story-specific branded editorial graphic when no verified cover exists');
assert.doesNotMatch(workerSource,/Kapak bekliyor · genel yer tutucu|assets\/paylasim\/haberler\.webp/,'category pages must not expose a generic shared cover placeholder');

// API hata/boş sonuç halinde manşet yer tutucuları kalıcı olmamalı; RSS ve arşiv erişilebilir kalmalı.
assert.match(betik, /function akisYuklenemedi\(/, 'akış yedek fonksiyonu eksik');
assert.ok(betik.includes('href="/rss.xml"'), 'RSS yedek bağlantısı eksik');
assert.ok(betik.includes('if (!cevap.ok) { akisYuklenemedi(); return; }'), 'API hatası yedek duruma geçmiyor');
assert.ok(betik.includes('if (!guncel.length) { akisYuklenemedi(true); return; }'), 'güncel haber yoksa açıklayıcı boş durum gösterilmeli');
assert.match(betik,/14 \* 24 \* 60 \* 60 \* 1000/,'haber portalı yalnız son 14 günün yayınlarını göstermeli');
assert.match(betik,/Number\.isFinite\(tarih\).*tarih <= simdi \+ 5 \* 60 \* 1000/,'yayın tarihi eksik veya gelecekte olan haberler akışa girmemeli');
assert.match(betik,/function sayilariYayinla\(yayinda\)[\s\S]*?yayinda\.forEach\(function \(n\) \{ if \(n\._kat === 'balikesir'\)/,'bölüm sayaçları kendi yayın kümesini kullanmalı');
assert.match(betik,/guncel\.forEach\(function \(n\) \{\s*n\._kat = AD\[n\.kategori_anahtari\]/,'yalnız güncel haberler istemci tarafında sınıflandırılmalı');
assert.ok(betik.includes("yukle().catch(function (e) { akisYuklenemedi();"), 'beklenmeyen hata yedek duruma geçmiyor');

// Kategori sahneleri: gerçek yayın videoları ve temsili grafikler açıkça ayrılmalı.
const categoryPage=readFileSync('public/haberler/index.html','utf8');
const categoryCss=readFileSync('public/haberler/kategori-sahneleri.css','utf8');
const categoryJs=readFileSync('public/haberler/kategori-sahneleri.js','utf8');
const categoryData=JSON.parse(readFileSync('public/data/kategoriler.json','utf8'));
assert.match(categoryPage,/data-hm-kategori-sahneleri/,'kategori sahneleri alanı sayfada bulunmalı');
assert.match(categoryPage,/kategori-sahneleri\.css/,'kategori sahneleri CSS yüklenmeli');
assert.match(categoryPage,/kategori-sahneleri\.js/,'kategori sahneleri JS yüklenmeli');
assert.equal(categoryData.kategoriler.length,11,'tüm 11 haber kategorisi gösterilmeli');
assert.match(categoryJs,/GERÇEK VİDEO · YAYINLANMIŞ/,'gerçek video etiketi açıkça belirtilmeli');
assert.match(categoryJs,/TEMSİLİ HAREKETLİ GRAFİK/,'temsili grafik gerçek video gibi sunulmamalı');
assert.match(categoryJs,/IntersectionObserver/,'video yalnız görünür kartlarda yüklenmeli');
assert.match(categoryJs,/prefers-reduced-motion/,'hareket azaltma tercihi gözetilmeli');
assert.match(categoryCss,/@media\(max-width:600px\)/,'mobil kategori düzeni bulunmalı');
assert.match(categoryCss,/@media\(prefers-reduced-motion:reduce\)/,'hareket azaltma CSS kuralı bulunmalı');
console.log('HABER PORTALI TESTI GECTI');
