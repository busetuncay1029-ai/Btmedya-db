# BTMEDYA Yapay Zekâ Çalışma Alanı

Müşteri başına yapay zekâ çalışma alanı. Ücretsiz çalışır: Cloudflare Worker +
D1 + Workers AI; harici abonelik ya da API anahtarı yoktur.

## Yüzeyler

- **Kamu sayfası:** `/yapay-zeka/` — altı uzman modülü (`Sosyal Medya Uzmanı`,
  `AI Görünürlük Uzmanı`, `SEO & Blog Uzmanı`, `Reklam Uzmanı`,
  `Görsel & Video Stüdyo`, `Yorum Yöneticisi`), giriş formu ve müşteri çalışma alanı.
  Sayfa akışı: `public/yapay-zeka/index.html` + `public/yapay-zeka/app.js`.
- **Yönetim paneli:** `/admin/yapay-zeka/` — müşteri alanları listesi, modül
  seçimi, erişim bağlantısı üretme/iptal etme, alan bilgisi düzenleme.
- **Müşteri Merkezi:** `/admin/client-hub/` — müşteri, proje, içerik, sosyal
  hesap ve marka stratejisi kayıtları (aynı `client_*` tabloları).

## Erişim

1. Admin panelden müşteri (client_workspaces) seçilir, modüller işaretlenir.
2. "Bağlantı oluştur" → `/yapay-zeka/?t=<token>` adresi bir kez gösterilir.
   Token D1'de yalnız SHA-256 özetiyle tutulur (`client_portal_tokens`);
   yeni bağlantı üretmek öncekileri iptal eder. Varsayılan geçerlilik 180 gün.
3. Müşteri sayfayı açar; tarayıcı tokenı localStorage'a yazar ve her istekte
   `x-portal-token` başlığıyla gönderir.

## API

| Uç | Yetki | İş |
| --- | --- | --- |
| `POST /api/client-hub/workspace/:id/portal-link` | admin oturumu | yeni bağlantı üretir (`{url,expires_at}`) |
| `GET /api/client-hub/workspace/:id/portal-link` | admin oturumu | etkin bağlantı durumu (token göstermez) |
| `DELETE /api/client-hub/workspace/:id/portal-link` | admin oturumu | tüm bağlantıları iptal eder |
| `GET /api/client-portal/session` | portal tokenı | alan, modüller, sosyal hesaplar, içerikler, özet |
| `POST /api/client-portal/generate` | portal tokenı | Workers AI ile içerik taslağı (`client_content`) |
| `POST /api/client-portal/content/:id/decision` | portal tokenı | onay / revizyon / ret (`client_review_events`) |

Portal uçları admin oturumu istemez; token yalnız kendi `client_id`'sine kapsanır.
Başka müşterinin içeriğine karar verme isteği 404 döner.

## Modüller

`client_workspaces.modules_json` (varsayılan açık): `social`, `visibility`,
`seo`, `ads`, `studio`, `comments`. Admin sayfası bu anahtarları PATCH ile yazar.

## Test

`node tools/yapay-zeka-portal-testi.mjs` (CI: `npm run ci:verify` içinde).
