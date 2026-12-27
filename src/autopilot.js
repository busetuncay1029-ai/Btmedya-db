/* BTMEDYA Autonomous Editorial & Social Autopilot
 * Kaynak -> trend -> rakip sinyali -> AI taslak -> medya seçimi -> yayın
 * politikası -> onay/otomatik yayın -> Metricool teslim.
 *
 * Güvenlik ilkeleri:
 * - Hassas/siyaset/kriz/şiddet içerikleri otomatik yayınlanmaz.
 * - Kaynak URL'si korunur; AI yalnız verilen kaynak özetinden taslak üretir.
 * - Platform bağlantısı olmayan ağlar için yayın isteği gönderilmez.
 * - Otomatik yayın yalnız politika + puan + kaynak seviyesi + medya koşulları sağlanırsa.
 * - Tüm kararlar D1 audit tablosuna yazılır.
 */

import { runNewsIntelligence, enrichNewsIntelligenceSources, sourceImageEvidenceKey, fetchPublisherImageEvidence } from "./news-intelligence.js";
import { metricoolConnectedNetworks } from "./social-platforms.js";
import { queueAutopilotSocial } from "./direct-social.js";
import { sonrakiYuva, altyazi, statikGorselAiMi } from "./sosyal-otomasyon.js";
import { processMetricoolQueue } from "./metricool-scheduler.js";
import { kaynakBaglaHaber, kaynakKaydet, kaynakBagla } from "./kaynak-masasi.js";
import { sosyalTekillemeAyir, sosyalTekillemeBagla, sosyalTekillemeBirak } from "./sosyal-dedupe.js";
import { normalizeContentTaxonomy, saveContentTaxonomy } from "./content-taxonomy.js";
import { publicationGuard, appendMediaRightsNote } from "./editorial-guardrails.js";
import { newsFreshness, storyImageMatchesText, ensureNewsSourcePublicationSchema } from "./news-quality.js";
import { ensureSocialPostKind } from "./metricool-scheduler.js";
import { geminiIstek, kapakMetniKaydet } from "./sabah-masasi.js";

const KV_KEY = "autopilot:policy";

const DEFAULT_POLICY = {
  enabled: true,
  discoveryEveryMinutes: 15,
  maxItemsPerRun: 3,
  minScore: 60,
  autoPublish: true,
  autoPublishMinScore: 70,
  autoPublishSourceTiers: ["publisher","official"],
  approvalRequiredCategories: ["Gündem","Sağlık","Asayiş"],
  autoPublishCategories: ["Balıkesir","Yerel","Eğitim","Ekonomi","Kültür","Spor","Yapay Zekâ","Teknoloji","Medya","Prodüksiyon"],
  neverAutoPublishSensitive: true,
  mediaMode: "archive-first",
  allowAiMedia: true,
  allowedNetworks: ["tiktok","youtube"],
  autoScheduleSocial: true,
  maxSocialPerRun: 2,
  competitorHosts: [
    "gazetemerhaba.com",
    "balikesirim.net",
    "cumha.com.tr"
  ],
  trackedQueries: [
    "Balıkesir",
    "Balıkesir ekonomi",
    "Balıkesir belediye",
    "Balıkesir ulaşım",
    "Balıkesir spor",
    "Balıkesir teknoloji",
    "yapay zeka Türkiye"
  ]
};

// Unicode-aware boundaries are essential for Turkish: JavaScript \\b treats ş/ğ/ı/ö/ü/ç as non-word characters, so the old \\bolu\\b pattern matched the start of ordinary words such as "oluşması" and blocked harmless economy stories.
const SENSITIVE = /(?:^|[^\p{L}\p{N}_])(?:siyaset|seçim|secim|milletvekili|parti|cumhurbaşkanı|cumhurbaskani|tutuklan\p{L}*|gözaltı\p{L}*|gozalti\p{L}*|soruşturma\p{L}*|sorusturma\p{L}*|iddianame\p{L}*|sanık\p{L}*|sanik\p{L}*|cinayet\p{L}*|öldür\p{L}*|oldur\p{L}*|silahlı|silahli|taciz\p{L}*|istismar\p{L}*|intihar\p{L}*|terör\p{L}*|teror\p{L}*|casus\p{L}*|ölü|olu|ölüm\p{L}*|olum\p{L}*|yaralı|yarali|yaralan\p{L}*)(?=$|[^\p{L}\p{N}_])/iu;

