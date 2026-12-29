import { KATEGORILER as SITE_KATEGORILERI } from "./kategori-sistemi.js";

const CATEGORY_LABELS = new Map(SITE_KATEGORILERI.map(item => [item.anahtar, item.ad]));
const DAY_MS = 24 * 60 * 60 * 1000;

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  })[char]);
}

function safeCover(value) {
  const url=String(value||"").trim();
  if(!url || !url.startsWith("/") || url.startsWith("//")) return "";
  if(/^\/assets\/(?:kategori-kapak|paylasim)\//i.test(url)) return "";
  if(!/^\/(?:pub|assets)\//i.test(url)) return "";
  return url;
}

function dateLabel(value) {
  const date=new Date(value);
  return Number.isFinite(date.getTime())
    ? date.toLocaleDateString("tr-TR",{day:"numeric",month:"long",year:"numeric"})
    : "";
}

function categoryLabel(item) {
  const key=String(item.kategori_anahtari||"");
  return CATEGORY_LABELS.get(key)||String(item.category||"Haber");
}

function cardImage(item,label) {
  const cover=safeCover(item.cover_card_url);
  if(cover){
    return '<img src="'+escapeHtml(cover)+'" alt="'+escapeHtml(item.title)+'" loading="lazy" decoding="async" width="600" height="450">';
  }
  const title=String(item.title||"BTMEDYA Haber").slice(0,90);
  return '<div class="hm-kapak-yedegi" role="img" aria-label="'+escapeHtml("BTMEDYA özgün editoryal grafik: "+title)+'" style="box-sizing:border-box;display:flex;flex-direction:column;justify-content:flex-end;gap:6px;width:100%;height:100%;min-height:150px;padding:18px;overflow:hidden;color:#fff;background:linear-gradient(135deg,#101d2b 0%,#263f55 58%,#111827 100%)"><span style="font:700 9px Arial,sans-serif;letter-spacing:.12em;color:#9fdff0">BTMEDYA / '+escapeHtml(label.toLocaleUpperCase("tr-TR"))+'</span><b style="font:800 clamp(15px,2vw,25px)/1.08 Arial,sans-serif">'+escapeHtml(title)+'</b><small style="font:700 8px Arial,sans-serif;letter-spacing:.1em;color:#ffcf54">ÖZGÜN EDİTORYAL GRAFİK</small></div>';
}

function card(item) {
  const title=escapeHtml(item.title);
  const excerpt=escapeHtml(item.excerpt||"");
  const label=categoryLabel(item);
  const slug=encodeURIComponent(String(item.slug||""));
  const published=String(item.published_at||"");
  const date=dateLabel(published);
  const image=cardImage(item,label);
  const hasStorySpecificCover=Boolean(safeCover(item.cover_card_url));
  const kind=String(item.kapak_turu||"");
  const imageLabel=kind==="gercek"?"Gerçek çekim":kind==="arsiv"?"Arşiv fotoğrafı":kind==="grafik"?"BTMEDYA grafik":kind==="harita"?"Harita":kind==="ai"?"Yapay zekâ üretimi":hasStorySpecificCover?"Temsili görsel":"BTMEDYA özgün editoryal grafik";
  return '<article class="hm-kat-sunucu-kart"><a class="hm-kart" data-kat="'+escapeHtml(item.kategori_anahtari||"gundem")+'" href="/haberler/'+slug+'"><figure>'+image+'<span class="hm-kaynak">'+imageLabel+'</span></figure><span class="hm-ust-bilgi"><span class="hm-kat">'+escapeHtml(label)+'</span><time class="hm-zaman" datetime="'+escapeHtml(published)+'">'+escapeHtml(date)+'</time></span><h3>'+title+'</h3><p class="hm-kat-spot">'+excerpt+'</p></a></article>';
}

function timelineItem(item) {
  const label=categoryLabel(item);
  const published=String(item.published_at||"");
  const slug=encodeURIComponent(String(item.slug||""));
  return '<li><a href="/haberler/'+slug+'"><time datetime="'+escapeHtml(published)+'">'+escapeHtml(dateLabel(published))+'</time><span>'+escapeHtml(label)+'</span><strong>'+escapeHtml(item.title)+'</strong></a></li>';
}

export function renderNewsCenterFeed(items, {now=Date.now(), limit=12}={}) {
  const current=(Array.isArray(items)?items:[])
    .filter(item=>{
      if(!item||!item.slug||!item.title||item.status&&item.status!=="published") return false;
      const stamp=Date.parse(String(item.published_at||""));
      return Number.isFinite(stamp)&&stamp<=now+5*60*1000&&now-stamp<=14*DAY_MS;
    })
    .sort((a,b)=>(Date.parse(b.published_at)||0)-(Date.parse(a.published_at)||0))
    .slice(0,Math.max(1,Math.min(30,Number(limit)||12)));
  return {
    count:current.length,
    cardsHtml:current.length?current.map(card).join(""):'<p class="hm-yedek">Son 14 gün içinde yayımlanmış haber bulunmuyor.</p>',
    timelineHtml:current.length?current.slice(0,10).map(timelineItem).join(""):'<li class="hm-yedek">Güncel haber bulunmuyor.</li>'
  };
}
