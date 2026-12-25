const DATE_TR = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/;
const DATE_WORD_TR = /^(\d{1,2})\s+(ocak|subat|şubat|mart|nisan|mayis|mayıs|haziran|temmuz|agustos|ağustos|eylul|eylül|ekim|kasim|kasım|aralik|aralık)\s+(\d{4})$/i;
const MONTHS = new Map([
  ["ocak",1],["subat",2],["şubat",2],["mart",3],["nisan",4],["mayis",5],["mayıs",5],
  ["haziran",6],["temmuz",7],["agustos",8],["ağustos",8],["eylul",9],["eylül",9],
  ["ekim",10],["kasim",11],["kasım",11],["aralik",12],["aralık",12]
]);

const NEWS_SOURCE_SCHEMA_KEY="schema:news-source-publication:v1";

export async function ensureNewsSourcePublicationSchema(env){
  if(!env?.DB) return false;
  if(env.KV && await env.KV.get(NEWS_SOURCE_SCHEMA_KEY).catch(()=>null)) return true;
  let columns=(await env.DB.prepare("PRAGMA table_info(news)").all().catch(()=>({results:[]}))).results||[];
  if(!columns.length) return false;
  if(!columns.some(column=>String(column.name)==="source_date_kind")){
    try{
      await env.DB.prepare("ALTER TABLE news ADD COLUMN source_date_kind TEXT NOT NULL DEFAULT 'unknown'").run();
    }catch(error){
      columns=(await env.DB.prepare("PRAGMA table_info(news)").all().catch(()=>({results:[]}))).results||[];
      if(!columns.some(column=>String(column.name)==="source_date_kind")) throw error;
    }
  }
  if(env.KV) await env.KV.put(NEWS_SOURCE_SCHEMA_KEY,"1",{expirationTtl:86400}).catch(()=>{});
  return true;
}

export function parseNewsDate(value) {
  if (value instanceof Date) {
    const time = value.getTime();
    return Number.isFinite(time) ? time : NaN;
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    const time = value < 1e12 ? value * 1000 : value;
    return Number.isFinite(time) ? time : NaN;
  }
  const raw = String(value ?? "").trim();
  if (!raw) return NaN;
  // Parse day-first Turkish numeric formats before Date.parse, whose
  // interpretation of slash-separated dates can depend on US month/day order.
  const numeric = raw.match(DATE_TR);
  if (numeric) {
    const [, dayText, monthText, yearText, hourText="12", minuteText="0", secondText="0"] = numeric;
    const day=Number(dayText), month=Number(monthText), year=Number(yearText);
    const hour=Number(hourText), minute=Number(minuteText), second=Number(secondText);
    if(month<1||month>12||day<1||day>31||hour>23||minute>59||second>59) return NaN;
    const timestamp=Date.UTC(year,month-1,day,hour,minute,second);
    const check=new Date(timestamp);
    if(check.getUTCFullYear()!==year||check.getUTCMonth()!==month-1||check.getUTCDate()!==day) return NaN;
    return timestamp;
  }
  const words = raw.toLocaleLowerCase("tr-TR").match(DATE_WORD_TR);
  if (words) {
    const [, dayText, monthName, yearText] = words;
    const month=MONTHS.get(monthName), day=Number(dayText), year=Number(yearText);
    if(!month||day<1||day>31) return NaN;
    const timestamp=Date.UTC(year,month-1,day,12);
    const check=new Date(timestamp);
    if(check.getUTCFullYear()!==year||check.getUTCMonth()!==month-1||check.getUTCDate()!==day) return NaN;
    return timestamp;
  }
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : NaN;
}

/** The source/original date wins over CMS edit and scheduling timestamps. */
export function sourcePublicationTime(record={}, {sourceOnly=false}={}) {
  // Automatic publishing requires provenance, not merely a date-shaped field.
  // Legacy news.original_date may have been copied from RSS updated/lastmod.
  if(sourceOnly && String(record?.source_date_kind||"").toLowerCase()!=="published")
    return {timestamp:NaN,field:""};
  // CMS publication/edit times are display fallbacks, not proof of when the source story first appeared.
  const candidates = [
    ["original_date", record.original_date],
    ["source_published_at", record.source_published_at],
    ...(sourceOnly ? [] : [["published_at", record.published_at]])
  ];
  for (const [field, value] of candidates) {
    const timestamp = parseNewsDate(value);
    if (Number.isFinite(timestamp)) return { timestamp, field };
  }
  return { timestamp: NaN, field: "" };
}

export function newsFreshness(record={}, {now=Date.now(), maxAgeHours=48, futureToleranceMinutes=5, sourceOnly=false}={}) {
  const source = sourcePublicationTime(record,{sourceOnly});
  if (!Number.isFinite(source.timestamp)) {
    return {ok:false, reason:"Yayın/kaynak tarihi bulunamadı; otomatik yayın güvenli değil.", ageHours:null, sourceAt:null, sourceField:""};
  }
  const ageHours = (now - source.timestamp) / 3600000;
  if (ageHours < -(futureToleranceMinutes/60)) {
    return {ok:false, reason:"Kaynak yayın tarihi gelecekte görünüyor; otomatik yayın durduruldu.", ageHours, sourceAt:new Date(source.timestamp).toISOString(), sourceField:source.field};
  }
  if (ageHours > maxAgeHours) {
    return {ok:false, reason:`Haber ${Math.floor(ageHours)} saatlik; ${maxAgeHours} saat sınırını aşıyor.`, ageHours, sourceAt:new Date(source.timestamp).toISOString(), sourceField:source.field};
  }
  return {ok:true, reason:"Güncel haber", ageHours:Math.max(0,ageHours), sourceAt:new Date(source.timestamp).toISOString(), sourceField:source.field};
}

const IMAGE_STOP_WORDS = new Set([
  "haber","haberi","haberler","gundem","son","dakika","turkiye","balikesir","icin","ile","gore",
  "olarak","bir","ve","da","de","mi","mu","bu","su","olan","genel","mudurlugu","mudurluk",
  "isletmesi","merkezi","baskanligi","bakanligi","kurumu","kurulus","sirket","sirketler",
  "tarafindan","yeni","yapti","yapacak","yapildi","oldu","olacak","acildi","aciyor","basladi",
  "devam","ediyor","aciklama","duyurdu","duyuruldu","sonrasi","icin"
]);

export function storyImageTokens(value) {
  return new Set(String(value ?? "")
    .toLocaleLowerCase("tr-TR")
    .replace(/ı/g,"i").replace(/İ/g,"i").replace(/ğ/g,"g").replace(/ü/g,"u").replace(/ş/g,"s").replace(/ö/g,"o").replace(/ç/g,"c")
    .normalize("NFKD").replace(/[\u0300-\u036f]/g,"")
    .replace(/[^a-z0-9]+/g," ")
    .trim().split(/\s+/)
    .filter(token=>token.length>=3 && !IMAGE_STOP_WORDS.has(token)));
}

/** Reject broad/category/stock images unless their description names the story. */
export function storyImageMatchesText(imageDescription, storyTitle, {minOverlap=2}={}) {
  const image = storyImageTokens(imageDescription);
  const story = storyImageTokens(storyTitle);
  if (image.size < minOverlap || story.size < minOverlap) return false;
  let overlap = 0;
  for (const token of story) if (image.has(token)) overlap++;
  return overlap >= minOverlap;
}
