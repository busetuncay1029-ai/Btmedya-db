import { newsFreshness } from "./news-quality.js";

function homepageFreshData(data,now=Date.now()){
  const news=(Array.isArray(data?.news)?data.news:[]).filter(item=>newsFreshness(item,{now,maxAgeHours:48}).ok);
  const stories=(Array.isArray(data?.stories)?data.stories:[]).filter(item=>newsFreshness(item,{now,maxAgeHours:48}).ok);
  const radar=(Array.isArray(data?.radar)?data.radar:[]).filter(item=>newsFreshness({source_published_at:item.source_published_at},{now,maxAgeHours:168}).ok);
  return {news,stories,radar};
}

function escHtml(value){
  return String(value??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
}
export function formatHomepageDate(value){
  const raw=String(value||"").trim();
  const date=new Date(raw);
  if(!raw||Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("tr-TR",{day:"numeric",month:"long",year:"numeric",timeZone:"Europe/Istanbul"}).format(date);
}
/* Kare kart görseli, yalnız medya envanterinde bu haber için bulunan -foto.webp dosyasından seçilir. */
function homeImage(item,kapaklar){
  const url=String(item?.cover_url||"").trim();
  const slug=String(item?.slug||"").toLowerCase();
  const path=url.replace(/^https?:\/\/btmedya\.com\.tr/i,"").split(/[?#]/)[0];
  const file=path.match(/^\/assets\/haber-kapak\/([a-z0-9-]+)\.(webp|svg|png|jpe?g|avif)$/i);
  const fileSlug=file?.[1].toLowerCase()||"";
  const year=String(item?.published_at||item?.original_date||"").slice(0,4);
  const sameStoryFile=Boolean(file&&slug&&(fileSlug===slug||fileSlug===slug+"-foto"||(year&&fileSlug===slug+"-"+year)));
  const wrongStory=Boolean(file&&slug&&!sameStoryFile);
  const placeholder=/^\/assets\/(?:kategori-kapak|paylasim)\//i.test(path);
  const repeated=Boolean(kapaklar?.tekrarSlugs?.has(item?.slug));
  const ownExt=kapaklar?.assetExtensions?.get(slug)||(kapaklar?.assetSlugs?.has(slug)?"webp":"");
  let resolved=url;
  if(!url||wrongStory||placeholder||repeated){
    resolved=slug&&kapaklar?.has(slug)&&ownExt
      ? "/assets/haber-kapak/"+encodeURIComponent(slug)+"."+ownExt
      : "";
  }
  if(!resolved||!/^\/|^https:\/\//i.test(resolved)) return "";
  const resolvedPath=resolved.replace(/^https?:\/\/btmedya\.com\.tr/i,"").split(/[?#]/)[0];
  const resolvedFile=resolvedPath.match(/^\/assets\/haber-kapak\/([a-z0-9-]+)\.(webp|svg|png|jpe?g|avif)$/i);
  if(resolvedFile){
    const resolvedSlug=resolvedFile[1].toLowerCase();
    const belongsToStory=resolvedSlug===slug||resolvedSlug===slug+"-foto"||(year&&resolvedSlug===slug+"-"+year);
    if(!belongsToStory) return "";
    if(resolvedSlug===slug+"-foto") return resolved;
    if(kapaklar?.cardSlugs?.has(slug)){
      return "/assets/haber-kapak/"+encodeURIComponent(slug)+"-foto.webp";
    }
    return "";
  }
  return resolved;
}
function imageLabel(item){
  const note=String(item?.archive_note||"");
  if(/özgün (?:editoryal )?grafik|vektörel grafik/i.test(note)) return "BTMEDYA ÖZGÜN GRAFİK";
  if(/TEMSİLİ FOTOĞRAF|TEMSİLİ GÖRSEL/i.test(note)) return "TEMSİLİ GÖRSEL";
  if(/ARŞİV FOTOĞRAFI/i.test(note)) return "ARŞİV FOTOĞRAFI";
  if(/GERÇEK ÇEKİM|SAHA FOTOĞRAFI/i.test(note)) return "GERÇEK ÇEKİM";
  return "HABER";
}
export function renderHomepageNewsCard(item,index=0,kapaklar){
  const slug=String(item?.slug||"");
  const title=String(item?.title||"");
  if(!slug||!title) return "";
  const href="/haberler/"+encodeURIComponent(slug);
  const cover=homeImage(item,kapaklar);
  const date=formatHomepageDate(item.original_date)||formatHomepageDate(item.published_at)||formatHomepageDate(item.updated_at);
  const category=String(item.category||"Haber");
  const excerpt=String(item.excerpt||"").replace(/\s+/g," ").trim().slice(0,190);
  const image=cover
    ? '<img src="'+escHtml(cover)+'" alt="'+escHtml(title)+'" width="1200" height="675" loading="'+(index===0?"eager":"lazy")+'" decoding="async">'
    : '<div class="news-archive-mark bt-editorial-cover" role="img" aria-label="'+escHtml("BTMEDYA özgün editoryal grafik: "+title)+'"><span>BTMEDYA / '+escHtml(category.toLocaleUpperCase("tr-TR"))+'</span><b>'+escHtml(title)+'</b><small>ÖZGÜN EDİTORYAL GRAFİK</small></div>';
  const badge=cover?'<span class="news-kaynak">'+escHtml(imageLabel(item))+'</span>':'';
  return '<article class="news-card'+(index===0?' featured':'')+'"><a href="'+href+'" aria-label="'+escHtml(title)+'"><div class="news-media">'+image+badge+'</div></a><div class="news-body"><small>'+escHtml(category)+(date?' · '+escHtml(date):'')+'</small><h3><a href="'+href+'">'+escHtml(title)+'</a></h3><p>'+escHtml(excerpt)+'</p><a class="news-open" href="'+href+'">HABERİ AÇ ↗</a></div></article>';
}
export function renderHomepageStoryCards(items=[],kapaklar){
  const list=(Array.isArray(items)?items:[]).filter(x=>x&&x.slug&&x.title).slice(0,2);
  if(!list.length) return '<article class="story-card story-card-main"><div class="story-card-copy"><small>BTMEDYA / HABER MERKEZİ</small><h3>Yeni haberler hazırlanıyor.</h3><p>Doğrulanmış yayınlar bu alanda otomatik gösterilir.</p><a href="/haberler/">Haber merkezini aç ↗</a></div></article>';
  return list.map((item,index)=>{
    const href="/haberler/"+encodeURIComponent(item.slug);
    const cover=homeImage(item,kapaklar);
    const date=formatHomepageDate(item.original_date)||formatHomepageDate(item.published_at)||formatHomepageDate(item.updated_at);
    const image=cover?'<img src="'+escHtml(cover)+'" alt="'+escHtml(item.title)+'" width="1200" height="675" loading="lazy" decoding="async">':'<div class="story-card-media-fallback bt-editorial-cover" role="img" aria-label="'+escHtml("BTMEDYA özgün editoryal grafik: "+item.title)+'"><span>BTMEDYA / '+escHtml(String(item.category||"HABER").toLocaleUpperCase("tr-TR"))+'</span><b>'+escHtml(item.title)+'</b><small>ÖZGÜN EDİTORYAL GRAFİK</small></div>';
    return '<article class="story-card '+(index===0?'story-card-main':'story-card-side')+'">'+image+'<div class="story-card-copy"><small>'+escHtml(item.category||"HABER")+(date?' · '+escHtml(date):'')+'</small><h3>'+escHtml(item.title)+'</h3><p>'+escHtml(String(item.excerpt||"").replace(/\s+/g," ").slice(0,150))+'</p><a href="'+href+'">Haberi aç ↗</a></div></article>';
  }).join("");
}
export function renderHomepageRadarCards(items=[]){
  const list=(Array.isArray(items)?items:[]).filter(x=>x&&x.title&&x.source_url).slice(0,6);
  if(!list.length) return '<div class="city-radar-empty">Son 7 gün içinde tarihi doğrulanmış resmî kaynak kaydı bulunamadı. Yeni kayıtlar doğrulandıkça burada görünecek.</div>';
  return list.map(item=>{
    const date=formatHomepageDate(item.source_published_at);
    const source=String(item.source_name||item.source_host||"Resmî kaynak");
    return '<a class="city-radar-card" href="'+escHtml(item.source_url)+'" target="_blank" rel="noopener nofollow"><small>'+escHtml(item.category||"RESMÎ KAYNAK")+(date?' · '+escHtml(date):'')+'</small><h3>'+escHtml(item.title)+'</h3><p>'+escHtml(String(item.excerpt||"").replace(/\s+/g," ").slice(0,200))+'</p><span>'+escHtml(source.toLocaleUpperCase("tr-TR"))+' KAYNAĞI ↗</span></a>';
  }).join("");
}
const HOMEPAGE_HOT_KEY="homepage:live:v1:hot";
const HOMEPAGE_STALE_KEY="homepage:live:v1:last-good";
export async function buildHomepageContent(env,kapaklar){
  let stale=null;
  if(env?.KV){
    try{
      const hot=await env.KV.get(HOMEPAGE_HOT_KEY,"json");
      if(hot&&Array.isArray(hot.news)) return homepageFreshData(hot);
      stale=await env.KV.get(HOMEPAGE_STALE_KEY,"json");
    }catch(error){
      console.warn("[homepage-live-content] KV cache read failed:",error?.message||error);
    }
  }
  if(!env?.DB) return homepageFreshData(stale||{news:[],stories:[],radar:[]});
  try{
    const radarSince=new Date(Date.now()-7*86400000).toISOString().slice(0,10);
    const radarUntil=new Date().toISOString();
    const [newsResult,radarResult]=await Promise.all([
      env.DB.prepare("SELECT slug,title,excerpt,category,author,cover_url,published_at,original_date,updated_at,archive_note,video_url FROM news WHERE status='published' AND slug<>'' ORDER BY COALESCE(published_at,updated_at) DESC LIMIT 9").all(),
      env.DB.prepare("SELECT title,excerpt,category,source_name,source_host,source_url,source_published_at FROM news_intelligence WHERE status='new' AND risk=0 AND source_tier='official' AND source_url LIKE 'https://%' AND source_published_at IS NOT NULL AND source_published_at>=? AND source_published_at<=? ORDER BY source_published_at DESC,score DESC LIMIT 6").bind(radarSince,radarUntil).all()
    ]);
    const news=(newsResult?.results||[]).filter(x=>x.slug&&x.title&&newsFreshness(x,{now:Date.now(),maxAgeHours:48}).ok);
    const radar=(radarResult?.results||[]).filter(x=>x.title&&x.source_url&&x.source_published_at&&newsFreshness({source_published_at:x.source_published_at},{now:Date.now(),maxAgeHours:168}).ok);
    const stories=[];
    for(const item of news){
      if(stories.length<2 && !stories.some(x=>String(x.category||"")===String(item.category||""))) stories.push(item);
    }
    for(const item of news){
      if(stories.length<2&&!stories.includes(item)) stories.push(item);
    }
    const data={news,stories,radar};
    if(env.KV){
      const value=JSON.stringify(data);
      const writes=[env.KV.put(HOMEPAGE_HOT_KEY,value,{expirationTtl:300}).catch(()=>{})];
      // Avoid spending a write on an unchanged last-good payload. The stale value
      // was already read above on this cache miss, so the comparison adds no KV read.
      if(news.length && (!stale || JSON.stringify(homepageFreshData(stale))!==value)){
        writes.push(env.KV.put(HOMEPAGE_STALE_KEY,value,{expirationTtl:21600}).catch(()=>{}));
      }
      await Promise.all(writes);
    }
    return data;
  }catch(error){
    if(stale){
      console.warn("[homepage-live-content] D1 unavailable; serving last-good homepage data:",error?.message||error);
      return homepageFreshData(stale);
    }
    throw error;
  }
}
export function renderHomepageUnavailableContent(){
  return {
    news:'<article class="news-card news-empty-category"><div class="news-body"><small>BTMEDYA / HABER MERKEZİ</small><h3>Canlı haber akışı geçici olarak alınamıyor.</h3><p>Güncelliği doğrulanamayan eski haberler bu alanda gösterilmiyor.</p><a class="news-open" href="/haberler/">HABER MERKEZİ ↗</a></div></article>',
    stories:'<article class="story-card story-card-main"><div class="story-card-copy"><small>BTMEDYA / CANLI YAYIN</small><h3>Güncel haber verisi bekleniyor.</h3><p>Doğrulanmış yayın verisi yeniden erişilebilir olduğunda bu alan otomatik yenilenecek.</p><a href="/haberler/">Haber merkezini aç ↗</a></div></article>',
    radar:'<div class="city-radar-empty">Canlı resmî kaynak akışı geçici olarak alınamıyor. Eski kurum kayıtları güncelmiş gibi gösterilmiyor.</div>'
  };
}
export async function renderLiveHomepage(response,env,kapaklar){
  let data;
  try{
    data=await buildHomepageContent(env,kapaklar);
  }catch(error){
    console.error("[homepage-live-content] live data unavailable; suppressing stale static cards:",error?.message||error);
    data=null;
  }
  const fallback=data?null:renderHomepageUnavailableContent();
  try{
    return new HTMLRewriter()
      .on("#newsGrid",{element(element){
        const html=data
          ? (data.news.length?data.news.map((item,index)=>renderHomepageNewsCard(item,index,kapaklar)).join(""):'<article class="news-card news-empty-category"><div class="news-body"><small>BTMEDYA / HABER MERKEZİ</small><h3>Yeni doğrulanmış haberler hazırlanıyor.</h3><p>Bu alan yalnızca yayımlanmış haberleri gösterir.</p><a class="news-open" href="/haberler/">HABER MERKEZİ ↗</a></div></article>')
          : fallback.news;
        element.setInnerContent(html,{html:true});element.setAttribute("aria-busy","false");
      }})
      .on("#storyCards",{element(element){element.setInnerContent(data?renderHomepageStoryCards(data.stories,kapaklar):fallback.stories,{html:true});}})
      .on("#cityRadarGrid",{element(element){element.setInnerContent(data?renderHomepageRadarCards(data.radar):fallback.radar,{html:true});}})
      .transform(response);
  }catch(error){
    console.error("[homepage-live-content] HTML transform failed:",error?.message||error);
    return response;
  }
}