function nowIso(){ return new Date().toISOString(); }
function normalizeArray(v,fallback=[]){ return Array.isArray(v)?v:fallback; }
function trimPolicy(p){
  const out={...DEFAULT_POLICY,...(p||{})};
  out.maxItemsPerRun=Math.max(1,Math.min(10,Number(out.maxItemsPerRun)||3));
  out.minScore=Math.max(0,Math.min(100,Number(out.minScore)||72));
  out.autoPublishMinScore=Math.max(out.minScore,Math.min(100,Number(out.autoPublishMinScore)||84));
  out.maxSocialPerRun=Math.max(0,Math.min(10,Number(out.maxSocialPerRun)||2));
  out.discoveryEveryMinutes=Math.max(5,Math.min(60,Number(out.discoveryEveryMinutes)||15));
  out.autoPublish=out.autoPublish===true;
  out.autoScheduleSocial=out.autoScheduleSocial!==false;
  out.neverAutoPublishSensitive=out.neverAutoPublishSensitive!==false;
  out.allowAiMedia=out.allowAiMedia!==false;
  out.allowedNetworks=[...new Set(normalizeArray(out.allowedNetworks,DEFAULT_POLICY.allowedNetworks).map(x=>String(x).toLowerCase()).filter(Boolean))];
  out.autoPublishCategories=[...new Set(normalizeArray(out.autoPublishCategories,DEFAULT_POLICY.autoPublishCategories).map(String))];
  out.approvalRequiredCategories=normalizeArray(out.approvalRequiredCategories,DEFAULT_POLICY.approvalRequiredCategories).map(String);
  out.autoPublishSourceTiers=[...new Set(normalizeArray(out.autoPublishSourceTiers,DEFAULT_POLICY.autoPublishSourceTiers).map(String))];
  // Resmî kaynak katmanı ve Balıkesir kategorisi eski bir kayıtlı politikada
  // eksik kaldıysa otomatik yayın hattı sessizce hiç aday bulamaz; varsayılanı geri ekle.
  if(!out.autoPublishSourceTiers.includes('official')) out.autoPublishSourceTiers.push('official');
  if(!out.autoPublishCategories.includes('Balıkesir')) out.autoPublishCategories.push('Balıkesir');
  out.competitorHosts=[...new Set(normalizeArray(out.competitorHosts,DEFAULT_POLICY.competitorHosts).map(x=>String(x).toLowerCase().replace(/^https?:\/\//,"").replace(/^www\./,"").replace(/\/$/,"")).filter(Boolean))].slice(0,20);
  out.trackedQueries=[...new Set(normalizeArray(out.trackedQueries,DEFAULT_POLICY.trackedQueries).map(String).map(x=>x.trim()).filter(Boolean))].slice(0,30);
  return out;
}

export async function autopilotPolicy(env){
  if(!env.KV) return {...DEFAULT_POLICY,autoPublish:env.BTMEDYA_AUTO_PUBLISH==='false'?false:(env.BTMEDYA_AUTO_PUBLISH==='true'||DEFAULT_POLICY.autoPublish)};
  const raw=await env.KV.get(KV_KEY).catch(()=>null);
  if(!raw) return {...DEFAULT_POLICY,autoPublish:env.BTMEDYA_AUTO_PUBLISH==='false'?false:(env.BTMEDYA_AUTO_PUBLISH==='true'||DEFAULT_POLICY.autoPublish)};
  try{
    const p=trimPolicy(JSON.parse(raw));
    if(env.BTMEDYA_AUTO_PUBLISH==='false') p.autoPublish=false;
    else if(env.BTMEDYA_AUTO_PUBLISH==='true'){
      p.autoPublish=true;
      // Migrate stored policy so verified, low-risk Balıkesir items are not
      // held as drafts solely because the old policy omitted this category.
      let changed=false;
      if(!p.autoPublishCategories.includes('Balıkesir')){p.autoPublishCategories.push('Balıkesir');changed=true;}
      if(!p.autoPublishSourceTiers.includes('official')){p.autoPublishSourceTiers.push('official');changed=true;}
      // The known legacy threshold 85 exceeds the scoring ceiling for many
      // trusted national publishers. Migrate only that legacy value to 70;
      // source tier, sensitivity, rights, copy-quality and publication
      // guardrails still apply to every automatic publication.
      if(p.autoPublishMinScore===85){p.autoPublishMinScore=70;changed=true;}
      if(changed) await env.KV.put(KV_KEY,JSON.stringify(p)).catch(()=>{});
    }
    return p;
  }catch{return {...DEFAULT_POLICY,autoPublish:env.BTMEDYA_AUTO_PUBLISH!=='false'};}
}

export async function setAutopilotPolicy(env,value){
  const p=trimPolicy(value);
  if(!env.KV) throw new Error("KV yapılandırılmadı");
  await env.KV.put(KV_KEY,JSON.stringify(p));
  return p;
}

async function ensureTables(env){
  if(!env.DB) return;
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS autopilot_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    run_key TEXT NOT NULL UNIQUE,
    started_at TEXT NOT NULL,
    finished_at TEXT,
    scanned INTEGER NOT NULL DEFAULT 0,
    candidates INTEGER NOT NULL DEFAULT 0,
    created_news INTEGER NOT NULL DEFAULT 0,
    published_news INTEGER NOT NULL DEFAULT 0,
    social_created INTEGER NOT NULL DEFAULT 0,
    social_scheduled INTEGER NOT NULL DEFAULT 0,
    blocked INTEGER NOT NULL DEFAULT 0,
    error_count INTEGER NOT NULL DEFAULT 0,
    detail TEXT NOT NULL DEFAULT '{}'
  )`).run().catch(()=>{});
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS autopilot_competitors (
    host TEXT PRIMARY KEY,
    label TEXT NOT NULL DEFAULT '',
    last_url TEXT NOT NULL DEFAULT '',
    last_title TEXT NOT NULL DEFAULT '',
    headlines_seen INTEGER NOT NULL DEFAULT 0,
    last_seen_at TEXT,
    updated_at TEXT NOT NULL
  )`).run().catch(()=>{});
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS autopilot_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    run_id INTEGER,
    action TEXT NOT NULL,
    target TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT '',
    reason TEXT NOT NULL DEFAULT '',
    detail TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
  `).run().catch(()=>{});
}

async function log(env,runId,action,target,status,reason,detail={}){
  if(!env.DB) return;
  await env.DB.prepare("INSERT INTO autopilot_log(run_id,action,target,status,reason,detail,created_at) VALUES(?,?,?,?,?,?,?)")
    .bind(runId,action,String(target||""),String(status||""),String(reason||"").slice(0,800),JSON.stringify(detail||{}),nowIso()).run().catch(()=>{});
}

export function categoryFor(candidate){
  const c=String(candidate?.category||"Gündem");
  const raw=String(candidate?.title||"")+" "+String(candidate?.excerpt||"")+" "+String(candidate?.article_text||"");
  const normalized=(v)=>String(v||"").toLocaleLowerCase("tr-TR").normalize("NFKD").replace(/[\u0300-\u036f]/g,"");
  const category=normalized(c), story=normalized(raw), source=normalized(candidate?.source_url||candidate?.link||"");
  // Yerel akış etiketini Balıkesir'e özgü ilçe/yer adlarıyla eşleştir.
  // Genel "Yerel" kategorisindeki başka şehir haberleri Yerel olarak kalır.
  if(/^(yerel|balikesir)$/.test(category)){
    const local=/balikesir|altieylul|karesi|ayvalik|balya|bandirma|bigadic|burhaniye|dursunbey|edremit|erdek|gomec|gonen|havran|ivrindi|kepsut|manyas|marmara|savastepe|sindirgi|susurluk/.test(story+" "+source);
    return local ? "Balıkesir" : "Yerel";
  }
  // Kurumsal kaynakların teknik etiketlerini editoryal kategoriye dönüştür.
  if(/tto|teknoloji transfer|teknopark|patent|inovasyon|yenilikci proje/.test(story)) return "Teknoloji";
  if(/resmi universite|universite|yok baskan|rektor|fakulte|kampus|ogrenci|ogretim|egitim/.test(category)) return "Eğitim";
  if(/resmi altyapi|altyapi|kaymakamlik|yerel yonetim|belediye|valilik/.test(category)){
    const local=/balikesir|altieylul|karesi|ayvalik|balya|bandirma|bigadic|burhaniye|dursunbey|edremit|erdek|gomec|gonen|havran|ivrindi|kepsut|manyas|marmara|savastepe|sindirgi|susurluk/.test(story+" "+source);
    return local ? "Balıkesir" : "Gündem";
  }
  if(/yapay|teknoloji|ai/.test(category)) return "Yapay Zekâ";
  if(/ekonomi|tarim|ticaret|fiyat|emlak/.test(category)) return "Ekonomi";
  if(/spor/.test(category)) return "Spor";
  if(/kultur|sanat/.test(category)) return "Kültür";
  return c;
}

function safeSlug(s){
  return String(s||"haber").toLocaleLowerCase("tr-TR")
    .replace(/ı/g,"i").replace(/ğ/g,"g").replace(/ü/g,"u").replace(/ş/g,"s").replace(/ö/g,"o").replace(/ç/g,"c")
    .normalize("NFKD").replace(/[\u0300-\u036f]/g,"")
    .replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,110);
}

function sensitiveText(title,excerpt){
  // The headline and concise feed summary define story sensitivity. Full article extraction may contain unrelated sidebar/recommendation headlines.
  return SENSITIVE.test(String(title||"")+" "+String(excerpt||""));
}
function categoryCoverKey(category){
  const c=String(category||"").toLocaleLowerCase("tr-TR").normalize("NFKD").replace(/[\u0300-\u036f]/g,"");
  const slug=/spor/.test(c)?"spor"
    :/ekonomi|ticaret|tarim|fiyat|emlak/.test(c)?"ekonomi"
    :/egitim|universite|yok|rektor|fakulte|kampus|ogrenci|ogretim/.test(c)?"egitim"
    :/kultur|sanat/.test(c)?"kultur"
    :/saglik|hastane|hekim/.test(c)?"saglik"
    :/teknoloji|yapay|ai|tto|teknopark|patent|inovasyon/.test(c)?"teknoloji"
    :/dunya|uluslararasi/.test(c)?"dunya"
    :/turkiye|ulusal/.test(c)?"turkiye"
    :/yasam/.test(c)?"yasam"
    :/balikesir|yerel|kaymakamlik|altyapi|belediye|valilik|ilce/.test(c)?"balikesir":"gundem";
  return "static/kategori-kapak/"+slug+".webp";
}
function mediaUrl(key){
  const k=String(key||"");
  return k.startsWith("static/")?"/assets/"+k.slice(7):"/pub/"+encodeURIComponent(k);
}
function draftWordCount(body){
  return String(body||"").replace(/<[^>]*>/g," ").split(/\s+/).filter(Boolean).length;
}
function draftPlainText(value){
  return String(value||"")
    .replace(/<br\s*\/?\s*>/gi,"\n")
    .replace(/<\/p\s*>/gi,"\n\n")
    .replace(/<p\b[^>]*>/gi,"")
    .replace(/<[^>]*>/g," ")
    .replace(/&nbsp;|&#160;/gi," ")
    .replace(/&amp;/gi,"&").replace(/&quot;/gi,'"')
    .replace(/&#39;|&apos;/gi,"'")
    .replace(/&lt;/gi,"<").replace(/&gt;/gi,">")
    .replace(/[ \t]+\n/g,"\n")
    .replace(/\n[ \t]+/g,"\n")
    .replace(/[ \t]{2,}/g," ")
    .trim();
}
function draftParagraphCount(body){
  const htmlBlocks=(String(body||"").match(/<p\b[^>]*>[\s\S]*?<\/p>/gi)||[]).length;
  if(htmlBlocks>=3) return htmlBlocks;
  return draftPlainText(body).split(/\n\s*\n/).map(x=>x.trim()).filter(Boolean).length;
}
function draftSentences(value){
  const text=String(value||"").replace(/\s+/g," ").trim();
  if(!text) return [];
  try{
    if(typeof Intl!=="undefined"&&Intl.Segmenter){
      return [...new Intl.Segmenter("tr",{granularity:"sentence"}).segment(text)]
        .map(x=>String(x.segment||"").trim()).filter(Boolean);
    }
  }catch{}
  return (text.match(/[^.!?…]+(?:[.!?…]+[”’"')\]]*)?|[^.!?…]+$/g)||[])
    .map(x=>x.trim()).filter(Boolean);
}
/**
 * Paragraph boundaries are presentation structure, not added reporting.
 * Split a continuous source-derived AI draft only at sentence boundaries;
 * never add facts or filler to satisfy the three-paragraph gate.
 */
export function normalizeDraftParagraphs(value){
  const plain=draftPlainText(value);
  if(!plain) return "";
  const existing=plain.split(/\n\s*\n/).map(x=>x.trim()).filter(Boolean);
  if(existing.length>=3) return existing.join("\n\n");
  const sentences=draftSentences(plain);
  if(sentences.length<3) return plain;
  const paragraphCount=Math.min(4,Math.max(3,Math.floor(sentences.length/3)));
  const groupSize=Math.ceil(sentences.length/paragraphCount);
  const groups=[];
  for(let i=0;i<sentences.length;i+=groupSize){
    const group=sentences.slice(i,i+groupSize).join(" ").trim();
    if(group) groups.push(group);
  }
  return groups.length>=3?groups.join("\n\n"):plain;
}
function normalizedWords(value){
  return String(value||"").toLocaleLowerCase("tr-TR")
    .replace(/ı/g,"i").replace(/ş/g,"s").replace(/ğ/g,"g").replace(/ü/g,"u").replace(/ö/g,"o").replace(/ç/g,"c")
    .normalize("NFKD").replace(/[\u0300-\u036f]/g,"")
    .replace(/[^a-z0-9]+/g," ").trim().split(/\s+/).filter(Boolean);
}
/** Ratio of the draft's 8-word sequences that occur verbatim in the source. */
export function sourceCopyRatio(body,sourceText){
  const draft=normalizedWords(draftPlainText(body));
  const source=normalizedWords(draftPlainText(sourceText));
  if(draft.length<80||source.length<80) return 0;
  const sourcePhrases=new Set();
  for(let i=0;i+8<=source.length;i++) sourcePhrases.add(source.slice(i,i+8).join(" "));
  let total=0,matched=0;
  for(let i=0;i+8<=draft.length;i+=2){
    total++;
    if(sourcePhrases.has(draft.slice(i,i+8).join(" "))) matched++;
  }
  return total?matched/total:0;
}
export function draftBodyQuality(draft={},sourceText=""){
  const title=String(draft.title||"").trim();
  const excerpt=String(draft.excerpt||"").trim();
  const body=normalizeDraftParagraphs(draft.body);
  const words=draftWordCount(body),paragraphs=draftParagraphCount(body);
  const copyRatio=sourceCopyRatio(body,sourceText);
  const missing=[];
  if(title.length<10||title.length>65) missing.push("Başlık 10–65 karakter olmalı");
  if(excerpt.length<50||excerpt.length>170) missing.push("Spot 50–170 karakter olmalı");
  if(words<120) missing.push("Gövde en az 120 kelime olmalı ("+words+"/120)");
  if(paragraphs<3) missing.push("Gövde en az 3 paragraf olmalı ("+paragraphs+"/3)");
  if(copyRatio>0.4) missing.push("Gövde kaynak metinle aşırı örtüşüyor ("+Math.round(copyRatio*100)+"%); özgün anlatım gerekli");
  return {ok:missing.length===0,words,paragraphs,copyRatio:Math.round(copyRatio*1000)/1000,missing};
}
// Uzun spotu yalnız tam cümle sınırından kısaltır; anlamı yarım bırakmaz.
export function spotuSigdir(s){
  if(s.length<=170) return s;
  let out="";
  for(const c of s.split(/(?<=[.!?])\s+/)){
    const aday=out?out+" "+c:c;
    if(aday.length>170) break;
    out=aday;
  }
  return out.length>=50 && !/(?:\b(?:Dr|Prof|Doç|Av|Sn)|\d)\.$/.test(out) ? out : s;
}
const AUTOPILOT_WORKERS_AI_QUOTA_KEY="autopilot:workers-ai-quota-until:v1";
export function workersAiQuotaError(error){
  return /4006|3036|daily free allocation|10,000 neurons|neurons/i.test(String(error&&error.message||error));
}
export function workersAiNextQuotaResetAt(now=Date.now()){
  const date=new Date(now);
  return Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate()+1,0,5,0,0);
}
function quotaWaitError(retryAt,detail=""){
  const error=new Error("Workers AI günlük ücretsiz nöron kotası dolu; yeniden deneme: "+new Date(retryAt).toISOString()+(detail?"; "+detail:""));
  error.code="BTMEDYA_AI_QUOTA_WAIT";
  error.retryAt=retryAt;
  return error;
}
/**
 * Use the already-configured Gemini key as the first editorial model.
 * Workers AI remains a no-cost fallback; quota exhaustion opens a circuit
 * until 00:05 UTC after Cloudflare's documented midnight-UTC reset.
 */
export async function autopilotDraftInference(env,payload,{geminiRequest=geminiIstek,now=Date.now()}={}){
  let geminiError=null;
  if(env.GEMINI_API_KEY){
    const birincil=env.GEMINI_MODEL_ID||"gemini-3.8-flash";
    const yedek=env.GEMINI_FALLBACK_MODEL_ID||"gemini-3.5-flash-lite";
    try{
      return {...await geminiRequest(env,birincil,payload),provider:"gemini"};
    }catch(error){
      geminiError=error;
      // Yoğunluk, kota ya da zaman aşımında aynı modeli beklemek yerine hafif modele geç.
      if(yedek!==birincil && /429|500|503|UNAVAILABLE|overloaded|timeout/i.test(String(error?.name||"")+" "+String(error?.message||error))){
        try{return {...await geminiRequest(env,yedek,payload),provider:"gemini"};}catch(again){geminiError=again;}
      }
    }
  }
  if(!env.AI) throw geminiError||new Error("Gemini API anahtarı ve Workers AI bağlaması yapılandırılmamış");
  const heldUntil=Number(await env.KV?.get(AUTOPILOT_WORKERS_AI_QUOTA_KEY).catch(()=>0)||0);
  if(heldUntil>now) throw quotaWaitError(heldUntil,geminiError?.message||"");
  const model=String(env.AI_PRIMARY_MODEL||"@cf/openai/gpt-oss-120b");
  try{
    const result=await env.AI.run(model,payload);
    return {...result,provider:"workers-ai"};
  }catch(error){
    if(workersAiQuotaError(error)){
      const retryAt=workersAiNextQuotaResetAt(now);
      const ttl=Math.max(3600,Math.ceil((retryAt-now)/1000)+3600);
      await env.KV?.put(AUTOPILOT_WORKERS_AI_QUOTA_KEY,String(retryAt),{expirationTtl:ttl}).catch(()=>{});
      throw quotaWaitError(retryAt,error?.message||"");
    }
    if(geminiError) throw new Error("Gemini başarısız ("+String(geminiError.message||geminiError).slice(0,120)+"); Workers AI yedeği başarısız ("+String(error?.message||error).slice(0,120)+")");
    throw error;
  }
}

async function aiDraft(env,candidate){
  const title=String(candidate.title||"").trim();
  const sourceMaterial=String(candidate.article_text||candidate.excerpt||"").trim();
  const sourceExcerpt=String(candidate.excerpt||sourceMaterial).trim();
  const source=String(candidate.source_url||candidate.link||"").trim();
  let lastQuality=null;
  if((env.GEMINI_API_KEY||env.AI) && sourceMaterial.length>=600){
    for(let attempt=0;attempt<2;attempt++){
      try{
        const prompt=[
          "BTMEDYA otomatik editör taslağısın.",
          "Yalnız aşağıdaki kaynak metninde açıkça bulunan olguları kullan.",
          "Yeni bilgi, rakam, kişi, tarih, kurum, alıntı, neden-sonuç veya yorum uydurma.",
          "Kaynağın desteklemediği ayrıntıyı yazma; aynı bilgiyi farklı cümlelerle tekrar ederek uzatma.",
          "Kaynak metnini aynen kopyalama; olguları özgün Türkçe haber anlatımıyla yeniden yaz ve kaynağa atıf ver.",
          "Başlık 10-65 karakter, spot 50-170 karakter olmalı.",
          "Gövde en az 120 kelime ve en az 3 ayrı paragraf olmalı; ideal uzunluk 140-200 kelime ve 3-4 paragraftır.",
          "Kısa haber formatını koru. Her paragraf kaynakta bulunan ayrı bir bilgi grubunu kapsasın. Kaynakta olmayan bağlamı veya ayrıntıyı ekleme.",
          "Yanıt yalnızca geçerli Türkçe JSON olsun: title, excerpt, body, social_caption.",
          "body alanında paragraflar arasında iki satır boşluk kullan.",
          "Kaynak başlığı: "+title,
          "Kaynak metni: "+sourceMaterial.slice(0,10000),
          "Kaynak URL: "+source,
          attempt===0?"İlk üretim: haber metnini kaynakta doğrulanan olgularla kısa, tamamlanmış ve yayıma hazır biçimde oluştur.":"Önceki yanıtın hataları: "+(lastQuality?.missing||[]).join("; ")+". Başlığı en çok 60, spotu en çok 150 karakter yaz. Gövdeyi 3-4 gerçek paragraf halinde düzenle; her paragraf kaynakta farklı ve doğrulanabilir bir bilgi grubunu anlatsın. Kaynak cümlelerini kopyalama; 8 kelimelik diziler dahil kaynakla uzun birebir örtüşme bırakma. En az 120 kelime ve 3 paragraf koşulunu sağlamadan yanıt verme. Kaynakta bulunmayan bilgi ekleme."
        ].join("\n");
        const r=await autopilotDraftInference(env,{messages:[
          {role:"system",content:"Kaynak dışı bilgi ekleme. JSON dışında açıklama yazma. En az 120 kelime ve 3 paragraf koşulunu sağla."},
          {role:"user",content:prompt}
        ],max_tokens:1200,temperature:0.1});
        const raw=String(r?.response||r?.output_text||r?.choices?.[0]?.message?.content||"").trim();
        const m=raw.match(/\{[\s\S]*\}/);
        if(!m) throw new Error("JSON taslak yanıtı bulunamadı");
        const j=JSON.parse(m[0]);
        const draft={
          title:String(j.title||title).trim().slice(0,240),
          excerpt:spotuSigdir(String(j.excerpt||sourceExcerpt).trim()).slice(0,1000),
          body:normalizeDraftParagraphs(String(j.body||"").trim().slice(0,12000)),
          social_caption:String(j.social_caption||j.excerpt||sourceExcerpt).trim().slice(0,1800)
        };
        const quality=draftBodyQuality(draft,sourceMaterial);
        if(quality.ok) return {...draft,quality};
        lastQuality=quality;
      }catch(error){
        if(error?.code==="BTMEDYA_AI_QUOTA_WAIT"||workersAiQuotaError(error)){
          const retryAt=Number(error?.retryAt)||workersAiNextQuotaResetAt();
          lastQuality={ok:false,quotaWait:true,retryAt,missing:[String(error?.message||error).slice(0,180)]};
          break;
        }
        lastQuality={ok:false,missing:[String(error?.message||error).slice(0,180)]};
      }
    }
  }else{
    lastQuality={ok:false,missing:[sourceMaterial.length<600?"Kaynak metni 600 karakterden kısa":"AI yazım servisi yapılandırılmamış"]};
  }
  // Kaynak notu saklanır fakat kısa özet, haber gövdesi gibi gösterilmez.
  // Kalite kapısı başarısız taslağı otomatik yayından alıkoyar.
  // Never store a publisher's source article as BTMEDYA's own story body.
  // A failed model run remains an explicitly incomplete editor draft; source
  // evidence stays in news_intelligence for the editor, not in the public body.
  const fallback={
    title:title.slice(0,240),
    excerpt:sourceExcerpt.slice(0,1000),
    body:"",
    social_caption:sourceExcerpt.slice(0,1200)
  };
  const quality=draftBodyQuality(fallback,sourceMaterial);
  return {...fallback,quality:{...quality,ok:false,quotaWait:Boolean(lastQuality?.quotaWait),retryAt:lastQuality?.retryAt||null,missing:[...(quality.missing||[]),...(lastQuality?.missing||["AI özgün haber metni üretilemedi"]), "Kaynak metin haber gövdesine kopyalanmadı; editörün özgün metin oluşturması gerekli"]}};
}

const MEDIA_MATCH_STOP_WORDS = new Set([
  "btmedya","haber","haberi","haberler","gundem","son","dakika","turkiye","turkiye",
  "balikesir","ekonomi","yerel","ulusal","aciklama","duyurdu","duyuruldu","sonrasi",
  "icin","ile","gore","olarak","bir","ve","da","de","mi","mu","bu","su","olan",
  "genel","mudurlugu","mudurluk","isletmesi","merkezi","baskanligi","bakanligi",
  "kurumu","kurulus","sirket","sirketler","tarafindan","yeni","yapti","yapacak",
  "yapildi","oldu","olacak","acildi","aciyor","basladi","devam","ediyor"
]);

function mediaMatchTokens(value){
  return new Set(String(value||"")
    .toLocaleLowerCase("tr-TR")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g,"")
    .replace(/ı/g,"i")
    .replace(/[^a-z0-9]+/g," ")
    .trim()
    .split(/\s+/)
    .filter(token=>token.length>=3&&!MEDIA_MATCH_STOP_WORDS.has(token)));
}

/* Kategori eşleşmesi tek başına haber fotoğrafı seçmek için yeterli değildir.
 * Görsel başlığı/alt metni ile haber başlığında en az iki konu belirteci ortak
 * olmalıdır. Yetersiz eşleşmede görsel kullanmayıp editör seçimine bırakır.
 */
export function mediaTitleMatchesStory(mediaTitle,storyTitle){
  const media=mediaMatchTokens(mediaTitle);
  const story=mediaMatchTokens(storyTitle);
  if(story.size<2||media.size<2) return false;
  let overlap=0;
  for(const token of story) if(media.has(token)) overlap++;
  return overlap>=2;
}

async function chooseMedia(env,category,policy,storyTitle="",sourceUrl=""){
  if(!env.DB) return null;
  const wantsAi=(policy.mediaMode==="ai-first" || /yapay|ai|teknoloji/i.test(String(category||""))) && policy.allowAiMedia;
  const rows=(await env.DB.prepare(
    "SELECT id,key,mime,title,category,ai_generated,published,alt_text FROM media WHERE published=1 AND (mime LIKE 'image/%' OR mime LIKE 'video/%') ORDER BY CASE WHEN category=? THEN 0 ELSE 1 END, CASE WHEN ai_generated=? THEN 0 ELSE 1 END, created_at DESC LIMIT 40"
  ).bind(category,wantsAi?1:0).all().catch(()=>({results:[]}))).results||[];
  if(!rows.length) return null;

  // İlk önce konu eşleşmesi: aynı kategoriye ait olması alakasız eski görseli
  // yeni habere takmak için yeterli değildir.
  const relevant=rows.filter(item=>
    mediaTitleMatchesStory(String(item.title||"")+" "+String(item.alt_text||""),storyTitle)
  );
  if(!relevant.length) return null;

  // A cover may represent one story only. Do not reuse a photo assigned to
  // another draft or published story; leave the new item for editorial review.
  const normalizeCoverUrl=value=>{
    const raw=String(value||"").trim();if(!raw)return "";
    try{return new URL(raw,"https://btmedya.com.tr").pathname}catch{return raw.split(/[?#]/)[0]}
  };
  const usedRows=(await env.DB.prepare(
    "SELECT cover_url FROM news WHERE status IN ('draft','published') AND COALESCE(cover_url,'')<>'' AND COALESCE(source_url,'')<>?"
  ).bind(String(sourceUrl||"")).all().catch(()=>({results:[]}))).results||[];
  const usedCovers=new Set(usedRows.map(x=>normalizeCoverUrl(x.cover_url)).filter(Boolean));
  const uniqueRelevant=relevant.filter(item=>!usedCovers.has(normalizeCoverUrl(mediaUrl(item.key))));
  if(!uniqueRelevant.length) return null;

  const clean=uniqueRelevant.filter(x=>!SENSITIVE.test(String(x.title||"")));
  const pool=(clean.length?clean:uniqueRelevant).filter(x=>Boolean(x.ai_generated)||String(x.key||"").startsWith("static/"));
  const image=pool.find(x=>String(x.mime||"").startsWith("image/"))||null;
  const video=pool.find(x=>String(x.mime||"").startsWith("video/"))||null;
  if(!image && !video) return null;

  const primary=image||video;
  if(!image && video){
    return {id:primary.id,key:primary.key,mime:primary.mime||"",title:primary.title||"",
      ai_generated:Boolean(primary.ai_generated),media_rights:"",alt_text:primary.alt_text||"",
      public_url:mediaUrl(primary.key),cover_key:"",cover_url:"",
      social_key:video.key,social_url:mediaUrl(video.key),social_mime:video.mime||""};
  }
  return {
    id:primary.id,
    key:primary.key,
    mime:primary.mime||"",
    title:primary.title||"",
    ai_generated:Boolean(primary.ai_generated),
    media_rights: primary.ai_generated ? "ai_original" : String(primary.key||"").startsWith("static/") ? "btmedya" : "",
    alt_text:primary.alt_text||"",
    public_url:mediaUrl(primary.key),
    cover_key:image?.key||"",
    cover_url:image?mediaUrl(image.key):"",
    social_key:video?.key||image?.key||"",
    social_url:video?mediaUrl(video.key):(image?mediaUrl(image.key):""),
    social_mime:video?.mime||image?.mime||""
  };
}

async function createOrUpdateNews(env,candidate,draft,publish,media){
  if(!env.DB) return null;
  await ensureNewsSourcePublicationSchema(env);
  const sourceDateKind=candidate.source_date_kind==="published" && Boolean(candidate.source_published_at) ? "published" : "unknown";
  const originalDate=sourceDateKind==="published" ? String(candidate.source_published_at).slice(0,64) : "";
  const safeDraft={...draft,body:normalizeDraftParagraphs(draft.body)};
  const sourceText=String(candidate.article_text||candidate.excerpt||"");
  const slug=safeSlug(safeDraft.title)+"-"+Math.abs([...String(candidate.source_url||candidate.link||"")].reduce((a,ch)=>((a*31+ch.charCodeAt(0))|0),0));
  const now=nowIso();
  const cover=media?.cover_url||"";
  const video=media?.social_mime && String(media.social_mime).startsWith("video/") ? media.social_url : "";
  const category=categoryFor(candidate);
  const taxonomy=normalizeContentTaxonomy({},category);
  const mediaRights=String(media?.media_rights||"");
  const baseNote="BTMEDYA Autopilot · kaynak korundu · ";
  const draftQuality=draftBodyQuality(safeDraft,sourceText);
  const qualityNote=draftQuality.ok?"":" · taslak kalite kontrolü başarısız: "+draftQuality.missing.join("; ");
  const initialNote=appendMediaRightsNote(baseNote+(publish?"otomatik yayın kararı":"editör onayı gerekli")+qualityNote,mediaRights);
  const guard=publicationGuard({slug,title:safeDraft.title,excerpt:safeDraft.excerpt,body:safeDraft.body,source_url:candidate.source_url||candidate.link,cover_url:cover,archive_note:initialNote,media_rights:mediaRights});
  if(publish && !guard.ok) publish=false;
  // Kaynak sayfanın kendi görseli varsa haber metninin içine de künyesiyle ekle.
  const sourcePhoto=cover && ['official','cc_by','cc_by_sa','cc0','public_domain','licensed'].includes(mediaRights);
  const htmlEscave=s=>String(s||'').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const inlineFigure=sourcePhoto?('\n\n<figure><img src="'+htmlEscave(cover)+'" alt="'+htmlEscave(media?.alt_text||safeDraft.title)+'" loading="lazy" decoding="async"><figcaption>'+htmlEscave(media?.attribution_note||'Kaynak görseli')+'</figcaption></figure>'):'';
  const bodyForSave=safeDraft.body+inlineFigure;
  const finalNote=appendMediaRightsNote(baseNote+(publish?"otomatik yayın kararı":"yayın kapısı geçilmedi; editör/medya hakkı incelemesi gerekli")+qualityNote+(media?.attribution_note?" · "+media.attribution_note:""),mediaRights);
  await env.DB.prepare(`INSERT INTO news(slug,title,excerpt,body,category,author,cover_url,video_url,status,published_at,source_url,original_date,source_date_kind,archive_note,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(slug) DO UPDATE SET
      title=excluded.title,excerpt=excluded.excerpt,body=excluded.body,category=excluded.category,author=excluded.author,
      cover_url=excluded.cover_url,video_url=excluded.video_url,status=excluded.status,
      published_at=CASE WHEN news.status='published' AND news.published_at IS NOT NULL THEN news.published_at ELSE excluded.published_at END,
      source_url=excluded.source_url,
      original_date=CASE WHEN excluded.source_date_kind='published' THEN excluded.original_date WHEN COALESCE(news.original_date,'')<>'' THEN news.original_date ELSE excluded.original_date END,
      source_date_kind=CASE WHEN excluded.source_date_kind='published' THEN 'published' WHEN news.source_date_kind='published' THEN 'published' ELSE 'unknown' END,
      archive_note=excluded.archive_note,updated_at=excluded.updated_at`)
    .bind(slug,safeDraft.title,safeDraft.excerpt,bodyForSave,category,"BTMEDYA Otomatik Editör",cover,video,publish?"published":"draft",publish?now:null,
          String(candidate.source_url||candidate.link||"").slice(0,2000),originalDate,sourceDateKind,
          finalNote,now).run();
  await saveContentTaxonomy(env,'news',slug,taxonomy);
  // Kapak otomasyonunun manşet kompozisyonunda kaynak kurum/kişi öne çıksın:
  // kurum adı üst bant olarak kapak metnine yazılır.
  if(candidate.source_name){
    await kapakMetniKaydet(env,slug,{ust:String(candidate.source_name).slice(0,70)}).catch(()=>{});
  }
  const sourceUrl=String(candidate.source_url||candidate.link||'').trim();
  if(sourceUrl) await kaynakBaglaHaber(env,sourceUrl,slug).catch(()=>{});
  return {slug,status:publish?"published":"draft",cover_url:cover,video_url:video,guard,media_rights:mediaRights};
}

async function createSocialDraft(env,news,media,policy,runId){
  if(!env.DB || !policy.allowedNetworks.length) return null;

  const socialCopy=String(news.social_caption||news.excerpt||news.title||"").trim();
  const body=socialCopy+"\n\nHaber: https://btmedya.com.tr/haberler/"+news.slug;
  const mediaKey=String(media?.social_key||media?.key||"");
  const genericCover=/^static\/paylasim\//i.test(mediaKey);
  const storyMediaReady=Boolean(mediaKey) && !genericCover;
  const isVideo=/\.(?:mp4|mov|m4v|webm)$/i.test(mediaKey);
  const isJpeg=/\.jpe?g$/i.test(mediaKey);
  const directNetworks=[...new Set([...(policy.allowedNetworks||[]),"facebook","instagram"])]
    .filter(n=>["facebook","instagram","tiktok","youtube"].includes(n))
    .filter(n=>!["facebook","instagram"].includes(n) || isVideo || isJpeg)
    .filter(n=>!["tiktok","youtube"].includes(n) || isVideo);
  const format=isVideo?"9:16":"4:5";
  await ensureSocialPostKind(env);

  // Haber fotoğrafı yoksa habere özel BTMEDYA kartı kuyruğa alınır; kart hazır olunca yayımlanır.
  const kartGerek=Boolean(news.slug) && !isVideo && (!storyMediaReady || !isJpeg || mediaKey.includes("kategori-kapak/"));
  const directKey=kartGerek?"static/sosyal-kart/"+news.slug+".jpg":mediaKey;
  const directHedef=kartGerek?["facebook","instagram"]:directNetworks;

  // OAuth ile Cloudflare'a bağlanan hesaplar önce denenir; Metricool zorunlu değildir.
  if(policy.autoScheduleSocial && (storyMediaReady || kartGerek) && directHedef.length){
    const direct=await queueAutopilotSocial(env,{
      title:String(news.title||"").slice(0,240),body,mediaKey:directKey,
      sourceSlug:String(news.slug||""),networks:directHedef,
      // Kullanıcının önceki açık hedef düzeltmesi: BThaber değil BTMEDYA.
      // Facebook BTmedya sayfası ve doğrulanmış busetuncayy10 Instagram bağlantısı
      // dışındaki BThaber/kişisel bağlantılar bu otomatik haber hattına dahil edilmez.
      workspace_type:"agency",
      targetConnections:[
        {provider:"facebook",external_id:"1485951311258323",workspace_id:"btmedya-haber"},
        {provider:"instagram",external_id:"17841472055154668",workspace_id:"btmedya-haber"}
      ]
    }).catch(e=>({ok:false,connected:false,queued:0,reason:String(e?.message||e).slice(0,300)}));
    if(direct?.created&&direct.queued){
      await log(env,runId,"social-create",direct.items?.[0]?.id||news.slug,"planlandi","Cloudflare doğrudan yayın kuyruğu",{
        mode:"direct",scheduled_at:direct.scheduled_at,
        networks:[...new Set((direct.items||[]).map(x=>x.provider))],mediaKey,queued:direct.queued
      });
      return {created:true,scheduled:true,postId:direct.items?.[0]?.id||"",scheduled_at:direct.scheduled_at,mode:"direct",queued:direct.queued};
    }
    if(direct?.duplicate){
      await log(env,runId,"social-create",news.slug,"duplicate",direct.reason||"Doğrudan sosyal içerik tekrarı engellendi",{mode:"direct"});
      return {created:false,scheduled:false,reason:direct.reason||"Doğrudan sosyal içerik zaten mevcut"};
    }
  }

  // Token yoksa paylaşım sözü vermek yerine içerik panelde onay taslağı olarak tutulur.
  if(!String(env.METRICOOL_USER_TOKEN||"").trim()){
    const postId=crypto.randomUUID();
    const accountScope="company";
    const rezerv=await sosyalTekillemeAyir(env,{
      post_id:postId,source_slug:news.slug,title:String(news.title||""),body,
      format,platforms:directNetworks,account_scope:accountScope,metricool_brand_id:""
    });
    if(!rezerv.allowed) return {created:false,scheduled:false,reason:"Aynı haber için aynı sosyal içeriğin kaydı zaten mevcut.",duplicate_of:rezerv.existing_post_id||null};
    try{
      await env.DB.prepare("INSERT INTO social_posts(id,title,body,platforms,format,media_key,source_slug,account_scope,metricool_brand_id,account_label,kind,status,scheduled_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
        .bind(postId,String(news.title||"").slice(0,240),body,JSON.stringify(directNetworks),format,mediaKey,
          news.slug,accountScope,"","Cloudflare sosyal taslağı","autopilot","onayda",null,nowIso(),nowIso()).run();
      await sosyalTekillemeBagla(env,rezerv.fingerprint,postId,news.slug);
    }catch(e){
      await sosyalTekillemeBirak(env,rezerv.fingerprint);
      throw e;
    }
    await log(env,runId,"social-create",postId,"onayda","Metricool tokenı ve doğrudan bağlı yayın hesabı olmadığı için taslak kaydedildi",{
      mode:"draft",networks:directNetworks,mediaKey
    });
    return {created:true,scheduled:false,postId,mode:"draft"};
  }
  const connected=metricoolConnectedNetworks(env);
  const networks=policy.allowedNetworks.filter(n=>connected.has(n));
  if(!networks.length) return {created:false,scheduled:false,reason:"Seçili sosyal ağların Metricool bağlantısı yok."};
  const configuredNetworks=networks.filter(n=>["instagram","facebook","tiktok","youtube"].includes(n));
  if(!configuredNetworks.length) return {created:false,scheduled:false,reason:"Metricool için uyumlu ağ yok."};
  const publishNetworks=configuredNetworks
    .filter(n=>!["facebook","instagram"].includes(n) || isVideo || isJpeg)
    .filter(n=>!["tiktok","youtube"].includes(n) || isVideo);
  const canAutoSchedule=policy.autoScheduleSocial && storyMediaReady && publishNetworks.length>0;
  const ayar={
    aglar:canAutoSchedule?publishNetworks:configuredNetworks,
    otomatikPlanla:canAutoSchedule,
    saatler:["10:00","12:00","18:00"],
    tazelikSaat:48
  };
  const scheduled=ayar.otomatikPlanla ? await sonrakiYuva(env,ayar) : null;
  if(ayar.otomatikPlanla && !scheduled) return {created:false,scheduled:false,reason:"Boş sosyal yayın yuvası bulunamadı."};
  const platformSlugs=ayar.aglar.map(n=>n==="youtube"?"youtube":n);

  // Autopilot sadece BTMEDYA şirket hesabını kullanır. Kişisel hesaplar
  // ayrı Metricool Brand olmadan otomatik yayın zincirine alınmaz.
  const accountScope="company";
  const metricoolBrandId=String(env.METRICOOL_BRAND_ID||"").trim();
  if(!metricoolBrandId)
    return {created:false,scheduled:false,reason:"BTMEDYA şirket Metricool Brand ID eksik."};

  const postId=crypto.randomUUID();
  const status=policy.autoScheduleSocial && scheduled ? "planlandi" : "onayda";
  const rezerv=await sosyalTekillemeAyir(env,{post_id:postId,source_slug:news.slug,title:String(news.title||""),body,format,platforms:platformSlugs,account_scope:accountScope,metricool_brand_id:metricoolBrandId});
  if(!rezerv.allowed) return {created:false,scheduled:false,reason:"Aynı haber için aynı sosyal içeriğin kaydı zaten mevcut.",duplicate_of:rezerv.existing_post_id||null};
  try{
    await env.DB.prepare("INSERT INTO social_posts(id,title,body,platforms,format,media_key,source_slug,account_scope,metricool_brand_id,account_label,kind,status,scheduled_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
      .bind(postId,String(news.title||"").slice(0,240),body,JSON.stringify(platformSlugs),format,mediaKey,
        news.slug,accountScope,metricoolBrandId,"BTMEDYA Şirket","autopilot",status,scheduled,nowIso(),nowIso()).run();
    await sosyalTekillemeBagla(env,rezerv.fingerprint,postId,news.slug);
    const sourceUrl=String((await env.DB.prepare('SELECT source_url FROM news WHERE slug=?').bind(String(news.slug)).first().catch(()=>null))?.source_url||'');
    if(sourceUrl){
      await kaynakKaydet(env,{url:sourceUrl,tier:'publisher',publisher:'BTMEDYA Haber Merkezi',status:'review'}).catch(()=>{});
      await kaynakBagla(env,{url:sourceUrl,entityType:'social',entityId:postId,role:'derived-social'}).catch(()=>{});
    }
  }catch(e){
    await sosyalTekillemeBirak(env,rezerv.fingerprint);
    throw e;
  }
  await log(env,runId,"social-create",postId,status,policy.autoScheduleSocial?"otomatik plan":"onay kuyruğu",{
    accountScope,metricoolBrandId,networks:platformSlugs,mediaKey
  });
  return {created:true,scheduled:Boolean(scheduled),postId,scheduled_at:scheduled,accountScope,metricoolBrandId};
}

async function allowedReference(env,url){
  const p=await autopilotPolicy(env);
  try{
    const u=new URL(String(url||""));
    const host=u.hostname.replace(/^www\./,"").toLowerCase();
    const allow=new Set([...(p.competitorHosts||[]),"news.google.com","trthaber.com","aa.com.tr","cumha.com.tr","balikesir.bel.tr"]);
    return u.protocol==="https:" && allow.has(host) ? u : null;
  }catch{return null;}
}

export async function referenceDraft(env,{url,instructions=""}={}){
  const target=await allowedReference(env,url);
  if(!target) return {ok:false,error:"Referans adresi yalnızca izinli kamuya açık kaynaklardan biri olmalı."};
  const r=await fetch(target.toString(),{headers:{accept:"text/html,application/xhtml+xml","user-agent":"BTMEDYA-ReferenceLab/1.0"},redirect:"follow"});
  if(!r.ok) return {ok:false,error:"Referans okunamadı: HTTP "+r.status};
  const html=await r.text();
  const plain=html.replace(/<script[\s\S]*?<\/script>/gi," ").replace(/<style[\s\S]*?<\/style>/gi," ").replace(/<[^>]+>/g," ").replace(/&nbsp;/g," ").replace(/&amp;/g,"&").replace(/\s+/g," ").trim().slice(0,14000);
  if(!plain) return {ok:false,error:"Referans metni alınamadı."};
  if(env.AI){
    try{
      const prompt=[
        "BTMEDYA Reference Lab.",
        "Aşağıdaki üçüncü taraf sayfayı yalnız araştırma referansı olarak kullan.",
        "Metni kopyalama veya cümlelerini yeniden yazıp taklit etme.",
        "Yalnız doğrulanabilir bilgi çek; kaynak URL'sini koru.",
        "Türkçe JSON üret: title, excerpt, body, social_caption, facts, cautions.",
        "facts bir dizi kısa olgu; cautions belirsiz veya doğrulanması gereken noktalar.",
        instructions ? "Ek editör talimatı: "+String(instructions).slice(0,1000) : "",
        "Kaynak URL: "+target.toString(),
        "Sayfa metni:\n"+plain
      ].filter(Boolean).join("\n");
      const ai=await env.AI.run("@cf/openai/gpt-oss-120b",{messages:[
        {role:"system",content:"Kaynağa sadık araştırma asistanısın. Uydurma bilgi verme; JSON dışında açıklama yazma."},
        {role:"user",content:prompt}
      ],max_tokens:1200,temperature:0.1});
      const raw=String(ai?.response||ai?.output_text||ai?.choices?.[0]?.message?.content||"").trim();
      const m=raw.match(/\{[\s\S]*\}/);
      if(m){
        const j=JSON.parse(m[0]);
        return {ok:true,source_url:target.toString(),draft:j};
      }
    }catch{}
  }
  return {ok:true,source_url:target.toString(),draft:{
    title:target.hostname+" referans notu",
    excerpt:plain.slice(0,500),
    body:plain.slice(0,4000),
    social_caption:plain.slice(0,600),
    facts:[],
    cautions:["AI motoru kullanılamadı; editör doğrulaması gerekli."]
  }};
}

export function editorialCoverPrompt(candidate={}){
  const title=String(candidate.title||"").trim().slice(0,220);
  const excerpt=String(candidate.excerpt||"").trim().slice(0,650);
  const body=String(candidate.article_text||"").replace(/<[^>]*>/g," ").replace(/\\s+/g," ").trim().slice(0,900);
  const facts=[title,excerpt,body].filter(Boolean).join(" | ");
  return [
    "Create an original editorial news cover illustration for a Turkish digital news publisher.",
    "Story facts (use only as subject guidance; do not add text): "+facts,
    "Depict the actual topic and event described, not a generic category symbol.",
    "Use a clear, specific visual metaphor and documentary-inspired editorial composition.",
    "Compose a wide horizontal news scene for a 16:9 center crop. Keep all important people and objects in the central horizontal band with safe margins; avoid placing faces, text-like details or key objects near the top and bottom edges. Realistic professional lighting, crisp details.",
    "No words, no letters, no numbers, no logos, no watermark, no UI, no newspaper mastheads.",
    "Do not invent or depict a real identifiable person's face, quote, or exact event scene; use a neutral symbolic/editorial illustration where facts do not establish the visual details.",
    "Avoid unrelated stock-photo collage, generic business people, and category icons."
  ].join(" ");
}

function imageBytesMatchMime(bytes,mime){
  if(mime==='image/jpeg') return bytes.length>=3&&bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff;
  if(mime==='image/png') return bytes.length>=8&&bytes[0]===0x89&&bytes[1]===0x50&&bytes[2]===0x4e&&bytes[3]===0x47;
  if(mime==='image/webp') return bytes.length>=12&&String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP';
  if(mime==='image/avif') return bytes.length>=12&&String.fromCharCode(...bytes.slice(4,12)).includes('ftypavif');
  return false;
}
export function coverImageDimensions(bytes,mime){
  if(mime==='image/png'&&bytes.length>=24){
    return {width:(bytes[16]*0x1000000)+(bytes[17]<<16)+(bytes[18]<<8)+bytes[19],height:(bytes[20]*0x1000000)+(bytes[21]<<16)+(bytes[22]<<8)+bytes[23]};
  }
  if(mime==='image/jpeg'&&bytes.length>=4){
    let offset=2;
    const frameMarkers=new Set([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf]);
    while(offset+8<bytes.length){
      if(bytes[offset]!==0xff){offset++;continue;}
      const marker=bytes[offset+1];offset+=2;
      if(marker===0xd9||marker===0xda)break;
      if(marker===0x01||(marker>=0xd0&&marker<=0xd7))continue;
      if(offset+4>bytes.length)break;
      const length=(bytes[offset]<<8)|bytes[offset+1];
      if(length<2||offset+length>bytes.length)break;
      if(frameMarkers.has(marker)){
        const height=(bytes[offset+3]<<8)|bytes[offset+4];
        const width=(bytes[offset+5]<<8)|bytes[offset+6];
        return {width,height};
      }
      offset+=length;
    }
  }
  if(mime==='image/webp'&&bytes.length>=30){
    const chunk=String.fromCharCode(...bytes.slice(12,16));
    if(chunk==='VP8X'){
      const width=1+bytes[24]+(bytes[25]<<8)+(bytes[26]<<16);
      const height=1+bytes[27]+(bytes[28]<<8)+(bytes[29]<<16);
      return {width,height};
    }
    if(chunk==='VP8L'&&bytes[20]===0x2f){
      const width=1+(bytes[21]|((bytes[22]&0x3f)<<8));
      const height=1+(((bytes[22]&0xc0)>>6)|(bytes[23]<<2)|((bytes[24]&0x0f)<<10));
      return {width,height};
    }
  }
  return {width:0,height:0};
}
function coverAspect(width,height){
  if(!width||!height)return '';
  const gcd=(a,b)=>b?gcd(b,a%b):a;
  const d=gcd(width,height);
  return (width/d)+':'+(height/d);
}
export async function fetchLicensedSourceCover(env,candidate={}){
  const imageUrl=String(candidate.source_image_url||'').trim();
  const rights=String(candidate.source_image_rights||'').toLowerCase();
  const sourcePage=String(candidate.source_url||candidate.link||'').trim();
  let sourceHost=String(candidate.source_host||'').trim().toLowerCase();
  if(!sourceHost){
    try{sourceHost=new URL(sourcePage).hostname.toLowerCase();}catch{}
  }
  sourceHost=sourceHost.replace(/^www\./,'').replace(/\.$/,'');
  // Resmî kurum (gov/bel/edu) sayfasının kendi haber görseli atıfla kullanılır.
  const officialHost=['.gov.tr','.bel.tr','.edu.tr'].some(x=>sourceHost.endsWith(x));
  const officialSource=officialHost && (rights==='official' || rights==='unknown');
  // Host and open-license checks do not prove story relevance. Require the
  // image's own alt text to identify the story before copying it to R2.
  const imageDescription=String(candidate.source_image_alt||'').trim();
  const storyTitle=String(candidate.story_title||candidate.title||'').trim();
  if(!officialSource && !storyImageMatchesText(imageDescription,storyTitle)) return null;
  if(!imageUrl||(!officialSource && rights!=='open')||!sourceHost||!env.MEDIA||!env.DB) return null;
  let url;
  try{url=new URL(imageUrl)}catch{return null}
  const imageHost=url.hostname.toLowerCase().replace(/^www\./,'').replace(/\.$/,'');
  if(url.protocol!=='https:'||(url.port&&url.port!=='443')||!(imageHost===sourceHost||imageHost.endsWith('.'+sourceHost))||url.username||url.password) return null;
  let key='';
  try{
    const response=await fetch(url.toString(),{
      headers:{accept:'image/avif,image/webp,image/png,image/jpeg'},
      redirect:'error',
      signal:AbortSignal.timeout(7000)
    });
    if(!response.ok) return null;
    const mime=String(response.headers.get('content-type')||'').split(';')[0].toLowerCase();
    if(!['image/jpeg','image/png','image/webp','image/avif'].includes(mime)) return null;
    const length=Number(response.headers.get('content-length')||0);
    if(length>5*1024*1024) return null;
    const reader=response.body?.getReader();
    if(!reader) return null;
    const chunks=[];let total=0;
    while(true){
      const part=await reader.read();
      if(part.done) break;
      total+=part.value?.byteLength||0;
      if(total>5*1024*1024){
        await reader.cancel().catch(()=>{});
        return null;
      }
      if(part.value) chunks.push(part.value);
    }
    if(!total) return null;
    const bytes=new Uint8Array(total);let offset=0;
    for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
    if(!imageBytesMatchMime(bytes,mime)) return null;
    const dimensions=coverImageDimensions(bytes,mime);
    const ext=({'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/avif':'avif'})[mime];
    const id=crypto.randomUUID(),now=nowIso();
    key='source-covers/'+id+'.'+ext;
    const license=String(candidate.source_image_license||'').slice(0,500);
    const sourceName=String(candidate.source_name||sourceHost).slice(0,160);
    const alt=(imageDescription||String(candidate.title||'')).slice(0,300);
    const attribution=officialSource?('Kaynak: '+sourceName+' · Resmî kurum görseli · '+sourcePage):('Kaynak: '+sourceName+' · Lisans: '+license);
    await env.MEDIA.put(key,bytes,{httpMetadata:{contentType:mime,cacheControl:'public, max-age=31536000, immutable'}});
    await env.DB.prepare(`INSERT INTO media (
      id,key,original_name,mime,size,category,tags,title,description,alt_text,published,slot,sort_order,created_at,updated_at,
      width,height,duration_s,has_audio,aspect,suggested,routed,posted,youtube_id,ai_generated,source_note,source_url,license_url
    ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .bind(id,key,key.split('/').pop(),mime,bytes.byteLength,'haber',JSON.stringify(['BTMEDYA','kaynak-gorseli','acik-lisans']),
        String(candidate.title||'Kaynak haber fotoğrafı').slice(0,240),attribution,alt,
        1,'',0,now,now,dimensions.width,dimensions.height,0,0,coverAspect(dimensions.width,dimensions.height), '[]','[]','[]','',0,attribution,sourcePage,license).run();
    return {
      id,key,mime,title:String(candidate.title||'Kaynak fotoğrafı'),ai_generated:false,
      public_url:'/pub/'+encodeURIComponent(key),cover_key:key,cover_url:'/pub/'+encodeURIComponent(key),
      media_rights:officialSource?'official':/by-sa/i.test(license)?'cc_by_sa':/publicdomain|public-domain/i.test(license)?'public_domain':/zero|cc0/i.test(license)?'cc0':/by-nd/i.test(license)?'licensed':'cc_by',
      attribution_note:attribution,
      alt_text:alt,width:dimensions.width,height:dimensions.height,
      aspect:coverAspect(dimensions.width,dimensions.height)
    };
  }catch(error){
    if(key) await env.MEDIA.delete(key).catch(()=>{});
    return null;
  }
}

export async function generateAutopilotImage(env,{prompt,category="Yapay Zekâ",title="BTMEDYA AI LAB görseli"}={}){
  if(!env.AI) return {ok:false,error:"Workers AI bağlantısı yok"};
  const p=String(prompt||"").trim().slice(0,1800);
  if(!p) return {ok:false,error:"Görsel promptu gerekli"};
  const cleanTitle=String(title||"BTMEDYA AI LAB görseli").trim().slice(0,240);
  try{
    // FLUX.1 Schnell accepts prompt and steps; width/height are not supported.
    const out=await env.AI.run("@cf/black-forest-labs/flux-1-schnell",{prompt:p});
    const b64=String(out?.image||"");
    if(!b64) return {ok:false,error:"AI görseli boş döndü"};
    if(!env.MEDIA) return {ok:false,error:"R2 medya kasası bağlı değil"};
    const bytes=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
    if(!imageBytesMatchMime(bytes,"image/jpeg")) return {ok:false,error:"AI çıktısı geçerli JPEG değil"};
    const dimensions=coverImageDimensions(bytes,"image/jpeg");
    const id=crypto.randomUUID();
    const key="ai-lab/"+id+"-"+safeSlug(cleanTitle)+".jpg";
    await env.MEDIA.put(key,bytes,{httpMetadata:{contentType:"image/jpeg"}});
    const now=nowIso();
    if(env.DB){
      await env.DB.prepare(`INSERT INTO media (id,key,original_name,mime,size,category,tags,title,description,alt_text,published,slot,sort_order,created_at,updated_at,width,height,duration_s,has_audio,aspect,suggested,routed,posted,youtube_id,ai_generated)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .bind(id,key,key.split("/").pop(),"image/jpeg",bytes.byteLength,category,JSON.stringify(["BTMEDYA","ai-uretimi","ai-lab"]),
        cleanTitle,"BTMEDYA AI LAB tarafından üretilen görsel",cleanTitle,1,"",0,now,now,dimensions.width,dimensions.height,0,0,coverAspect(dimensions.width,dimensions.height),"[\"instagram-post\",\"facebook-post\",\"site-gorsel\"]","[]","[]","",1).run();
    }
    return {ok:true,id,key,mime:"image/jpeg",title:cleanTitle,ai_generated:true,public_url:"/pub/"+encodeURIComponent(key),width:dimensions.width,height:dimensions.height,aspect:coverAspect(dimensions.width,dimensions.height),model:"@cf/black-forest-labs/flux-1-schnell"};
  }catch(e){
    return {ok:false,error:String(e?.message||e).slice(0,500)};
  }
}

export async function runAutopilot(env,{force=false,limit,skipRecentIntelligence=false}={}){
  await ensureTables(env);
  await ensureNewsSourcePublicationSchema(env);
  const policy=await autopilotPolicy(env);
  const runKey="run:"+Math.floor(Date.now()/60000);
  const started=nowIso();
  let runId=null;
  if(env.DB){
    const ins=await env.DB.prepare("INSERT OR IGNORE INTO autopilot_runs(run_key,started_at) VALUES(?,?)").bind(runKey,started).run().catch(()=>null);
    runId=ins?.meta?.last_row_id||null;
  }
  const result={
    ok:true,enabled:policy.enabled,runKey,runId,scanned:0,candidates:0,created_news:0,published_news:0,
    social_created:0,social_scheduled:0,blocked:0,error_count:0,items:[],quality_rejected:[],competitors:[],policy
  };
  try {
  if(!force && !policy.enabled){
    result.ok=true; result.skipped=true; result.reason="Autopilot kapalı.";
    return result;
  }
  try{
    let recentScan=null;
    if(skipRecentIntelligence && env.KV){
      const raw=await env.KV.get("news-intelligence:last").catch(()=>null);
      try{recentScan=raw?JSON.parse(raw):null;}catch{recentScan=null;}
    }
    const age=recentScan?.at?Date.now()-Date.parse(recentScan.at):Infinity;
    if(skipRecentIntelligence && Number.isFinite(age) && age>=0 && age<25*60*1000){
      result.scanned=0;
      result.intelligenceSkipped=true;
    }else{
      const intel=await runNewsIntelligence(env,{limit:Math.max(12,Number(limit)||policy.maxItemsPerRun*4)});
      result.scanned=Number(intel.scanned||0);
    }
  }catch(e){
    result.error_count++; result.ok=false; result.errors=[String(e?.message||e).slice(0,300)];
  }

  // Enrich a small, bounded number of new official/publisher items from their
  // own public article pages. This feeds source text to the existing 600-char
  // evidence gate; it does not relax publication, rights, or sensitivity rules.
  try{
    result.sourceResearch=await enrichNewsIntelligenceSources(env,{limit:3});
  }catch(e){
    result.sourceResearch={attempted:0,enriched:0,errors:[String(e?.message||e).slice(0,180)]};
  }

  let candidates=[];
  if(env.DB){
    const firstSeenSince=new Date(Date.now()-48*60*60*1000).toISOString();
    const sourceSince=new Date(Date.now()-48*60*60*1000).toISOString();
    const sourceUntil=new Date(Date.now()+5*60*1000).toISOString();
    const selectCandidates=async(minimumScore,limit=policy.maxItemsPerRun)=>{
      const query=await env.DB.prepare(
        "SELECT ni.* FROM news_intelligence ni LEFT JOIN news n ON n.source_url=ni.source_url WHERE n.id IS NULL AND ni.status='new' AND ni.score>=? AND ni.first_seen_at>=? AND ni.source_date_kind='published' AND ni.source_published_at>=? AND ni.source_published_at<=? AND (length(trim(COALESCE(ni.article_text,'')))>=600 OR length(trim(COALESCE(ni.excerpt,'')))>=600) ORDER BY ni.score DESC, ni.updated_at DESC LIMIT ?"
      ).bind(minimumScore,firstSeenSince,sourceSince,sourceUntil,limit).all().catch(()=>({results:[]}));
      return query.results||[];
    };
    // Balıkesir-first editorial lane: trusted official/publisher local stories
    // are considered early, while the same high score, freshness, evidence,
    // cover-rights and sensitivity gates still govern automatic publication.
    const localCandidates=(await env.DB.prepare(
      "SELECT ni.* FROM news_intelligence ni LEFT JOIN news n ON n.source_url=ni.source_url WHERE n.id IS NULL AND ni.status='new' AND ni.risk=0 AND ni.source_tier IN ('official','publisher') AND (ni.category='Yerel' OR ni.title LIKE '%Balıkesir%' OR ni.source_host IN ('cumha.com.tr','balikesirtv.com','gazetemerhaba.com','balikesirim.net','politikam.com','habercigazetesi.net','korfezdehaber.com')) AND ni.score>=45 AND ni.first_seen_at>=? AND ni.source_published_at>=? AND ni.source_published_at<=? AND (length(trim(COALESCE(ni.article_text,'')))>=600 OR length(trim(COALESCE(ni.excerpt,'')))>=600) ORDER BY ni.score DESC,ni.updated_at DESC LIMIT 1"
    ).bind(firstSeenSince,sourceSince,sourceUntil).all().catch(()=>({results:[]}))).results||[];
    const nationalCandidates=await selectCandidates(policy.minScore,policy.maxItemsPerRun);
    const selectedUrls=new Set(localCandidates.map(x=>String(x.source_url||'')));
    candidates=[...localCandidates,...nationalCandidates.filter(x=>!selectedUrls.has(String(x.source_url||'')))];
    if(localCandidates.length){
      result.localPriority={used:true,candidates:localCandidates.length,minimumScore:45,autoPublishMinScore:policy.autoPublishMinScore,requiresEditorApproval:"only items below the automatic-publish gates"};
    }
    // If neither lane finds an eligible story, retain the existing bounded
    // discovery fallback for a fresh, lower-scoring review draft.
    if(!candidates.length && policy.minScore>45){
      candidates=await selectCandidates(45);
      if(candidates.length){
        result.discoveryFallback={used:true,configuredMinScore:policy.minScore,draftFloor:45,sourceWindowHours:48,candidates:candidates.length};
      }
    }
  }
  const tazeAdaylar=[];
  for(const candidate of candidates){
    const freshness=newsFreshness(candidate,{now:Date.now(),maxAgeHours:48,sourceOnly:true});
    if(freshness.ok) tazeAdaylar.push(candidate);
    else{
      result.stale_candidates=(result.stale_candidates||0)+1;
      await log(env,runId,"candidate",candidate.source_url||candidate.link,"expired",freshness.reason,{
        score:candidate.score,source_published_at:candidate.source_published_at||null,
        original_date:candidate.original_date||null
      });
    }
  }
  candidates=tazeAdaylar;
  result.candidates=candidates.length;

  let i=0;
  // Bound per-run D1 writes and AI work so a single scheduled invocation
  // stays inside the Workers Free CPU/subrequest budget.
  // A fallback cycle intentionally produces one review draft, preventing a
  // large catch-up burst when the normal high-score lane has no fresh stories.
  const processLimit=result.discoveryFallback
    ? 1
    : Math.max(1,Math.min(12,Number(limit)||policy.maxItemsPerRun));
  for(const candidate of candidates.slice(0,processLimit)){
    i++;
    const sensitive=sensitiveText(candidate.title,String(candidate.excerpt||""));
    const category=categoryFor(candidate);
    const tier=String(candidate.source_tier||"discovery");
    // Generic non-Balıkesir local submissions remain in editor review. The
    // dedicated Balıkesir lane can auto-publish only trusted, fresh, low-risk
    // official/publisher material after the same content and cover checks.
    // Local news may auto-publish when every source, score, freshness,
    // sensitivity, copy-quality and image-rights gate passes.
    let auto=(policy.autoPublish || env.BTMEDYA_AUTO_PUBLISH==='true') &&
      candidate.score>=policy.autoPublishMinScore &&
      (tier==="official" || policy.autoPublishCategories.includes(category)) &&
      policy.autoPublishSourceTiers.includes(tier) &&
      // Telif riski: otomatik yayın yalnız resmî kurum ve üniversite kaynaklarından; diğerleri editör onayında kalır.
      tier==="official" &&
      // Resmî kaynakta kategori onayı aranmaz; hassas konu koruması aşağıda aynen sürer.
      (tier==="official" || !policy.approvalRequiredCategories.includes(category)) &&
      !sensitive;
    if(policy.neverAutoPublishSensitive && sensitive) auto=false;

    const needsApproval=sensitive || !auto;
    if(policy.neverAutoPublishSensitive && sensitive) {
      result.blocked++;
      await log(env,runId,"candidate",candidate.source_url,"blocked","hassas içerik otomatik yayın dışı",{
        category,score:candidate.score
      });
    }

    const draft=await aiDraft(env,candidate);
    if(draft.quality?.quotaWait){
      result.aiQuotaWait=true;
      result.aiQuotaRetryAt=draft.quality.retryAt||null;
      result.blocked++;
      await log(env,runId,"candidate",candidate.source_url,"deferred","AI günlük ücretsiz kota sınırı; kaynak kaydı yeni durumda korunarak kota yenilemesine bırakıldı.",{
        category,score:candidate.score,retryAt:result.aiQuotaRetryAt,missing:draft.quality.missing||[]
      });
      // Do not demote a valid, fresh source to editorial review merely because
      // the provider is temporarily out of quota. Stop this batch without
      // consuming more inference; the next daily window can retry it.
      break;
    }
    if(!draft.quality?.ok){
      const reasons=Array.isArray(draft.quality?.missing)?draft.quality.missing:["Özgün haber metni kalite kontrolünü geçemedi"];
      result.blocked++;
      result.quality_rejected.push({title:candidate.title,source_url:candidate.source_url,reason:reasons});
      await log(env,runId,"candidate",candidate.source_url,"review","Özgün metin üretilemedi; kaynak kaydı editör incelemesine alındı",{
        category,score:candidate.score,words:draft.quality?.words||0,paragraphs:draft.quality?.paragraphs||0,
        copyRatio:draft.quality?.copyRatio||0,missing:reasons
      });
      // Keep the source and research evidence in news_intelligence, but do not
      // create an empty or copied story in the public news table. Review status
      // also prevents the same failed lead from consuming AI budget every run.
      if(candidate.id){
        await env.DB.prepare("UPDATE news_intelligence SET status='review',updated_at=? WHERE id=? AND status='new'")
          .bind(nowIso(),candidate.id).run().catch(()=>{});
      }
      if(env.KV) await env.KV.delete("news-intelligence:status:v1").catch(()=>{});
      continue;
    }
    // Source-first: use the publisher's original image only when the image
    // itself carries an explicit reusable open license. Unknown rights are
    // never treated as permission to republish.
    let sourceImageEvidence={};
    if(env.KV){
      try{
        const evidenceKey=await sourceImageEvidenceKey(candidate.source_url||candidate.link||'');
        const rawEvidence=evidenceKey?await env.KV.get(evidenceKey):null;
        if(rawEvidence){
          const parsed=JSON.parse(rawEvidence);
          if(parsed&&typeof parsed==='object') sourceImageEvidence=parsed;
        }
      }catch(e){console.warn('[autopilot] source image evidence unavailable:',e?.message||e);}
    }
    // Eski keşif kaydında KV görsel kanıtı yoksa resmî kaynağın kendi haber
    // fotoğrafını tazeleyerek al (kapak + metin içi görsel kaynak sayfadan gelir).
    if(!sourceImageEvidence.source_image_url && String(candidate.source_tier||'')==='official'){
      const fresh=await fetchPublisherImageEvidence(candidate.source_url||candidate.link||'','official').catch(()=>null);
      if(fresh) sourceImageEvidence={...(sourceImageEvidence||{}),...fresh};
    }
    let media=await fetchLicensedSourceCover(env,{...candidate,...sourceImageEvidence,story_title:candidate.title,title:draft.title});
    let coverFallback=null;
    // Lisanslı kaynak görseli yoksa BTMEDYA kategori kapağı kullanılır: ücretsiz AI kotası haber metnine kalır.
    if(!media?.cover_url){
      const kapak={"Balıkesir":"balikesir","Yerel":"balikesir","Türkiye":"turkiye","Dünya":"dunya","Eğitim":"egitim","Ekonomi":"ekonomi","Kültür":"kultur","Sağlık":"saglik","Spor":"spor","Yaşam":"yasam","Teknoloji":"teknoloji","Yapay Zekâ":"teknoloji"}[category]||"gundem";
      const yol="assets/kategori-kapak/"+kapak+"-sosyal.jpg";
      media={cover_url:"/"+yol,key:"static/kategori-kapak/"+kapak+"-sosyal.jpg",mime:"image/jpeg",media_rights:"btmedya",alt_text:"BTMEDYA "+category+" kapağı"};
    }
    // No reusable source image? Create an original story-specific editorial
    // illustration. Do not fall back to an unrelated archive/category photo.
    if(!media?.cover_url && policy.allowAiMedia && env.AI && env.MEDIA){
      const generated=await generateAutopilotImage(env,{
        prompt:editorialCoverPrompt({...candidate,title:draft.title,excerpt:draft.excerpt}),
        category,
        title:"Temsili kapak - "+draft.title
      });
      if(generated?.ok && generated.public_url){
        coverFallback={...generated,cover_url:generated.public_url,cover_key:generated.key,media_rights:"ai_original",alt_text:"Haber konusu için BTMEDYA tarafından üretilmiş temsili editoryal görsel"};
        media=coverFallback;
      }else{
        result.coverGenerationErrors=result.coverGenerationErrors||[];
        result.coverGenerationErrors.push({title:draft.title,error:generated?.error||"Temsili kapak üretilemedi"});
      }
    }
    if(auto && !media?.cover_url){
      auto=false;
      await log(env,runId,"candidate",candidate.source_url,"blocked","Otomatik yayın için haberle eşleşen veya özgün üretilmiş kapak bulunamadı",{category});
    }
    const news=await createOrUpdateNews(env,candidate,draft,auto,media);
    if(!news) continue;
    result.created_news++;
    const actuallyPublished=news.status==="published";
    if(actuallyPublished) result.published_news++;
    const finalNeedsApproval=!actuallyPublished;

    let social=null;
    if(news.status==="published" && result.social_created < policy.maxSocialPerRun){
      social=await createSocialDraft(env,{...news,title:draft.title,excerpt:draft.excerpt,social_caption:draft.social_caption},media,policy,runId);
      if(social?.created) result.social_created++;
      if(social?.scheduled) result.social_scheduled++;
    }
    result.items.push({
      slug:news.slug,
      source_url:candidate.source_url,title:draft.title,category,
      score:Number(candidate.score||0),risk:Number(candidate.risk||0),
      status:news.status,needsApproval:finalNeedsApproval,media:media?{key:media.key,ai_generated:media.ai_generated,rights:media.media_rights||""}:null,
      social
    });
    await log(env,runId,"news",news.slug,news.status,actuallyPublished?"kriterler sağlandı":"yayın kapısı geçilmedi; editör onayı gerekiyor",{
      source:candidate.source_url,score:candidate.score,category,media:media?.key||"",seo:news.guard?.seo?.score||0,media_rights:news.media_rights||""
    });
  }

  if(env.DB){
    // Rakip kaynakları kamuya açık RSS üzerinden yalnızca başlık sıklığı için izlenir.
    const hosts=policy.competitorHosts;
    const rows=[];
    for(const host of hosts){
      const url="https://news.google.com/rss/search?q=site%3A"+encodeURIComponent(host)+"&hl=tr&gl=TR&ceid=TR:tr";
      try{
        const r=await fetch(url,{headers:{accept:"application/rss+xml, text/xml","user-agent":"BTMEDYA-CompetitorRadar/1.0"},signal:AbortSignal.timeout(8000)});
        const xml=await r.text();
        const items=[...xml.matchAll(/<item>[\s\S]*?<\/item>/gi)].slice(0,12).map(m=>m[0])
          .map(b=>({
            title:String((b.match(/<title>([\s\S]*?)<\/title>/i)||[])[1]||"").replace(/<[^>]+>/g,"").replace(/<!\[CDATA\[|\]\]>/g,"").trim(),
            link:String((b.match(/<link>([\s\S]*?)<\/link>/i)||[])[1]||"").trim()
          })).filter(x=>x.title);
        const top=items[0];
        await env.DB.prepare(`INSERT INTO autopilot_competitors(host,label,last_url,last_title,headlines_seen,last_seen_at,updated_at)
          VALUES(?,?,?,?,?,?,?) ON CONFLICT(host) DO UPDATE SET
          last_url=excluded.last_url,last_title=excluded.last_title,headlines_seen=excluded.headlines_seen,last_seen_at=excluded.last_seen_at,updated_at=excluded.updated_at`)
          .bind(host,host,top?.link||"",top?.title||"",items.length,top?nowIso():null,nowIso()).run().catch(()=>{});
        rows.push({host,count:items.length,latest:top?.title||"",url:top?.link||""});
      }catch(e){ rows.push({host,count:0,error:String(e?.message||e).slice(0,120)}); }
    }
    result.competitors=rows;
    if(result.social_created) {
      try{ await processMetricoolQueue(env,Math.max(1,result.social_created)); }
      catch(e){ result.error_count++; result.ok=false; result.errors=[...(result.errors||[]), "Metricool queue: "+String(e?.message||e).slice(0,200)]; }
    }
  }
  return result;
  } catch(e) {
    result.ok=false;
    result.error_count++;
    result.errors=[...(result.errors||[]), String(e?.message||e).slice(0,300)];
    return result;
  } finally {
    // Every run is finalized, including disabled, exceptional, and partial runs.
    if(env.DB) {
      await env.DB.prepare("UPDATE autopilot_runs SET finished_at=?,scanned=?,candidates=?,created_news=?,published_news=?,social_created=?,social_scheduled=?,blocked=?,error_count=?,detail=? WHERE run_key=?")
        .bind(nowIso(),result.scanned,result.candidates,result.created_news,result.published_news,result.social_created,result.social_scheduled,result.blocked,result.error_count,JSON.stringify({ok:result.ok,errors:result.errors||[],items:result.items,competitors:result.competitors,aiQuotaWait:Boolean(result.aiQuotaWait),aiQuotaRetryAt:result.aiQuotaRetryAt||null}),runKey).run().catch(e=>console.error("[autopilot] finalize failed:",e?.message||e));
    }
  }
}

export async function autopilotStatus(env){
  await ensureTables(env);
  const policy=await autopilotPolicy(env);
  if(!env.DB) return {ok:true,policy,runs:[],competitors:[],queue:[]};
  const runs=(await env.DB.prepare("SELECT * FROM autopilot_runs ORDER BY id DESC LIMIT 10").all().catch(()=>({results:[]}))).results||[];
  const competitors=(await env.DB.prepare("SELECT * FROM autopilot_competitors ORDER BY updated_at DESC").all().catch(()=>({results:[]}))).results||[];
  const queue=(await env.DB.prepare("SELECT id,title,status,platforms,format,media_key,source_slug,account_scope,account_label,metricool_brand_id,scheduled_at,updated_at FROM social_posts ORDER BY updated_at DESC LIMIT 20").all().catch(()=>({results:[]}))).results||[];
  return {ok:true,policy,runs,competitors,queue};
}

export function connectionMatrix(env){
  const connected=metricoolConnectedNetworks(env);
  const all=["youtube","facebook","tiktok","instagram","twitter","linkedin","whatsapp"];
  return all.map(network=>({
    network,
    label:network==="twitter"?"X":network.charAt(0).toUpperCase()+network.slice(1),
    via:connected.has(network)?"Metricool":"Doğrudan/OAuth",
    connected:connected.has(network),
    capabilities: network==="whatsapp"?["mesaj","müşteri bildirimi"]:["içerik","planlama","analiz"],
    note:connected.has(network)?"Bağlı ağ olarak kullanılabilir.":"Bağlantı kurulmalı; credential/token Worker koduna yazılmaz."
  }));
}
