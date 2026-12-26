import { kaynakKaydet, kaynakBagla, ensureKaynakMasasiTables, ilceBul } from "./kaynak-masasi.js";
import { ensureNewsSourcePublicationSchema } from "./news-quality.js";

/* BTMEDYA Haber İstihbarat Motoru
 * Gün içi keşif katmanı: Google Trends TR + birincil/ulusal kaynaklar +
 * Balıkesir yerel yayınlarının kamuya açık RSS/Google News sonuçları.
 *
 * Bu katman "haber bulur"; doğrulanmamış iddiayı otomatik yayınlamaz.
 * Güvenli otomatik yayın ayrı olarak Sabah Masası'nın kaynak/metin/rakam/ad/
 * kalite denetimlerinden geçer.
 */
// Balıkesir yerel keşif hattı: resmî kaynaklar ayrı, bağımsız yerel yayınlar competitor olarak sınıflandırılır.
const FEEDS = [
  // Resmî kurum akışları: RSS/sitemap vermeyen Balıkesir kurumlarının habersayfaları
  // güvenli HTML liste olarak taranır; tarih ve metin makale sayfasından doğrulanır.
  {id:'balikesir-belediye', name:'Balıkesir Büyükşehir Belediyesi', url:'https://balikesir.bel.tr/haberler', type:'html', pathPrefix:'/haberler/', category:'Yerel', tier:'official'},
  {id:'google-balikesir', name:'Google News / Balıkesir', url:'https://news.google.com/rss/search?q=Bal%C4%B1kesir&hl=tr&gl=TR&ceid=TR:tr', category:'Yerel', tier:'discovery'},
  {id:'balikesir-haber-tv', name:'Balıkesir Haber TV / Tüm Haberler', url:'https://www.balikesirhabertv.com/rss/', category:'Yerel', tier:'competitor'},
  {id:'google-balikesir-ilceleri', name:'Google News / Balıkesir ilçeleri', url:'https://news.google.com/rss/search?q=Bal%C4%B1kesir%20OR%20Burhaniye%20OR%20Band%C4%B1rma%20OR%20Edremit%20OR%20Ayval%C4%B1k%20OR%20Karesi%20OR%20Alt%C4%B1eyl%C3%BCl%20OR%20S%C4%B1nd%C4%B1rg%C4%B1%20OR%20Susurluk%20OR%20G%C3%B6nen%20OR%20Manyas%20OR%20Erdek%20OR%20G%C3%B6me%C3%A7%20OR%20Havran%20OR%20%C4%B0vrindi%20OR%20Bigadi%C3%A7%20OR%20Balya%20OR%20Dursunbey%20OR%20Kepsut%20OR%20Marmara&hl=tr&gl=TR&ceid=TR:tr', category:'Yerel', tier:'discovery'},
  {id:'google-balikesirtv', name:'Google News / Balıkesir TV', url:'https://news.google.com/rss/search?q=site%3Abalikesirtv.com%20Bal%C4%B1kesir&hl=tr&gl=TR&ceid=TR:tr', category:'Yerel', tier:'competitor'},
  {id:'balikesirtv-news', name:'Balıkesir TV / Günlük Haberler', url:'https://www.balikesirtv.com/sitemap-news.xml', type:'sitemap', category:'Yerel', tier:'competitor'},
  {id:'google-balikesir-ekonomi', name:'Google News / Balıkesir ekonomi', url:'https://news.google.com/rss/search?q=Bal%C4%B1kesir%20ekonomi&hl=tr&gl=TR&ceid=TR:tr', category:'Ekonomi', tier:'discovery'},
  {id:'google-balikesir-belediye', name:'Google News / Balıkesir belediye', url:'https://news.google.com/rss/search?q=Bal%C4%B1kesir%20belediye&hl=tr&gl=TR&ceid=TR:tr', category:'Yerel', tier:'discovery'},
  {id:'google-balikesir-spor', name:'Google News / Balıkesir spor', url:'https://news.google.com/rss/search?q=Bal%C4%B1kesir%20spor&hl=tr&gl=TR&ceid=TR:tr', category:'Spor', tier:'discovery'},
  {id:'google-balikesir-teknoloji', name:'Google News / Balıkesir teknoloji', url:'https://news.google.com/rss/search?q=Bal%C4%B1kesir%20teknoloji&hl=tr&gl=TR&ceid=TR:tr', category:'Yapay Zekâ', tier:'discovery'},
  {id:'google-turkiye', name:'Google News / Türkiye', url:'https://news.google.com/rss/search?q=T%C3%BCrkiye&hl=tr&gl=TR&ceid=TR:tr', category:'Gündem', tier:'discovery'},
  {id:'google-ai', name:'Google News / Yapay Zekâ', url:'https://news.google.com/rss/search?q=yapay%20zeka%20AI&hl=tr&gl=TR&ceid=TR:tr', category:'Yapay Zekâ', tier:'discovery'},
  {id:'google-merhaba', name:'Google News / Gazete Merhaba', url:'https://news.google.com/rss/search?q=site%3Agazetemerhaba.com%20Bal%C4%B1kesir&hl=tr&gl=TR&ceid=TR:tr', category:'Yerel', tier:'competitor'},
  {id:'google-balikesirim', name:'Google News / Balikesirim', url:'https://news.google.com/rss/search?q=site%3Abalikesirim.net%20Bal%C4%B1kesir&hl=tr&gl=TR&ceid=TR:tr', category:'Yerel', tier:'competitor'},
  {id:'cumha-balikesir', name:'CUMHA / Balıkesir', url:'https://cumha.com.tr/rss/lokasyon/balikesir', category:'Yerel', tier:'publisher'},
  {id:'trt-manset', name:'TRT Haber / Manşet', url:'https://www.trthaber.com/manset_articles.rss', category:'Gündem', tier:'publisher'},
  {id:'trt-ekonomi', name:'TRT Haber / Ekonomi', url:'https://www.trthaber.com/ekonomi_articles.rss', category:'Ekonomi', tier:'publisher'},
  {id:'trt-teknoloji', name:'TRT Haber / Bilim Teknoloji', url:'https://www.trthaber.com/bilim_teknoloji_articles.rss', category:'Yapay Zekâ', tier:'publisher'},
  {id:'aa-ekonomi', name:'AA / Ekonomi', url:'https://www.aa.com.tr/tr/rss/default?cat=ekonomi', category:'Ekonomi', tier:'publisher'},
  {id:'aa-teknoloji', name:'AA / Bilim Teknoloji', url:'https://www.aa.com.tr/tr/rss/default?cat=bilim-teknoloji', category:'Yapay Zekâ', tier:'publisher'}
];

const HASSAS = /\b(siyaset|secim|milletvekili|parti|tutuklan\w*|gozalti\w*|sorusturma\w*|iddianame|sanik|cinayet|oldur\w*|silahli|taciz|istismar|intihar|teror\w*|casus\w*|olu|olum|yarali|yaralan\w*)\b/i;
const TICARI = /\b(fiyat|zam|indirim|kampanya|yatirim|istihdam|ihracat|ithalat|emlak|konut|otomobil|akaryakit|altin|dolar|euro|turizm|festival|etkinlik|universite|sinav|burs|teknoloji|yapay zeka|ai)\b/i;

