#!/usr/bin/env python3
"""Depo kökünde çalıştırın. Bir parça eşleşmezse hiçbir şey yazmaz."""
from pathlib import Path

yol = Path("src/direct-social.js")
kod = yol.read_text(encoding="utf-8")

def degistir(eski, yeni):
    global kod
    if kod.count(eski) != 1:
        raise SystemExit("Eşleşmedi, dosya değiştirilmedi: " + eski[:70])
    kod = kod.replace(eski, yeni)

# 1) Aynı haber aynı hesaba yeniden kuyruğa girmesin (hata ve iptal dahil)
degistir(
    """const prior=await env.DB.prepare("SELECT id,status,scheduled_at FROM social_direct_jobs WHERE connection_id=? AND source_slug=? AND content_hash=? AND status IN ('queued','publishing','published') LIMIT 1").bind(c.id,source,hash).first().catch(()=>null);""",
    """const prior=await env.DB.prepare("SELECT id FROM social_direct_jobs WHERE connection_id=? AND ((?<>'' AND source_slug=?) OR content_hash=?) AND (status IN ('queued','publishing','published','cancelled','canceled') OR (status='error' AND updated_at>=?)) LIMIT 1").bind(c.id,source,source,hash,new Date(Date.now()-7*86400000).toISOString()).first();""")

# 2) 'publishing' durumunda takılan işler (çift paylaşım olmasın diye yeniden denenmez)
degistir(
    """  const now=new Date().toISOString();
  const rows=(await env.DB.prepare(`SELECT j.*""",
    """  const now=new Date().toISOString();
  await env.DB.prepare("UPDATE social_direct_jobs SET status='error',last_error='Yayın sonucu doğrulanamadı; hesabı kontrol edin',updated_at=? WHERE status='publishing' AND updated_at<?").bind(now,new Date(Date.now()-15*60000).toISOString()).run();
  const rows=(await env.DB.prepare(`SELECT j.*""")

# 3) Hatada artan bekleme: 30, 60, 90, 120 dakika
degistir(
    """await env.DB.prepare("UPDATE social_direct_jobs SET status=?,last_error=?,updated_at=? WHERE id=?").bind(terminal?"error":"queued",msg,new Date().toISOString(),job.id).run();""",
    """await env.DB.prepare("UPDATE social_direct_jobs SET status=?,last_error=?,scheduled_at=?,updated_at=? WHERE id=?").bind(terminal?"error":"queued",msg,terminal?job.scheduled_at:new Date(Date.now()+attempts*30*60000).toISOString(),new Date().toISOString(),job.id).run();""")

# 4) Haber en fazla 3 günlük takvime yazılsın (önceden 30 gün)
degistir("for(let gun=0;gun<30;gun++){", "for(let gun=0;gun<3;gun++){")
degistir("Önümüzdeki 30 gün için", "Önümüzdeki 3 gün için")

yol.write_text(kod, encoding="utf-8")
print("Tamam: src/direct-social.js güncellendi")
