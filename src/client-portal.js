/* BTMEDYA Yapay Zekâ Çalışma Alanı — müşteri portalı.
 *
 * Müşteri, admin panelinden üretilen erişim bağlantısıyla (/yapay-zeka/?t=...)
 * kendi çalışma alanını açar. Bağlantı bir kez oluşturulur, token D1'de yalnız
 * SHA-256 özetiyle tutulur; her istek yalnız o müşterinin client_id'sine kapsanır.
 *
 * Maliyet politikası: ücretsiz çalışır. Workers AI (env.AI) + D1 dışında
 * servis gerekmez; harici abonelik ya da API anahtarı yoktur.
 *
 * Rotalar:
 *   GET  /api/client-portal/session                → çalışma alanı + modüller + içerikler
 *   POST /api/client-portal/generate               → AI ile içerik taslağı
 *   POST /api/client-portal/content/<id>/decision  → onay / revizyon / ret
 *
 * Admin tarafı (sales-router.js) /api/client-hub/workspace/<id>/portal-link
 * ucuyla bağlantı üretir ve bu modüldeki yeniPortalBaglantisi() yardımcısını çağırır.
 */
const json=(d,s=200)=>new Response(JSON.stringify(d),{status:s,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});

const clean=(v,n=500)=>String(v??'').trim().slice(0,n);

const base64url=v=>btoa(String.fromCharCode(...new Uint8Array(v))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');

async function sha256Hex(value){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(String(value)));
  return Array.from(new Uint8Array(bytes)).map(x=>x.toString(16).padStart(2,'0')).join('');
}

function randomToken(){
  const bytes=new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return base64url(bytes);
}

const jsonArray=v=>{try{const x=JSON.parse(String(v||'[]'));return Array.isArray(x)?x:[]}catch{return[]}};
const jsonObj=v=>{try{const x=JSON.parse(String(v||'{}'));return x&&typeof x==='object'&&!Array.isArray(x)?x:{}}catch{return{}}};

/* Altı uzman modülü: anahtar → varsayılan açık. */
export const PORTAL_MODULLERI=['social','visibility','seo','ads','studio','comments'];

export function portalModulleri(modulesJson){
  const raw=jsonObj(modulesJson);
  const out={};
  for(const k of PORTAL_MODULLERI) out[k]=raw[k]!==false;
  return out;
}

export async function ensurePortalTables(env){
  if(!env?.DB)return;
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS client_portal_tokens (id TEXT PRIMARY KEY,client_id TEXT NOT NULL,token_hash TEXT NOT NULL UNIQUE,label TEXT NOT NULL DEFAULT '',expires_at TEXT NOT NULL,revoked_at TEXT,created_at TEXT NOT NULL,last_used_at TEXT,FOREIGN KEY(client_id) REFERENCES client_workspaces(id) ON DELETE CASCADE)`).run().catch(()=>{});
  await env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_client_portal_tokens_client ON client_portal_tokens(client_id)`).run().catch(()=>{});
  // modules_json eski veritabanlarında olmayabilir; CREATE TABLE IF NOT EXISTS yeni kurupta zaten var olur.
  await env.DB.prepare(`ALTER TABLE client_workspaces ADD COLUMN modules_json TEXT NOT NULL DEFAULT '{}'`).run().catch(()=>{});
}

/* Yeni erişim bağlantısı üretir; eski bağlantıları iptal eder.
   Token yalnız bu çağrının dönüşünde görünür — D1'e yalnız özeti yazılır. */
export async function yeniPortalBaglantisi(env,clientId,gun=180){
  await ensurePortalTables(env);
  const simdi=new Date(), exp=new Date(simdi.getTime()+gun*86400000);
  const token=randomToken(), hash=await sha256Hex(token);
  await env.DB.prepare('UPDATE client_portal_tokens SET revoked_at=? WHERE client_id=? AND revoked_at IS NULL').bind(simdi.toISOString(),clientId).run();
  await env.DB.prepare('INSERT INTO client_portal_tokens(id,client_id,token_hash,label,expires_at,revoked_at,created_at,last_used_at) VALUES(?,?,?,?,?,?,?,?)')
    .bind(crypto.randomUUID(),clientId,hash,'portal',exp.toISOString(),null,simdi.toISOString(),null).run();
  return {token,expires_at:exp.toISOString()};
}

function tokenAl(request){
  const h=request.headers.get('x-portal-token')||'';
  const m=String(request.headers.get('authorization')||'').match(/^Bearer\s+(.+)$/i);
  const t=(h|| (m?m[1]:'')).trim();
  return t.length>=40?t:'';
}