function duz(s){
  return String(s||'').toLocaleLowerCase('tr-TR')
    .replace(/ı/g,'i').replace(/ş/g,'s').replace(/ğ/g,'g').replace(/ü/g,'u').replace(/ö/g,'o').replace(/ç/g,'c')
    .normalize('NFD').replace(/[\u0300-\u036f]/g,'');
}
function strip(s){ return String(s||'').replace(/<[^>]*>/g,' ').replace(/<!\[CDATA\[|\]\]>/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&#(\d+);/g,(_,n)=>String.fromCharCode(+n)).replace(/&#x([0-9a-f]+);/gi,(_,n)=>String.fromCharCode(parseInt(n,16))).replace(/\s+/g,' ').trim(); }
export function rssItems(xml){
  const out=[];
  for(const b of (String(xml||'').match(/<(?:item|entry)\b[\s\S]*?<\/(?:item|entry)>/gi)||[])){
    const pick=tag=>{const m=b.match(new RegExp('<'+tag+'(?:\\s[^>]*)?>([\\s\\S]*?)<\\/'+tag+'>','i'));return m?strip(m[1]):''};
    let link=pick('link');
    if(!link){const m=b.match(/<link[^>]+href=["']([^"']+)["']/i);link=m?m[1]:''}
    const title=pick('title');
    // Many publisher feeds put only a short teaser in <description> and the
    // full readable article body in content:encoded or <content>. Prefer the
    // longest available source-provided field; never scrape or invent text
    // from Google News redirects or competitor pages here.
    const description=[pick('content:encoded'),pick('content'),pick('summary'),pick('description')]
      .map(value=>safeText(value,6000))
      .filter(Boolean)
      .sort((a,b)=>b.length-a.length)[0]||'';
    const publishedDate=pick('pubDate')||pick('published');
    const updatedDate=pick('updated');
    const date=publishedDate||"";
    if(title&&/^https?:\/\//.test(link)) out.push({title:title.slice(0,240),link:link.slice(0,2000),description:description.slice(0,1800),date,publishedDate,updatedDate});
  }
  return out;
}
export function sitemapItems(xml){
  const out=[];
  for(const b of (String(xml||'').match(/<url\b[\s\S]*?<\/url>/gi)||[])){
    const pick=tag=>{const m=b.match(new RegExp('<'+tag+'(?:\\s[^>]*)?>([\\s\\S]*?)<\\/'+tag+'>','i'));return m?strip(m[1]):''};
    const link=pick('loc');
    const title=pick('news:title')||pick('title');
    const publishedDate=pick('news:publication_date');
    const updatedDate=pick('lastmod');
    const date=publishedDate||"";
    if(link && title && /^https?:\/\//.test(link)) out.push({title:title.slice(0,240),link:link.slice(0,2000),description:'',date,publishedDate,updatedDate});
  }
  return out;
}
function htmlItemDate(text, href){
  const iso=(y,m,d,h=12,min=0)=>{
    const t=Date.UTC(+y,+m-1,+d,+h,+min);
    return Number.isFinite(t)?new Date(t).toISOString():'';
  };
  const dmy=String(text||'').match(/\b(\d{2})\.(\d{2})\.(20\d{2})\b/);
  if(dmy) return iso(dmy[3],dmy[2],dmy[1]);
  const ymd=String(text||'').match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if(ymd) return iso(ymd[1],ymd[2],ymd[3]);
  try{
    const path=new URL(href).pathname;
    const id=path.match(/\/(20\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(?:\b|$)/);
    if(id) return iso(id[1],id[2],id[3],id[4],id[5]);
  }catch{}
  return '';
}

export function htmlFeedItems(html, feed){
  const out=[], seen=new Set();
  let origin='';
  try{ origin=new URL(feed?.url||'').origin; }catch{ return out; }
  const prefix=String(feed?.pathPrefix||'/haberler/');
  const source=String(html||'');
  // Bazı kurum sayfalarında iç içe/eksik kapanan <a> etiketleri tüm liste
  // bloğunu yutabildiği için önce href konumları bulunur, başlık kartın kendi
  // başlık etiketinden veya bağlantı metninden alınır.
  const hrefRe=/href=["']([^"'#]*\/haberler\/[^"'#]+)["']/gi;
  let hm;
  while((hm=hrefRe.exec(source))){
    let u; try{ u=new URL(hm[1],feed.url); }catch{ continue; }
    if(u.origin!==origin||!u.pathname.startsWith(prefix)) continue;
    if(seen.has(u.href)) continue;
    const after=source.slice(hm.index,hm.index+2500);
    const gt=after.indexOf('>');
    if(gt<0) continue;
    const body=after.slice(gt+1);
    const titled=body.match(/>([^<>]{18,240})<\/(?:h[1-6]|strong)>/i)||body.match(/class=["'][^"']*title[^"']*["'][^>]*>([^<]{18,240})</i)||body.match(/^([^<]{18,240})<\/a>/i);
    const safeBody=body.replace(/<[^>]*$/,'');
    const title=safeText(strip(strip(titled?titled[1]:safeBody)),200);
    if(title.length<18||title.length>198) continue;
    if(/^(haberler|tüm haberler|haber detay|detay|devam[ıi]n[ıi] oku)$/i.test(title)) continue;
    seen.add(u.href);
    const segment=source.slice(hm.index,hm.index+1400);
    const publishedAt=htmlItemDate(segment,u.href);
    out.push({title,link:u.href,description:'',date:publishedAt,publishedDate:publishedAt,updatedDate:'',undated:!publishedAt});
    if(out.length>=15) break;
  }
  return out;
}

async function get(url){
  const r=await fetch(url,{headers:{accept:'application/rss+xml, application/xml, text/xml, text/html','user-agent':'BTMEDYA-NewsIntelligence/1.0 (+https://btmedya.com.tr)'},redirect:'follow',signal:AbortSignal.timeout(10000)});
  if(!r.ok) throw new Error('HTTP '+r.status);
  return r.text();
}
function trendWords(items){
  const w=new Map();
  for(const x of items){
    const q=duz(x.title);
    for(const k of q.split(/[^a-z0-9]+/).filter(v=>v.length>3)) w.set(k,(w.get(k)||0)+1);
  }
  return w;
}
export function isRecentSourceItem(item,now=Date.now(),maxAgeHours=72){
  // updated/lastmod timestamps describe edits, not the original publication.
  const raw=item?.publishedDate||item?.date;
  const timestamp=Date.parse(String(raw||''));
  if(!Number.isFinite(timestamp)) return false;
  const age=now-timestamp;
  return age>=-5*60*1000&&age<=maxAgeHours*60*60*1000;
}
function score(item,feed,trendMap,now=Date.now()){
  const title=duz(item.title+' '+item.description);
  const age=Date.parse(item.publishedDate||item.date);
  const hours=Number.isFinite(age)?Math.max(0,(now-age)/3600000):null;
  if(hours===null&&!item.undated) return 0;
  if(hours!==null&&!isRecentSourceItem(item,now,72)) return 0;
  let s=0;
  if(hours===null) s+=38;
  else if(hours<=2) s+=35; else if(hours<=6) s+=28; else if(hours<=24) s+=20; else if(hours<=72) s+=8;
  // Yerel sinyal hem başlıkta hem de Yerel kategorili resmî kaynaklarda aranır.
  if(/balikesir/.test(title)) s+=24;
  else if(feed.category==='Yerel') s+=28;
  if(feed.tier==='publisher') s+=14;
  // Resmî kurum kaynakları otomatik yayında tek izinli katmandır; bu
  // kaynakların editoryal eşiğe (70) takılmaması için puan tabanı yüksektir.
  if(feed.tier==='official') s+=45;
  if(feed.tier==='competitor') s+=10;
  if(TICARI.test(title)) s+=8;
  const words=[...new Set(title.split(/[^a-z0-9]+/).filter(x=>x.length>3))];
  s += Math.min(18,words.reduce((n,k)=>n+(trendMap.get(k)||0)*3,0));
  if(HASSAS.test(title)) s-=45;
  return Math.max(0,Math.min(100,Math.round(s)));
}
function host(url){try{return new URL(url).hostname.replace(/^www\./,'')}catch{return ''}}
function safeText(s,n){return String(s||'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,n)}

const HTML_ENTITIES={nbsp:' ',amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',uuml:'ü',Uuml:'Ü',ouml:'ö',Ouml:'Ö',ccedil:'ç',Ccedil:'Ç',gbreve:'ğ',Gbreve:'Ğ',imath:'ı',Idot:'İ',scedil:'ş',Scedil:'Ş',rsquo:'’',lsquo:'‘',ldquo:'“',rdquo:'”',ndash:'–',mdash:'—',hellip:'…',middot:'·',bull:'•',copy:'©',reg:'®',trade:'™',deg:'°',euro:'€',pound:'£',times:'×',divide:'÷',sect:'§',para:'¶',szlig:'ß',laquo:'«',raquo:'»'};
function decodeEntities(value){
  return String(value||'').replace(/&(#[0-9]+|#x[0-9a-f]+|[a-z][a-z0-9]+);/gi,(match,ent)=>{
    if(ent[0]==='#'){const c=ent[1]==='x'||ent[1]==='X'?parseInt(ent.slice(2),16):Number(ent.slice(1));return c>0&&c<=0x10ffff?String.fromCodePoint(c):' ';}
    return HTML_ENTITIES[ent]??HTML_ENTITIES[ent.toLowerCase()]??match;
  });
}
function htmlText(value){
  return decodeEntities(String(value||'').replace(/<(script|style|noscript|svg)[^>]*>[\s\S]*?<\/\1>/gi,' ')
    .replace(/<[^>]*>/g,' ').replace(/\s+/g,' ')).trim();
}
function tagAttribute(tag,name){
  const match=String(tag||'').match(new RegExp('(?:^|\\s)'+name+'\\s*=\\s*(["\\\'])([\\s\\S]*?)\\1','i'));
  return match?decodeEntities(match[2]).trim():'';
}
function normalizeSourceDate(value){
  const time=Date.parse(String(value||''));
  if(!Number.isFinite(time)||time>Date.now()+24*60*60*1000) return null;
  return new Date(time).toISOString();
}
export function inferTrustedSourceTier(value){
  try{
    const url=new URL(String(value||''));
    const domain=url.hostname.toLowerCase().replace(/^www\./,'');
    const publisher=['trthaber.com','aa.com.tr','cumha.com.tr','hurriyet.com.tr','sabah.com.tr','milliyet.com.tr','dha.com.tr','iha.com.tr','trtavaz.com.tr','tr.euronews.com','bbc.com','gazeteoksijen.com'];
    if(publisher.some(base=>domain===base||domain.endsWith('.'+base))) return 'publisher';
    if(['.gov.tr','.bel.tr','.edu.tr'].some(suffix=>domain.endsWith(suffix))) return 'official';
    return '';
  }catch{return '';}
}
export function allowedResearchUrl(value,tier){
  try{
    const url=new URL(String(value||''));
    const domain=url.hostname.toLowerCase().replace(/^www\./,'');
    if(url.protocol!=='https:'||url.username||url.password||(url.port&&url.port!=='443')) return null;
    const publisher=['trthaber.com','aa.com.tr','cumha.com.tr','hurriyet.com.tr','sabah.com.tr','milliyet.com.tr','dha.com.tr','iha.com.tr','trtavaz.com.tr','tr.euronews.com','bbc.com','gazeteoksijen.com'];
    const publisherAllowed=publisher.some(base=>domain===base||domain.endsWith('.'+base));
    const officialAllowed=['.gov.tr','.bel.tr','.edu.tr'].some(suffix=>domain.endsWith(suffix));
    if(!publisherAllowed && !(String(tier||'')==='official'&&officialAllowed)) return null;
    return url;
  }catch{return null;}
}

function cleanArticleText(value){
  let text=String(value||'').replace(/\u00a0/g,' ').replace(/[ \t]+\n/g,'\n').trim();
  // Source pages often append tags, recommended posts and cookie-consent text
  // inside the same article/main container. These are not part of the story.
  const cutPatterns=[
    /\bEtiketler\s*:/i,
    /\b(?:Diğer Gönderiler|Diger Gonderiler|Diğer Haberler|Diger Haberler|İlgili Haberler|Ilgili Haberler|Benzer Haberler|En Çok Okunanlar|Popüler Haberler|Related Posts|Related Articles)\b/i,
    /\b(?:Ziyaret istatistikleri|Çerez Politikası|Çerez Tercihleri|Cookie Policy|Cookie Settings|Reklam Tercihleri)\b/i
  ];
  let cut=text.length;
  for(const pattern of cutPatterns){const match=pattern.exec(text);if(match&&match.index<cut)cut=match.index;}
  return text.slice(0,cut).replace(/\s+/g,' ').trim();
}

export async function sourceImageEvidenceKey(sourceUrl){
  const value=String(sourceUrl||'').trim();
  if(!value) return '';
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));
  const hex=Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
  return 'news-intelligence:image:'+hex;
}

export function extractPublisherArticle(html,sourceUrl=''){
  const source=String(html||'').slice(0,800000);
  const jsonLdBodies=[];
  const jsonLdImages=[];
  const metaImages=[];
  let jsonLdDate='';
  const walk=node=>{
    if(!node||typeof node!=='object') return;
    if(Array.isArray(node)){for(const item of node) walk(item);return;}
    if(typeof node.articleBody==='string') jsonLdBodies.push(cleanArticleText(htmlText(node.articleBody)));
    if(!jsonLdDate&&typeof node.datePublished==='string') jsonLdDate=node.datePublished;
    const imageValue=node.image;
    const imageNodes=Array.isArray(imageValue)?imageValue:[imageValue];
    for(const image of imageNodes){
      if(typeof image==='string') jsonLdImages.push({url:image,alt:'',license:''});
      else if(image&&typeof image==='object'){
        const imageUrl=String(image.url||image.contentUrl||image.thumbnailUrl||'');
        if(imageUrl) jsonLdImages.push({url:imageUrl,alt:String(image.caption||image.name||''),license:String(image.license||'')});
      }
    }
    for(const [key,value] of Object.entries(node)) if(key==='@graph'||key==='mainEntity'||key==='mainEntityOfPage'||Array.isArray(value)||typeof value==='object') walk(value);
  };
  for(const match of source.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
    try{walk(JSON.parse(match[1].replace(/^\s*<!--|-->\s*$/g,'')))}catch{}
  }

  let publishedAt=jsonLdDate;
  for(const tagMatch of source.matchAll(/<meta\b[^>]*>/gi)){
    const tag=tagMatch[0];
    const key=(tagAttribute(tag,'property')||tagAttribute(tag,'name')||tagAttribute(tag,'itemprop')).toLowerCase();
    if(!publishedAt&&['article:published_time','datepublished'].includes(key)) publishedAt=tagAttribute(tag,'content');
    if(['og:image','og:image:url','twitter:image','twitter:image:src'].includes(key)){
      const content=tagAttribute(tag,'content');if(content)metaImages.push({url:content,alt:'',license:''});
    }
  }

  let canonicalUrl=String(sourceUrl||'');
  for(const tagMatch of source.matchAll(/<link\b[^>]*>/gi)){
    const tag=tagMatch[0];
    if((tagAttribute(tag,'rel')||'').toLowerCase().split(/\s+/).includes('canonical')){
      const href=tagAttribute(tag,'href');
      if(href){try{canonicalUrl=new URL(href,sourceUrl||undefined).toString()}catch{}}
      break;
    }
  }

  // Önce ilk <article> etiketini almak, haber sayfasındaki kısa öneri kartını
  // asıl metin sanabiliyordu. Ana içerik ve article bloklarının en dolu olanını seç.
  const contentBlocks=[
    ...[...source.matchAll(/<main\b[\s\S]*?<\/main>/gi)].map(match=>match[0]),
    ...[...source.matchAll(/<article\b[\s\S]*?<\/article>/gi)].map(match=>match[0])
  ];
  const paragraphBodyOf=block=>{
    const cleanRoot=String(block||'')
      .replace(/<(script|style|nav|header|footer|aside|noscript|form|svg)[^>]*>[\s\S]*?<\/\1>/gi,' ')
      .replace(/<(div|section|ul|ol|aside|nav)\b(?=[^>]*(?:class|id)=["'][^"']*(?:sidebar|related|recommend|popular|widget|other-post|cookie|consent|banner|comment|tag-list|share|social|breadcrumb)[^"']*["'])[^>]*>[\s\S]*?<\/\1>/gi,' ');
    const paragraphs=[...cleanRoot.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
      .map(match=>cleanArticleText(htmlText(match[1])))
      .filter(text=>text.length>=55&&!/^(paylaş|yorum|reklam|çerez|cookie|devamını oku|ilgili haberler|bizi takip edin)\b/i.test(text));
    return cleanArticleText([...new Set(paragraphs)].join('\n\n'));
  };
  const paragraphBody=contentBlocks.map(paragraphBodyOf).sort((a,b)=>b.length-a.length)[0]||paragraphBodyOf(source);
  const jsonBody=jsonLdBodies.sort((a,b)=>b.length-a.length)[0]||'';
  const articleText=(jsonBody.length>=paragraphBody.length?jsonBody:paragraphBody).slice(0,12000);
  // Makale gövdesindeki kaynak görselleri (ör. resmî kurum haber fotoğrafları):
  // logo/ikon/süs kareleri elenir, sayfanın kendi https adresine çözülür.
  const contentImages=[];
  for(const block of contentBlocks.length?contentBlocks:[source]){
    const cleanBlock=String(block).replace(/<(?:header|footer|nav|aside|script|style)[^>]*>[\s\S]*?<\/\1>/gi,' ');
    for(const imgMatch of cleanBlock.matchAll(/<img\b[^>]*>/gi)){
      const tag=imgMatch[0];
      const src=tagAttribute(tag,'src'); if(!src) continue;
      const alt=tagAttribute(tag,'alt');
      if(/logo|icon|favicon|avatar|sprite|placeholder|spacer|banner|reklam|SolKucukResim|SolMenu|\/shared\/|\/img\//i.test(src+' '+alt)) continue;
      if(/\.svg(?:\?|$)/i.test(src)) continue;
      try{
        const u=new URL(src,canonicalUrl||sourceUrl);
        if(u.protocol==='https:'&&!u.username&&!u.password) contentImages.push({url:u.toString(),alt,license:''});
      }catch{}
    }
  }
  const imageRank=item=>{
    const url=String(item.url||'');
    let r=0;
    if(/(?:Dosyalar\/Haberler|uploads?\/|haberler)/i.test(url)) r+=10;
    if(/fotok\//i.test(url)) r+=5;
    if(/\.jpe?g(?:\?|$)/i.test(url)) r+=3;
    return r;
  };
  contentImages.sort((a,b)=>imageRank(b)-imageRank(a));
  const imageCandidates=[...jsonLdImages,...metaImages,...contentImages].filter(x=>x.url);
  const reusableLicense=value=>/creativecommons\.org\/licenses\/(by|by-sa|by-nd)\/(2\.[05]|3\.0|4\.0)|creativecommons\.org\/publicdomain\/(zero|mark)\/|\bcc0\b|public\s+domain/i.test(String(value||''));
  // Prefer an explicitly licensed image over an unlicensed OG image or thumbnail.
  const rawImage=imageCandidates.find(x=>reusableLicense(x.license))||imageCandidates[0]||null;
  let sourceImageUrl='',sourceImageLicense='',sourceImageRights='unknown';
  if(rawImage){
    try{
      const imageUrl=new URL(rawImage.url,canonicalUrl||sourceUrl);
      if(imageUrl.protocol==='https:'&&!imageUrl.username&&!imageUrl.password){
        sourceImageUrl=imageUrl.toString();
        sourceImageLicense=String(rawImage.license||'').slice(0,500);
        if(reusableLicense(sourceImageLicense)) sourceImageRights='open';
        else {
          // Resmî kurum sayfasının kendi haber görseli atıfla kullanılabilir.
          const host=imageUrl.hostname.toLowerCase();
          if(['.gov.tr','.bel.tr','.edu.tr'].some(x=>host.endsWith(x))) sourceImageRights='official';
        }
      }
    }catch{}
  }
  return {articleText,canonicalUrl,publishedAt:normalizeSourceDate(publishedAt),sourceImageUrl,sourceImageAlt:String(rawImage?.alt||'').slice(0,300),sourceImageLicense,sourceImageRights};
}

async function readLimitedBody(response,maxChars=800000){
  const length=Number(response.headers.get('content-length')||0);
  if(length>maxChars){try{await response.body?.cancel()}catch{};throw new Error('Kaynak sayfası boyut sınırını aşıyor');}
  const text=await response.text();
  return text.slice(0,maxChars);
}

async function fetchTrustedArticle(row){
  let url=allowedResearchUrl(row.source_url,row.source_tier);
  if(!url) throw new Error('Kaynak alan adı izinli listede değil');
  const headers={accept:'text/html,application/xhtml+xml;q=0.9', 'user-agent':'BTMEDYA-EditorialResearch/1.0 (+https://btmedya.com.tr)'};
  let response=await fetch(url.toString(),{headers,redirect:'manual',signal:AbortSignal.timeout(9000)});
  if([301,302,303,307,308].includes(response.status)){
    const location=response.headers.get('location');
    let redirected=null;
    try{redirected=allowedResearchUrl(new URL(location,url).toString(),row.source_tier)}catch{}
    if(!redirected) throw new Error('Kaynak yönlendirmesi izinli alan adı dışında');
    url=redirected;
    response=await fetch(url.toString(),{headers,redirect:'manual',signal:AbortSignal.timeout(9000)});
    if([301,302,303,307,308].includes(response.status)) throw new Error('Kaynak birden fazla yönlendirme yaptı');
  }
  if(!response.ok) throw new Error('Kaynak HTTP '+response.status);
  const contentType=String(response.headers.get('content-type')||'').toLowerCase();
  if(contentType&&!contentType.includes('html')&&!contentType.includes('xhtml')) throw new Error('Kaynak HTML sayfası döndürmedi');
  const html=await readLimitedBody(response);
  const parsed=extractPublisherArticle(html,url.toString());
  return {...parsed,finalUrl:url.toString()};
}

/* Yalnızca doğrulanmış yayıncı ve kurum alan adlarından iç araştırma metni alır.
 * Metin AI taslağını kaynaklandırmak içindir; kaynağın metni aynen yayımlanmaz.
 * Hassas içerik, rakip ve Google News yönlendirmeleri bu kuyruğa alınmaz.
 */
const NEWS_INTEL_RESEARCH_COOLDOWN_KEY='news-intelligence:source-research:next-at';
const NEWS_INTEL_STATUS_CACHE_KEY='news-intelligence:status:v1';
const NEWS_INTEL_PUBLICATION_SCHEMA_KEY='schema:news-intelligence-source-publication:v1';

async function ensurePublicationDateSchema(env){
  if(env.KV && await env.KV.get(NEWS_INTEL_PUBLICATION_SCHEMA_KEY).catch(()=>null)) return;
  const columns=(await env.DB.prepare("PRAGMA table_info(news_intelligence)").all().catch(()=>({results:[]}))).results||[];
  if(columns.length && !columns.some(column=>String(column.name)==="source_date_kind")){
    await env.DB.prepare("ALTER TABLE news_intelligence ADD COLUMN source_date_kind TEXT NOT NULL DEFAULT 'unknown'").run();
  }
  if(env.KV) await env.KV.put(NEWS_INTEL_PUBLICATION_SCHEMA_KEY,"1",{expirationTtl:86400}).catch(()=>{});
}

export async function fetchPublisherImageEvidence(sourceUrl,sourceTier='official'){
  try{
    const article=await fetchTrustedArticle({source_url:sourceUrl,source_tier:sourceTier});
    if(!article.sourceImageUrl) return null;
    return {
      source_image_url:article.sourceImageUrl,
      source_image_alt:article.sourceImageAlt,
      source_image_license:article.sourceImageLicense,
      source_image_rights:article.sourceImageRights
    };
  }catch{return null;}
}

export async function enrichNewsIntelligenceSources(env,{limit=2}={}){
  const result={attempted:0,enriched:0,insufficient:0,skipped:0,evidenceSaved:0,errors:[]};
  if(!env.DB) return {...result,ok:false,error:'D1 not configured'};
  await ensurePublicationDateSchema(env);
  if(env.KV){
    const nextAt=Number(await env.KV.get(NEWS_INTEL_RESEARCH_COOLDOWN_KEY).catch(()=>0));
    if(nextAt>Date.now()) return {...result,ok:true,skipped:true,nextAt};
    await env.KV.put(NEWS_INTEL_RESEARCH_COOLDOWN_KEY,String(Date.now()+15*60*1000),{expirationTtl:3600}).catch(()=>{});
  }
  const safeLimit=Math.max(1,Math.min(3,Number(limit)||2));
  const sixHoursAgo=new Date(Date.now()-6*60*60*1000).toISOString();
  const twentyFourHoursAgo=new Date(Date.now()-24*60*60*1000).toISOString();
  const fifteenMinutesAgo=new Date(Date.now()-15*60*1000).toISOString();
  const fortyEightHoursAgo=new Date(Date.now()-48*60*60*1000).toISOString();
  const sql="SELECT ni.id,ni.source_url,ni.source_host,ni.source_name,ni.source_tier,ni.source_published_at,ni.source_date_kind,ni.research_status,ni.research_attempted_at "+
    "FROM news_intelligence ni LEFT JOIN news n ON n.source_url=ni.source_url "+
    "WHERE n.id IS NULL AND ni.status='new' AND ni.risk=0 "+
    "AND ni.source_tier IN ('official','publisher') "+
    "AND length(trim(COALESCE(ni.article_text,'')))<600 "+
    "AND ni.first_seen_at>=? "+
    "AND (COALESCE(ni.research_status,'pending') IN ('pending','') "+
    "OR (ni.research_status='failed' AND ni.research_attempted_at<=?) "+
    "OR (ni.research_status='insufficient' AND ni.research_attempted_at<=?) "+
    "OR (ni.research_status='fetching' AND ni.research_attempted_at<=?)) "+
    "ORDER BY CASE WHEN ni.category='Yerel' OR ni.title LIKE '%Balıkesir%' OR ni.source_host IN ('cumha.com.tr','balikesir.bel.tr','balikesir.gov.tr','balikesir.edu.tr','baltus.balikesir.bel.tr') THEN 0 ELSE 1 END,ni.score DESC,ni.updated_at DESC LIMIT ?";
  const rows=(await env.DB.prepare(sql).bind(fortyEightHoursAgo,sixHoursAgo,twentyFourHoursAgo,fifteenMinutesAgo,safeLimit).all().catch(()=>({results:[]}))).results||[];
  result.queued=rows.length;
  for(const row of rows){
    if(!allowedResearchUrl(row.source_url,row.source_tier)){result.skipped++;continue;}
    const attemptedAt=new Date().toISOString();
    await env.DB.prepare("UPDATE news_intelligence SET research_status='fetching',research_attempted_at=? WHERE id=?")
      .bind(attemptedAt,row.id).run().catch(()=>{});
    result.attempted++;
    try{
      const article=await fetchTrustedArticle(row);
      const publishedAt=article.publishedAt||(row.source_date_kind==='published'?normalizeSourceDate(row.source_published_at):null);
      const sourceDateKind=publishedAt?'published':'unknown';
      const sourceHost=String(row.source_host||'').trim()||(()=>{try{return new URL(row.source_url).hostname}catch{return ''}})();
      // Keep the original image evidence in persistent KV so a D1 column
      // migration is not a prerequisite for source-first cover selection.
      if(env.KV && article.sourceImageUrl){
        const key=await sourceImageEvidenceKey(row.source_url);
        if(key){
          const evidence={
            source_url:String(row.source_url||'').slice(0,2000),
            source_host:sourceHost,
            source_name:String(row.source_name||sourceHost).slice(0,160),
            source_image_url:String(article.sourceImageUrl||'').slice(0,2000),
            source_image_alt:String(article.sourceImageAlt||'').slice(0,300),
            source_image_license:String(article.sourceImageLicense||'').slice(0,500),
            source_image_rights:String(article.sourceImageRights||'unknown')
          };
          try{
            await env.KV.put(key,JSON.stringify(evidence));
            result.evidenceSaved++;
          }catch(kvError){
            result.errors.push({host:sourceHost,reason:'source image evidence could not be saved to KV: '+String(kvError?.message||kvError).slice(0,100)});
          }
        }
      }
      if(article.articleText.length<600){
        await env.DB.prepare("UPDATE news_intelligence SET research_status='insufficient',research_attempted_at=?,article_canonical_url=CASE WHEN ?<>'' THEN ? ELSE article_canonical_url END,source_published_at=?,source_date_kind=? WHERE id=?")
          .bind(attemptedAt,article.canonicalUrl,article.canonicalUrl,publishedAt,sourceDateKind,row.id).run();
        result.insufficient++;
        continue;
      }
      // Use only columns present in the already-deployed schema. Image evidence
      // is stored in KV; no new D1 columns or migration are required.
      await env.DB.prepare("UPDATE news_intelligence SET article_text=?,article_canonical_url=?,source_published_at=?,source_date_kind=?,research_status='complete',research_attempted_at=? WHERE id=? AND status='new'")
        .bind(article.articleText,article.canonicalUrl||article.finalUrl,publishedAt,sourceDateKind,attemptedAt,row.id).run();
      result.enriched++;
    }catch(error){
      const message=String(error?.message||error).slice(0,140);
      await env.DB.prepare("UPDATE news_intelligence SET research_status='failed',research_attempted_at=? WHERE id=?")
        .bind(attemptedAt,row.id).run().catch(()=>{});
      result.errors.push({host:row.source_host||'',reason:message});
    }
  }
  return result;
}

const NEWS_SOURCE_DATE_RECOVERY_COOLDOWN_KEY='news-source-date-recovery:next-at';

async function ensureNewsSourceDateRecoveryTable(env){
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS news_source_date_recovery (source_url TEXT PRIMARY KEY,source_host TEXT NOT NULL DEFAULT '',source_tier TEXT NOT NULL DEFAULT '',status TEXT NOT NULL DEFAULT 'pending',attempts INTEGER NOT NULL DEFAULT 0,attempted_at TEXT NOT NULL DEFAULT '',verified_at TEXT NOT NULL DEFAULT '',source_published_at TEXT DEFAULT NULL,last_error TEXT NOT NULL DEFAULT '')").run();
  await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_news_source_date_recovery_status ON news_source_date_recovery(status,attempted_at)").run();
}

const NEWS_CMS_CREDIT_GUARD_SQL = "EXISTS (SELECT 1 FROM news_cover_credits c WHERE c.slug=n.slug AND c.cover_url=n.cover_url AND lower(c.photo_type) IN ('source','archive','place-archive','photograph','official-open-license') AND trim(COALESCE(c.creator,''))<>'' AND trim(COALESCE(c.license,''))<>'' AND lower(trim(COALESCE(c.license_url,''))) LIKE 'https://%' AND lower(trim(COALESCE(c.source_url,''))) LIKE 'https://%' AND lower(trim(COALESCE(n.source_url,''))) LIKE 'https://%' AND (lower(n.cover_url) LIKE '/gorsel/%' OR lower(n.cover_url) LIKE '/pub/%') AND (lower(n.cover_url) LIKE '%.jpg' OR lower(n.cover_url) LIKE '%.jpeg' OR lower(n.cover_url) LIKE '%.png' OR lower(n.cover_url) LIKE '%.webp'))";
const NEWS_DATE_RETRY_SQL="(r.source_url IS NULL OR (r.status='failed' AND r.attempts<3 AND r.attempted_at<=?) OR (r.status='no_publication_date' AND r.attempts<2 AND r.attempted_at<=?) OR (r.status='fetching' AND r.attempted_at<=?))";
const NEWS_TRUSTED_PUBLISHER_SQL="(lower(n.source_url) LIKE 'https://%.trthaber.com/%' OR lower(n.source_url) LIKE 'https://trthaber.com/%' OR lower(n.source_url) LIKE 'https://%.aa.com.tr/%' OR lower(n.source_url) LIKE 'https://aa.com.tr/%' OR lower(n.source_url) LIKE 'https://%.cumha.com.tr/%' OR lower(n.source_url) LIKE 'https://cumha.com.tr/%' OR lower(n.source_url) LIKE 'https://%.hurriyet.com.tr/%' OR lower(n.source_url) LIKE 'https://hurriyet.com.tr/%' OR lower(n.source_url) LIKE 'https://%.sabah.com.tr/%' OR lower(n.source_url) LIKE 'https://sabah.com.tr/%' OR lower(n.source_url) LIKE 'https://%.milliyet.com.tr/%' OR lower(n.source_url) LIKE 'https://milliyet.com.tr/%' OR lower(n.source_url) LIKE 'https://%.dha.com.tr/%' OR lower(n.source_url) LIKE 'https://dha.com.tr/%' OR lower(n.source_url) LIKE 'https://%.iha.com.tr/%' OR lower(n.source_url) LIKE 'https://iha.com.tr/%' OR lower(n.source_url) LIKE 'https://%.trtavaz.com.tr/%' OR lower(n.source_url) LIKE 'https://trtavaz.com.tr/%' OR lower(n.source_url) LIKE 'https://%.tr.euronews.com/%' OR lower(n.source_url) LIKE 'https://tr.euronews.com/%' OR lower(n.source_url) LIKE 'https://%.bbc.com/%' OR lower(n.source_url) LIKE 'https://bbc.com/%' OR lower(n.source_url) LIKE 'https://%.gazeteoksijen.com/%' OR lower(n.source_url) LIKE 'https://gazeteoksijen.com/%')";

export async function verifyNewsSourceDates(env,{limit=3}={}){
  const result={ok:true,queued:0,attempted:0,verified:0,verifiedNews:0,verifiedIntelligence:0,noDate:0,failed:0,skipped:0,errors:[]};
  if(!env||!env.DB) return {...result,ok:false,error:'D1 not configured'};
  await ensureNewsSourcePublicationSchema(env);
  await ensurePublicationDateSchema(env);
  await ensureNewsSourceDateRecoveryTable(env);
  if(env.KV){
    const nextAt=Number(await env.KV.get(NEWS_SOURCE_DATE_RECOVERY_COOLDOWN_KEY).catch(()=>0));
    if(nextAt>Date.now()) return {...result,skipped:true,nextAt};
    await env.KV.put(NEWS_SOURCE_DATE_RECOVERY_COOLDOWN_KEY,String(Date.now()+4*60*1000),{expirationTtl:600}).catch(()=>{});
  }

  const safeLimit=Math.max(1,Math.min(3,Number(limit)||3));
  const sixHoursAgo=new Date(Date.now()-6*60*60*1000).toISOString();
  const sevenDaysAgo=new Date(Date.now()-7*24*60*60*1000).toISOString();
  const fifteenMinutesAgo=new Date(Date.now()-15*60*1000).toISOString();
  const retry=NEWS_DATE_RETRY_SQL;
  // Preserve one slot for published CMS news when a full 3-item batch is available.
  const intelligenceLimit=Math.max(1,Math.min(safeLimit-1,Math.ceil(safeLimit*2/3)));

  // Aktif otomatik yayın adayları önce doğrulanır. 48 saatten eski keşif
  // kayıtları yeniden canlandırılmaz; yalnız mevcut canlı pencere ele alınır.
  const intelligenceRows=(await env.DB.prepare(
    "SELECT ni.source_url,ni.source_host,ni.source_tier,ni.title,ni.id AS record_id,COALESCE(r.attempts,0) AS attempts,'intelligence' AS record_type "+
    "FROM news_intelligence ni LEFT JOIN news n ON n.source_url=ni.source_url AND n.status='published' "+
    "LEFT JOIN news_source_date_recovery r ON r.source_url=ni.source_url "+
    "WHERE n.id IS NULL AND ni.status='new' AND ni.risk=0 AND ni.source_tier IN ('official','publisher') "+
    "AND ni.first_seen_at>=? AND COALESCE(ni.source_date_kind,'unknown')<>'published' AND "+retry+" "+
    "ORDER BY CASE WHEN ni.category='Yerel' OR ni.title LIKE '%Balıkesir%' OR ni.source_host IN ('balikesir.bel.tr','balikesir.gov.tr','balikesir.edu.tr') THEN 0 ELSE 1 END,ni.score DESC,ni.first_seen_at DESC LIMIT ?"
  ).bind(new Date(Date.now()-48*60*60*1000).toISOString(),sixHoursAgo,sevenDaysAgo,fifteenMinutesAgo,intelligenceLimit).all().catch(()=>({results:[]}))).results||[];

  // Yayında olan CMS haberlerinin kaynağı da yeniden okunur. Yalnız bilinen
  // yayıncılar veya resmî .gov.tr/.bel.tr/.edu.tr alan adları taranır.
  const remaining=safeLimit;
  const newsRows=remaining?(await env.DB.prepare(
    "SELECT n.source_url,COALESCE(ni.source_host,'') AS source_host,COALESCE(ni.source_tier,'') AS source_tier,n.title,n.id AS record_id,COALESCE(r.attempts,0) AS attempts,'news' AS record_type "+
    "FROM news n LEFT JOIN news_intelligence ni ON ni.source_url=n.source_url "+
    "LEFT JOIN news_source_date_recovery r ON r.source_url=n.source_url "+
    "WHERE n.status='published' AND COALESCE(n.source_date_kind,'unknown')<>'published' AND COALESCE(n.source_url,'')<>'' "+
    "AND (ni.source_tier IN ('publisher','official') OR (COALESCE(ni.source_tier,'')='' AND ("+NEWS_TRUSTED_PUBLISHER_SQL+" OR lower(n.source_url) LIKE 'https://%.gov.tr/%' OR lower(n.source_url) LIKE 'https://%.bel.tr/%' OR lower(n.source_url) LIKE 'https://%.edu.tr/%'))) "+
    "AND "+NEWS_CMS_CREDIT_GUARD_SQL+" "+
    "AND "+retry+" "+
    "ORDER BY CASE WHEN n.category='Yerel' OR n.title LIKE '%Balıkesir%' OR lower(n.source_url) LIKE '%balikesir.%' THEN 0 ELSE 1 END,COALESCE(n.published_at,n.created_at) DESC LIMIT ?"
  ).bind(sixHoursAgo,sevenDaysAgo,fifteenMinutesAgo,remaining).all().catch(()=>({results:[]}))).results||[]:[];
  const selected=[],seen=new Set();
  for(const row of [...intelligenceRows,...newsRows]){
    const sourceUrl=String(row.source_url||'').trim();
    if(!sourceUrl||seen.has(sourceUrl)) continue;
    const existingTier=String(row.source_tier||'');
    const tier=['publisher','official'].includes(existingTier)?existingTier:(!existingTier?inferTrustedSourceTier(sourceUrl):'');
    if(!tier||!allowedResearchUrl(sourceUrl,tier)){result.skipped++;continue;}
    seen.add(sourceUrl);
    selected.push({...row,source_url:sourceUrl,source_tier:tier,source_host:String(row.source_host||host(sourceUrl)),attempts:Number(row.attempts||0)});
    if(selected.length>=safeLimit) break;
  }
  result.queued=selected.length;

  for(const row of selected){
    const attemptedAt=new Date().toISOString();
    const attempts=row.attempts+1;
    await env.DB.prepare(
      "INSERT INTO news_source_date_recovery(source_url,source_host,source_tier,status,attempts,attempted_at,verified_at,source_published_at,last_error) "+
      "VALUES(?,?,?,'fetching',?,?,'',NULL,'') "+
      "ON CONFLICT(source_url) DO UPDATE SET source_host=excluded.source_host,source_tier=excluded.source_tier,status='fetching',attempts=excluded.attempts,attempted_at=excluded.attempted_at,last_error=''"
    ).bind(row.source_url,row.source_host,row.source_tier,attempts,attemptedAt).run();
    result.attempted++;
    try{
      const article=await fetchTrustedArticle(row);
      const publishedAt=article.publishedAt;
      if(!publishedAt){
        const reason='Kaynak sayfasında doğrulanabilir datePublished/article:published_time bulunamadı';
        await env.DB.prepare("UPDATE news_source_date_recovery SET status='no_publication_date',attempts=?,attempted_at=?,last_error=? WHERE source_url=?")
          .bind(attempts,attemptedAt,reason,row.source_url).run();
        result.noDate++;
        continue;
      }
      const newsWrite=await env.DB.prepare(
        "UPDATE news SET original_date=?,source_date_kind='published' WHERE source_url=? AND status='published' AND COALESCE(source_date_kind,'unknown')<>'published'"
      ).bind(publishedAt,row.source_url).run();
      const intelWrite=await env.DB.prepare(
        "UPDATE news_intelligence SET source_published_at=?,source_date_kind='published' WHERE source_url=? AND COALESCE(source_date_kind,'unknown')<>'published'"
      ).bind(publishedAt,row.source_url).run();
      await env.DB.prepare("UPDATE news_source_date_recovery SET status='verified',attempts=?,attempted_at=?,verified_at=?,source_published_at=?,last_error='' WHERE source_url=?")
        .bind(attempts,attemptedAt,new Date().toISOString(),publishedAt,row.source_url).run();
      result.verified++;
      result.verifiedNews+=Number(newsWrite&&newsWrite.meta&&newsWrite.meta.changes||0);
      result.verifiedIntelligence+=Number(intelWrite&&intelWrite.meta&&intelWrite.meta.changes||0);
    }catch(error){
      const message=String(error&&error.message||error).slice(0,140);
      const editorialGuard=/Haber yayımlanamaz: doğrulanmış kaynak tarihi, lisanslı gerçek fotoğraf ve eksiksiz atıf gerekli/i.test(message);
      const status=editorialGuard||attempts>=3?'manual_review':'failed';
      await env.DB.prepare("UPDATE news_source_date_recovery SET status=?,attempts=?,attempted_at=?,last_error=? WHERE source_url=?")
        .bind(status,attempts,attemptedAt,message,row.source_url).run().catch(()=>{});
      result.failed++;
      result.errors.push({host:row.source_host,reason:message});
    }
  }
  return result;
}

export const NEWS_INTEL_FEEDS=FEEDS.map(({id,name,category,tier})=>({id,name,category,tier}));

/** 72 saatlik editoryal tazelik penceresini aşan keşif kayıtları kuyruktan
 * düşer. Kanıt (makale metni, kaynak, puan) silinmez; yalnız durum değişir.
 * Kaynak yayın zamanı varsa o, yoksa ilk görülme zamanı ölçüttür. */
export function isStaleNewsIntelligence(record={}, now=Date.now(), maxAgeHours=72){
  const sourceTime=Date.parse(String(record?.source_published_at||""));
  const firstSeen=Date.parse(String(record?.first_seen_at||""));
  const timestamp=Number.isFinite(sourceTime)?sourceTime:firstSeen;
  return Number.isFinite(timestamp) && timestamp<=now-maxAgeHours*60*60*1000;
}

export async function expireStaleNewsIntelligence(env,{now=Date.now(),maxAgeHours=72}={}){
  if(!env?.DB) return {intelligence:0};
  const nowIso=new Date(now).toISOString();
  const cutoff=new Date(now-maxAgeHours*60*60*1000).toISOString();
  const run=await env.DB.prepare(`
    UPDATE news_intelligence
    SET status='expired',updated_at=?
    WHERE status IN ('new','review')
      AND (
        (source_published_at IS NOT NULL AND trim(source_published_at)<>''
          AND julianday(source_published_at)<julianday(?))
        OR ((source_published_at IS NULL OR trim(source_published_at)='')
          AND julianday(first_seen_at)<julianday(?))
      )
  `).bind(nowIso,cutoff,cutoff).run().catch(()=>null);
  return {intelligence:Number(run?.meta?.changes||0)};
}

export async function runNewsIntelligence(env,{limit=8}={}){
  // No fallback or warning path exists in this scanner; feed/D1 failures
  // remain separately counted in errors.
  const result={ok:true,scanned:0,added:0,hot:0,fallbacks:0,warnings:[],errors:[],items:[]};
  if(!env.DB) return {...result,ok:false,error:'D1 not configured'};
  await ensureKaynakMasasiTables(env).catch(()=>{});
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS news_intelligence (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_url TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    excerpt TEXT DEFAULT '',
    category TEXT DEFAULT 'Gündem',
    source_name TEXT DEFAULT '',
    source_host TEXT DEFAULT '',
    source_tier TEXT DEFAULT 'discovery',
    score INTEGER DEFAULT 0,
    risk INTEGER DEFAULT 0,
    trend_signal INTEGER DEFAULT 0,
    commercial_signal INTEGER DEFAULT 0,
    status TEXT DEFAULT 'new',
    first_seen_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    source_published_at TEXT DEFAULT NULL,
    source_date_kind TEXT NOT NULL DEFAULT 'unknown',
    source_updated_at TEXT DEFAULT NULL,
    article_text TEXT DEFAULT '',
    article_canonical_url TEXT DEFAULT '',
    source_image_url TEXT DEFAULT '',
    source_image_alt TEXT DEFAULT '',
    source_image_license TEXT DEFAULT '',
    source_image_rights TEXT DEFAULT 'unknown',
    corroboration_count INTEGER DEFAULT 1,
    research_status TEXT DEFAULT 'pending',
    research_attempted_at TEXT DEFAULT ''
  )`).run();
  await ensurePublicationDateSchema(env);
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS news_intelligence_alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_url TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    category TEXT DEFAULT 'Gündem',
    source_name TEXT DEFAULT '',
    score INTEGER DEFAULT 0,
    risk INTEGER DEFAULT 0,
    status TEXT DEFAULT 'new',
    first_seen_at TEXT NOT NULL,
    acknowledged_at TEXT DEFAULT NULL
  )`).run();

  // Süresi geçmiş keşif kayıtları yeni taramayı ve editör kuyruğunu kirletmesin.
  const expiry=await expireStaleNewsIntelligence(env);
  result.expired=expiry.intelligence;

  let trendXml='';
  try{trendXml=await get('https://trends.google.com/trending/rss?geo=TR');}catch(e){result.errors.push('Google Trends: '+String(e.message||e).slice(0,120));}
  const trendItems=rssItems(trendXml);
  const trendMap=trendWords(trendItems);
  /* Ücretsiz Workers planında dış istek bütçesini korumak için her çağrıda
     yalnızca altı RSS kaynağı taranır. 15 dakikalık zaman dilimi kaynak grubunu
     döndürür; böylece tüm katalog üç turda kapsanır ve tek çağrı 50 dış isteğe
     yaklaşmaz. */
  const feedBatchSize=6;
  const feedBatchCount=Math.ceil(FEEDS.length/feedBatchSize);
  // Scheduled source scans run twice per hour (:10 and :40); rotate one
  // feed batch per half-hour so the full feed catalog is covered progressively.
  const feedBatch=Math.floor(Date.now()/1800000)%feedBatchCount;
  // Resmî kurum kaynakları her taramada taranır (güncel resmî haber akışı
  // iki saatlik rotasyonu beklemesin); rotasyon grubu ayrıca eklenir.
  const officialFeeds=FEEDS.filter(f=>f.tier==='official');
  const rotatedFeeds=FEEDS.slice(feedBatch*feedBatchSize,feedBatch*feedBatchSize+feedBatchSize);
  const activeFeeds=[...officialFeeds,...rotatedFeeds.filter(f=>!officialFeeds.includes(f))];
  /* Feed kataloğu Kaynak Masası'nda da kalıcı tutulur. */
  for(const feed of activeFeeds){
    await kaynakKaydet(env,{url:feed.url,publisher:feed.name,tier:feed.tier,category:feed.category,status:'active',notes:'BTMEDYA Haber İstihbarat Motoru kaynak kataloğu.'}).catch(()=>{});
  }
  const fetched=await Promise.all(activeFeeds.map(async feed=>{
    try{
      const xml=await get(feed.url);
      return {feed,items:feed.type==='html'?htmlFeedItems(xml,feed):feed.type==='sitemap'?sitemapItems(xml):rssItems(xml)};
    }
    catch(e){result.errors.push(feed.name+': '+String(e.message||e).slice(0,100));return {feed,items:[]};}
  }));
  const candidates=[];
  for(const {feed,items} of fetched){
    for(const item of items.slice(0,12)){
      result.scanned++;
      if(!item.undated&&!isRecentSourceItem(item,Date.now(),72)){result.staleSkipped=(result.staleSkipped||0)+1;continue;}
      const scoreValue=score(item,feed,trendMap);
      const risk=HASSAS.test(duz(item.title+' '+item.description))?1:0;
      const commercial=TICARI.test(duz(item.title+' '+item.description))?1:0;
      candidates.push({...item,feed,score:scoreValue,risk,commercial,trend:Math.min(18,scoreValue)});
    }
  }
  candidates.sort((a,b)=>b.score-a.score);
  const seen=new Set();
  // Bound D1 writes per invocation. The six-feed rotation still scans broadly,
  // while only the highest-ranked 12 candidates are persisted on each tick.
  const processCandidates=candidates.slice(0,12);
  for(const c of processCandidates){
    if(seen.has(c.link)) continue;
    seen.add(c.link);
    const now=new Date().toISOString();
    const isHot=c.score>=65 && !c.risk;
    try{
      const source = await kaynakKaydet(env,{
        url:c.link,publisher:c.feed.name,tier:c.feed.tier,category:c.feed.category,
        district:ilceBul(c.title+' '+c.description),title:c.title,text:c.description,score:c.score,
        status:'review'
      });
      const sourcePublishedAt=normalizeSourceDate(c.publishedDate||c.date);
      const sourceDateKind=sourcePublishedAt?'published':'unknown';
      const sourceUpdatedAt=normalizeSourceDate(c.updatedDate);
      await env.DB.prepare(`INSERT INTO news_intelligence
        (source_url,title,excerpt,category,source_name,source_host,source_tier,score,risk,trend_signal,commercial_signal,status,first_seen_at,updated_at,source_published_at,source_date_kind,source_updated_at,article_text,article_canonical_url,corroboration_count,research_status,research_attempted_at)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
        ON CONFLICT(source_url) DO UPDATE SET
          title=excluded.title,excerpt=excluded.excerpt,category=excluded.category,
          source_name=excluded.source_name,source_host=excluded.source_host,source_tier=excluded.source_tier,
          score=excluded.score,risk=excluded.risk,trend_signal=excluded.trend_signal,
          commercial_signal=excluded.commercial_signal,updated_at=excluded.updated_at,
          source_published_at=CASE WHEN excluded.source_date_kind='published' THEN excluded.source_published_at WHEN news_intelligence.source_date_kind='published' THEN news_intelligence.source_published_at ELSE NULL END,
          source_date_kind=CASE WHEN excluded.source_date_kind='published' THEN 'published' WHEN news_intelligence.source_date_kind='published' THEN 'published' ELSE excluded.source_date_kind END,
          source_updated_at=COALESCE(excluded.source_updated_at,news_intelligence.source_updated_at),
          article_text=CASE WHEN length(trim(COALESCE(news_intelligence.article_text,'')))>=600 THEN news_intelligence.article_text ELSE COALESCE(NULLIF(excluded.article_text,''),news_intelligence.article_text) END,
          article_canonical_url=CASE WHEN COALESCE(excluded.article_canonical_url,'')<>'' THEN excluded.article_canonical_url ELSE news_intelligence.article_canonical_url END,
          research_status=CASE WHEN length(trim(COALESCE(news_intelligence.article_text,'')))>=600 THEN news_intelligence.research_status ELSE 'pending' END,
          research_attempted_at=CASE WHEN length(trim(COALESCE(news_intelligence.article_text,'')))>=600 THEN news_intelligence.research_attempted_at ELSE '' END`)
        .bind(c.link,safeText(c.title,240),safeText(c.description,1800),c.feed.category,c.feed.name,host(c.link),c.feed.tier,c.score,c.risk,c.trend,c.commercial,'new',now,now,sourcePublishedAt,sourceDateKind,sourceUpdatedAt,'',c.link,1,'pending','').run();
      if(source?.id){
        await kaynakBagla(env,{sourceId:source.id,entityType:'news-intelligence',entityId:String(c.link),role:'discovery'}).catch(()=>{});
      }
      if(isHot){
        result.hot++;
        await env.DB.prepare(`INSERT INTO news_intelligence_alerts
          (source_url,title,category,source_name,score,risk,status,first_seen_at)
          VALUES(?,?,?,?,?,?,?,?)
          ON CONFLICT(source_url) DO UPDATE SET
            title=excluded.title,category=excluded.category,source_name=excluded.source_name,
            score=excluded.score,risk=excluded.risk
          WHERE news_intelligence_alerts.status='new'`)
          .bind(c.link,safeText(c.title,240),c.feed.category,c.feed.name,c.score,c.risk,'new',now).run().catch(()=>{});
      }
      if(result.items.length<limit) result.items.push({title:c.title,source:c.link,sourceName:c.feed.name,category:c.feed.category,score:c.score,risk:c.risk,competitor:c.feed.tier==='competitor',trend:c.trend,commercial:c.commercial});
      result.added++;
    }catch(e){result.errors.push('D1: '+String(e.message||e).slice(0,120));}
  }
  if(env.KV) await env.KV.put('news-intelligence:last',JSON.stringify({
    at:new Date().toISOString(),scanned:result.scanned,added:result.added,hot:result.hot,
    fallbacks:result.fallbacks,warnings:result.warnings.length,errors:result.errors.length,expired:result.expired||0
  }),{expirationTtl:86400}).catch(()=>{});
  // Revenue signal: yalnız editoryal keşif için, satış mesajını haber metnine
  // karıştırmadan ticari niyetli konuları ayrıca işaretle.
  if(env.KV){
    const revenue=result.items.filter(x=>x.commercial && !x.risk).slice(0,8);
    await env.KV.put('news-intelligence:revenue-opportunities',JSON.stringify({
      at:new Date().toISOString(),items:revenue.map(x=>({
        title:x.title,category:x.category,source:x.source,score:x.score
      }))
    }),{expirationTtl:86400}).catch(()=>{});
  }
  return result;
}

function scoreItem(item,feed,trendMap){ return score(item,feed,trendMap); }

export async function newsIntelligenceStatus(env){
  if(!env.DB) return {enabled:false,items:[]};
  if(env.KV){
    const cached=await env.KV.get(NEWS_INTEL_STATUS_CACHE_KEY,'json').catch(()=>null);
    if(cached&&cached.value&&Number(cached.cachedAt)>Date.now()-5*60*1000) return cached.value;
  }
  const last=env.KV?await env.KV.get('news-intelligence:last').catch(()=>null):null;
  const lastObj=last?JSON.parse(last):null;
  const rows=(await env.DB.prepare(`SELECT id,title,excerpt,category,source_name,source_host,source_tier,score,risk,trend_signal,commercial_signal,status,first_seen_at,updated_at
    FROM news_intelligence WHERE status IN ('new','review') ORDER BY CASE WHEN status='review' THEN 0 ELSE 1 END,score DESC,updated_at DESC LIMIT 50`).all().catch(()=>({results:[]}))).results||[];
  const alerts=(await env.DB.prepare(`SELECT id,title,category,source_name,score,risk,status,first_seen_at,acknowledged_at
    FROM news_intelligence_alerts WHERE status='new' ORDER BY score DESC,first_seen_at DESC LIMIT 24`).all().catch(()=>({results:[]}))).results||[];
  const categoryRows=(await env.DB.prepare(`SELECT category,COUNT(*) AS total,SUM(CASE WHEN score>=65 AND risk=0 THEN 1 ELSE 0 END) AS hot,SUM(CASE WHEN risk=1 THEN 1 ELSE 0 END) AS risk
    FROM news_intelligence WHERE updated_at >= datetime('now','-24 hours') GROUP BY category ORDER BY total DESC`).all().catch(()=>({results:[]}))).results||[];
  const sourceRows=(await env.DB.prepare(`SELECT source_name,source_tier,COUNT(*) AS total,MAX(updated_at) AS last_seen
    FROM news_intelligence WHERE updated_at >= datetime('now','-24 hours') GROUP BY source_name,source_tier ORDER BY last_seen DESC LIMIT 30`).all().catch(()=>({results:[]}))).results||[];
  const revenue=env.KV?await env.KV.get('news-intelligence:revenue-opportunities').catch(()=>null):null;
  const payload={
    enabled:true,
    heartbeat:{alive:true,lastScan:lastObj?.at||null,nextScan:lastObj?.at?new Date(new Date(lastObj.at).getTime()+30*60000).toISOString():null},
    last:lastObj,
    items:rows,
    alerts,
    categoryMatrix:categoryRows,
    sourceHealth:sourceRows,
    revenueOpportunities:revenue?JSON.parse(revenue):[]
  };
  if(env.KV) await env.KV.put(NEWS_INTEL_STATUS_CACHE_KEY,JSON.stringify({cachedAt:Date.now(),value:payload}),{expirationTtl:300}).catch(()=>{});
  return payload;
}
