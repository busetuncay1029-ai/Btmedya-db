/* BTMEDYA Haber Havuzu: external AI intake + one-screen editorial radar.
 * Intake is never an auto-publish path. Existing news_intelligence/news tables remain
 * the canonical discovery/publication layers; this table only preserves provenance.
 */
const json = (data, status=200) => new Response(JSON.stringify(data), {
  status,
  headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}
});

const now = () => new Date().toISOString();
const clean = (value, max) => String(value ?? '').trim().slice(0, max);
const wordCount = value => clean(value, 250000).split(/\s+/).filter(Boolean).length;
const slugify = value => clean(value, 240).toLocaleLowerCase('tr-TR')
  .replace(/[ıİ]/g,'i').replace(/[şŞ]/g,'s').replace(/[ğĞ]/g,'g')
  .replace(/[üÜ]/g,'u').replace(/[öÖ]/g,'o').replace(/[çÇ]/g,'c')
  .normalize('NFKD').replace(/[\u0300-\u036f]/g,'')
  .replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,150) || 'haber';

async function ensure(env) {
  if (!env.DB) return false;
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS haber_havuzu_intake (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    intake_key TEXT NOT NULL UNIQUE,
    provider TEXT NOT NULL DEFAULT 'manual',
    external_id TEXT NOT NULL DEFAULT '',
    title TEXT NOT NULL,
    excerpt TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'Gündem',
    source_url TEXT NOT NULL DEFAULT '',
    source_name TEXT NOT NULL DEFAULT '',
    media_rights TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'review',
    radar_json TEXT NOT NULL DEFAULT '{}',
    news_id INTEGER,
    error TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`).run();
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_haber_havuzu_status_updated ON haber_havuzu_intake(status,updated_at DESC)').run();
  return true;
}

function keyOf(body) {
  const provider=clean(body.provider||'manual',40).toLowerCase();
  const external=clean(body.external_id,240);
  const source=clean(body.source_url,2000);
  return `${provider}:${external || source || slugify(body.title)}`.slice(0,240);
}

function radarFor(item, published=false) {
  const title=clean(item.title,240), excerpt=clean(item.excerpt,1200), body=clean(item.body,250000);
  const checks=[
    {key:'title',label:'Başlık',ok:title.length>=10&&title.length<=90,detail:`${title.length} karakter`},
    {key:'source',label:'Kaynak URL',ok:/^https?:\/\//i.test(clean(item.source_url,2000)),detail:item.source_url?'Var':'Eksik'},
    {key:'date',label:'Tarih bağlamı',ok:Boolean(item.original_date||item.source_url),detail:item.original_date||'Kaynak üzerinden doğrulanmalı'},
    {key:'body',label:'Gövde',ok:wordCount(body)>=120,detail:`${wordCount(body)} kelime`},
    {key:'excerpt',label:'Meta/özet',ok:excerpt.length>=50&&excerpt.length<=180,detail:`${excerpt.length} karakter`},
    {key:'cover',label:'Kapak',ok:Boolean(clean(item.cover_url,2000)),detail:item.cover_url?'Var':'Eksik'},
    {key:'rights',label:'Medya hakkı',ok:Boolean(clean(item.media_rights||item.archive_note,2000)),detail:(item.media_rights||item.archive_note)?'Not var':'Hak/lisans notu eksik'},
  ];
  const score=Math.round(checks.filter(x=>x.ok).length/checks.length*100);
  const sensitive=/(iddia|saldır|gözaltı|ölüm|mahkeme|seçim|oy|sağlık|ilaç|deprem|yangın)/i.test(`${title} ${body}`);
  const status=published ? 'published' : (score>=86&&!sensitive ? 'ready_with_editor_approval' : 'needs_editorial_work');
  return {score,status,sensitive,checks,missing:checks.filter(x=>!x.ok).map(x=>x.label)};
}

async function list(env, url) {
  await ensure(env);
  const limit=Math.min(Math.max(Number(url.searchParams.get('limit'))||60,1),120);
  const status=clean(url.searchParams.get('status'),30);
  const q=clean(url.searchParams.get('q'),120);
  const args=[];
  let where='1=1';
  if(status){where+=' AND h.status=?';args.push(status)}
  if(q){where+=' AND (h.title LIKE ? OR h.source_name LIKE ? OR h.provider LIKE ?)';const like=`%${q}%`;args.push(like,like,like)}
  const intake=(await env.DB.prepare(`SELECT h.*,n.status AS news_status,n.slug AS news_slug,n.cover_url,n.published_at
    FROM haber_havuzu_intake h LEFT JOIN news n ON n.id=h.news_id WHERE ${where}
    ORDER BY h.updated_at DESC LIMIT ?`).bind(...args,limit).all().catch(()=>({results:[]}))).results||[];
  const intel=(await env.DB.prepare(`SELECT id,title,excerpt,category,source_name,source_host,source_tier,score,risk,status,first_seen_at,updated_at
    FROM news_intelligence WHERE status='new' ORDER BY score DESC,updated_at DESC LIMIT ?`).bind(Math.min(limit,50)).all().catch(()=>({results:[]}))).results||[];
  const news=(await env.DB.prepare(`SELECT id,slug,title,excerpt,body,category,cover_url,status,published_at,source_url,original_date,archive_note,updated_at
    FROM news ORDER BY updated_at DESC LIMIT ?`).bind(Math.min(limit,100)).all().catch(()=>({results:[]}))).results||[];
  const candidates=[...intake.map(x=>({...x,kind:'intake',radar:JSON.parse(x.radar_json||'{}')})),...intel.map(x=>({...x,kind:'intelligence',radar:{score:Number(x.score||0),status:x.risk?'risk_review':'discovery_candidate',missing:x.risk?['Hassas içerik: editör doğrulaması']:[]} }))];
  const published=news.filter(x=>x.status==='published').map(x=>({...x,kind:'published',radar:radarFor(x,true)}));
  return json({ok:true,generated_at:now(),stats:{intake:intake.length,intelligence:intel.length,published:published.length,needs_review:intake.filter(x=>x.status==='review').length},candidates,published,reports:intake.filter(x=>x.radar_json&&x.radar_json!=='{}').slice(0,20).map(x=>({id:x.id,title:x.title,radar:JSON.parse(x.radar_json),updated_at:x.updated_at}))});
}

async function intake(env, body) {
  await ensure(env);
  const title=clean(body.title,240);
  if(!title) return json({ok:false,error:'Başlık gerekli'},400);
  const source=clean(body.source_url,2000);
  if(source && !/^https?:\/\//i.test(source)) return json({ok:false,error:'Kaynak URL http/https olmalı'},400);
  const t=now(), key=keyOf(body);
  const values=[key,clean(body.provider||'manual',40),clean(body.external_id,240),title,clean(body.excerpt,1200),clean(body.body,200000),clean(body.category||'Gündem',100),source,clean(body.source_name,240),clean(body.media_rights,2000),'review',JSON.stringify(radarFor(body)),null,'',t,t];
  try {
    await env.DB.prepare(`INSERT INTO haber_havuzu_intake (intake_key,provider,external_id,title,excerpt,body,category,source_url,source_name,media_rights,status,radar_json,news_id,error,created_at,updated_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(intake_key) DO UPDATE SET title=excluded.title,excerpt=excluded.excerpt,body=excluded.body,category=excluded.category,source_url=excluded.source_url,source_name=excluded.source_name,media_rights=excluded.media_rights,updated_at=excluded.updated_at,error=''`).bind(...values).run();
  } catch(e) { return json({ok:false,error:'Haber adayı kaydedilemedi'},500); }
  const row=await env.DB.prepare('SELECT id,title,status,radar_json,updated_at FROM haber_havuzu_intake WHERE intake_key=?').bind(key).first();
  return json({ok:true,item:row,deduplicated:Boolean(row?.updated_at!==t)});
}

async function radar(env, body) {
  await ensure(env);
  const id=Number(body.id||0);
  if(id){
    const row=await env.DB.prepare('SELECT * FROM haber_havuzu_intake WHERE id=?').bind(id).first();
    if(!row) return json({ok:false,error:'Havuz kaydı bulunamadı'},404);
    const report=radarFor(row);
    await env.DB.prepare('UPDATE haber_havuzu_intake SET radar_json=?,updated_at=? WHERE id=?').bind(JSON.stringify(report),now(),id).run();
    return json({ok:true,report});
  }
  const rows=(await env.DB.prepare("SELECT * FROM haber_havuzu_intake WHERE status='review' ORDER BY updated_at DESC LIMIT 60").all()).results||[];
  const reports=[];
  for(const row of rows){const report=radarFor(row);reports.push({id:row.id,title:row.title,...report});await env.DB.prepare('UPDATE haber_havuzu_intake SET radar_json=?,updated_at=? WHERE id=?').bind(JSON.stringify(report),now(),row.id).run();}
  return json({ok:true,count:reports.length,reports});
}

async function promote(env, id) {
  await ensure(env);
  const row=await env.DB.prepare('SELECT * FROM haber_havuzu_intake WHERE id=?').bind(id).first();
  if(!row) return json({ok:false,error:'Havuz kaydı bulunamadı'},404);
  if(row.news_id) return json({ok:true,news_id:row.news_id,already:true});
  const slug=slugify(row.title)+'-'+row.id;
  const t=now();
  await env.DB.prepare(`INSERT INTO news(slug,title,excerpt,body,category,author,cover_url,video_url,status,published_at,source_url,original_date,archive_note,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(slug) DO NOTHING`).bind(slug,row.title,row.excerpt,row.body,row.category,'BTMEDYA Haber Havuzu','','','draft',null,row.source_url,'',`Haber Havuzu adayı · sağlayıcı: ${row.provider} · editör onayı bekliyor. ${row.media_rights}`,t).run();
  const news=await env.DB.prepare('SELECT id FROM news WHERE slug=?').bind(slug).first();
  await env.DB.prepare('UPDATE haber_havuzu_intake SET news_id=?,status=?,updated_at=? WHERE id=?').bind(news?.id||null,'promoted',t,id).run();
  return json({ok:true,news_id:news?.id||null,slug,status:'draft'});
}

export async function haberHavuzuApi(request, env, url, validSession) {
  if(!url.pathname.startsWith('/api/admin/haber-havuzu')) return null;
  const session=await validSession(request);
  const intakePath=url.pathname==='/api/admin/haber-havuzu/intake';
  const intakeSecret=env.HABER_HAVUZU_INTAKE_SECRET && request.headers.get('x-haber-havuzu-secret')===env.HABER_HAVUZU_INTAKE_SECRET;
  if(!session && !(intakePath && intakeSecret)) return json({ok:false,error:'Yetkisiz'},401);
  if(!env.DB) return json({ok:false,error:'D1 not configured'},503);
  if(request.method==='GET' && url.pathname==='/api/admin/haber-havuzu') return list(env,url);
  if(request.method==='POST' && intakePath) return intake(env,await request.json().catch(()=>({})));
  const radarMatch=url.pathname.match(/^\/api\/admin\/haber-havuzu\/radar$/);
  if(radarMatch && request.method==='POST') return radar(env,await request.json().catch(()=>({})));
  const promoteMatch=url.pathname.match(/^\/api\/admin\/haber-havuzu\/(\d+)\/promote$/);
  if(promoteMatch && request.method==='POST') return promote(env,Number(promoteMatch[1]));
  const statusMatch=url.pathname.match(/^\/api\/admin\/haber-havuzu\/(\d+)$/);
  if(statusMatch && request.method==='PATCH'){
    const b=await request.json().catch(()=>({})); const status=clean(b.status,30);
    if(!['review','accepted','rejected','promoted'].includes(status)) return json({ok:false,error:'Geçersiz havuz durumu'},400);
    await env.DB.prepare('UPDATE haber_havuzu_intake SET status=?,updated_at=? WHERE id=?').bind(status,now(),Number(statusMatch[1])).run();
    return json({ok:true,status});
  }
  return json({ok:false,error:'Haber Havuzu endpoint bulunamadı'},404);
}