export async function clientPortalApi(request,env,url){
  if(!url.pathname.startsWith('/api/client-portal/')) return null;
  if(!env.DB) return json({ok:false,error:'D1 veritabanı bağlı değil'},503);
  await ensurePortalTables(env);

  const token=tokenAl(request);
  if(!token) return json({ok:false,error:'Erişim bağlantısı gerekli. Yönetim panelinden müşteri erişim bağlantınızı alın.'},401);
  const hash=await sha256Hex(token);
  const row=await env.DB.prepare(`SELECT t.id token_id,t.expires_at,t.revoked_at,c.id,c.name,c.slug,c.sector,c.website_url,c.logo_url,c.brand_voice,c.services_json,c.modules_json,c.automation_enabled,c.social_management_enabled,c.web_management_enabled,c.ads_management_enabled
    FROM client_portal_tokens t JOIN client_workspaces c ON c.id=t.client_id WHERE t.token_hash=?`).bind(hash).first();
  if(!row) return json({ok:false,error:'Erişim bağlantısı bulunamadı'},404);
  if(row.revoked_at) return json({ok:false,error:'Bu erişim bağlantısı iptal edilmiş'},410);
  if(new Date(row.expires_at).getTime()<Date.now()) return json({ok:false,error:'Erişim bağlantısının süresi dolmuş'},410);

  const clientId=row.id;
  await env.DB.prepare('UPDATE client_portal_tokens SET last_used_at=? WHERE id=?').bind(new Date().toISOString(),row.token_id).run().catch(()=>{});

  if(url.pathname==='/api/client-portal/session' && request.method==='GET'){
    const [contentQ,accountQ,strategyQ]=await Promise.all([
      env.DB.prepare('SELECT id,title,content_type,engine,brief,body,media_key,preview_json,status,client_approved,published_at,created_at,updated_at FROM client_content WHERE client_id=? ORDER BY updated_at DESC LIMIT 100').bind(clientId).all().catch(()=>({results:[]})),
      env.DB.prepare('SELECT id,network,handle,profile_url,active FROM client_social_accounts WHERE client_id=? AND active=1 ORDER BY network').bind(clientId).all().catch(()=>({results:[]})),
      env.DB.prepare('SELECT positioning,content_pillars_json,approval_required,autopublish_enabled FROM client_strategies WHERE client_id=?').bind(clientId).first().catch(()=>null)
    ]);
    const contents=(contentQ.results||[]).map(x=>({...x,preview:jsonObj(x.preview_json)}));
    const accounts=accountQ.results||[];
    return json({ok:true,client:{id:clientId,name:row.name,slug:row.slug,sector:row.sector,website_url:row.website_url,logo_url:row.logo_url,brand_voice:row.brand_voice},
      modules:portalModulleri(row.modules_json),
      socialAccounts:accounts.map(x=>({network:x.network,handle:x.handle,profile_url:x.profile_url})),
      strategy:strategyQ?{positioning:strategyQ.positioning||'',content_pillars:jsonArray(strategyQ.content_pillars_json),approval_required:strategyQ.approval_required!==0,autopublish_enabled:Boolean(strategyQ.autopublish_enabled)}:null,
      contents,
      stats:{contents:contents.length,approved:contents.filter(x=>Number(x.client_approved)===1).length,published:contents.filter(x=>['published','yayinlandi'].includes(String(x.status))).length,socialAccounts:accounts.length},
      expires_at:row.expires_at});
  }

  const decision=url.pathname.match(/^\/api\/client-portal\/content\/([^/]+)\/decision$/);
  if(decision && request.method==='POST'){
    const contentId=clean(decision[1],120);
    const item=await env.DB.prepare('SELECT id,client_id FROM client_content WHERE id=?').bind(contentId).first();
    if(!item || item.client_id!==clientId) return json({ok:false,error:'İçerik bulunamadı'},404);
    const b=await request.json().catch(()=>({}));
    const karar=String(b.decision||'').toLowerCase();
    if(!['approved','revision','rejected'].includes(karar)) return json({ok:false,error:'Geçersiz karar'},400);
    const comment=clean(b.comment,2000);
    const status=karar==='approved'?'approved':karar==='revision'?'revision_requested':'rejected';
    const onay=karar==='approved'?1:0, now=new Date().toISOString();
    await env.DB.prepare('UPDATE client_content SET status=?,client_approved=?,updated_at=? WHERE id=? AND client_id=?').bind(status,onay,now,contentId,clientId).run();
    await env.DB.prepare('INSERT INTO client_review_events(id,content_id,decision,comment,created_at) VALUES(?,?,?,?,?)').bind(crypto.randomUUID(),contentId,karar,comment,now).run().catch(()=>{});
    return json({ok:true,decision:karar,status,message:karar==='approved'?'İçerik onaylandı.':karar==='revision'?'Revizyon talebi iletildi.':'İçerik reddedildi.'});
  }

  if(url.pathname==='/api/client-portal/generate' && request.method==='POST'){
    const client=await env.DB.prepare('SELECT * FROM client_workspaces WHERE id=? AND status=\'active\'').bind(clientId).first();
    if(!client) return json({ok:false,error:'Müşteri çalışma alanı bulunamadı'},404);
    if(!env.AI) return json({ok:false,error:'AI üretim servisi yapılandırılmadı'},503);
    const strategy=await env.DB.prepare('SELECT * FROM client_strategies WHERE client_id=?').bind(clientId).first().catch(()=>null);
    const body=await request.json().catch(()=>({}));
    const brief=clean(body.brief,3000);
    if(brief.length<10) return json({ok:false,error:'Kısa bir brief yazın (en az 10 karakter)'},400);
    const type=clean(body.content_type||'social',40);
    const platform=clean(body.platform||'instagram',30);
    let pillars=[],visual={},publishing={},template={};
    try{pillars=jsonArray(strategy?.content_pillars_json)}catch{}
    try{visual=jsonObj(strategy?.visual_rules_json)}catch{}
    try{publishing=jsonObj(strategy?.publishing_rules_json)}catch{}
    try{template=jsonObj(strategy?.ai_template_json)}catch{}
    let generated={};
    try{
      const prompt=[
        'BTMEDYA müşteri içerik üretim motorusun.',
        'Müşterinin marka stratejisine sadık kal. Kaynakta olmayan özel bilgi, başarı, istatistik veya müşteri yorumu uydurma.',
        'Yalnız brief ve stratejiyle verilen bilgilerle üret.',
        'Türkçe JSON döndür: title, caption, creative_brief, cta, seo_title, seo_description, hashtags.',
        'İçerik tipi: '+type,
        'Platform: '+platform,
        'Müşteri: '+String(client.name||'').slice(0,180),
        'Sektör: '+String(client.sector||'').slice(0,120),
        'Marka dili: '+String(client.brand_voice||'').slice(0,1000),
        'Konumlandırma: '+String(strategy?.positioning||'').slice(0,1000),
        'İçerik sütunları: '+JSON.stringify(pillars),
        'Görsel kuralları: '+JSON.stringify(visual),
        'Yayın kuralları: '+JSON.stringify(publishing),
        'Filtrelenmiş AI şablonu: '+JSON.stringify(template),
        'Brief: '+brief
      ].join('\n');
      const out=await env.AI.run('@cf/openai/gpt-oss-120b',{messages:[
        {role:'system',content:'Yalnız JSON döndür. Gerçek dışı bilgi ekleme. Marka stratejisini bozma.'},
        {role:'user',content:prompt}
      ],max_tokens:1200,temperature:0.35});
      const raw=String(out?.response||out?.output_text||'').trim();
      const m=raw.match(/\{[\s\S]*\}/); if(m) generated=JSON.parse(m[0]);
    }catch{}
    const id=crypto.randomUUID(), now=new Date().toISOString();
    const title=clean(generated.title||brief.slice(0,240),240);
    const caption=clean(generated.caption||brief,5000);
    const payload={
      title,content_type:type,engine:'btmedya-ai',brief,
      body:JSON.stringify({caption,creative_brief:generated.creative_brief||'',cta:generated.cta||'',seo_title:generated.seo_title||'',seo_description:generated.seo_description||'',hashtags:Array.isArray(generated.hashtags)?generated.hashtags:[]}),
      preview:{platform,type,title,caption,ai:true,approval_required:strategy?.approval_required!==0},
      media_key:'',status:'draft',client_approved:0,published_at:null,created_at:now,updated_at:now
    };
    await env.DB.prepare('INSERT INTO client_content(id,client_id,title,content_type,engine,brief,body,media_key,preview_json,status,client_approved,published_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
      .bind(id,clientId,payload.title,type,'btmedya-ai',brief,payload.body,'',JSON.stringify(payload.preview),payload.status,0,null,now,now).run();
    return json({ok:true,id,item:{...payload,preview:payload.preview,client_approved:0}});
  }

  return json({ok:false,error:'Not found'},404);
}
