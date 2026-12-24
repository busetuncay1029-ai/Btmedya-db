/* BTMEDYA AI İçerik Stüdyosu — halka açık sayfa (/icerik-studyosu/) için
 * haftalık sosyal medya içerik planı üreten uç: POST /api/public/icerik-studyosu
 *
 * Akış: girdi doğrula -> aynı girdi 30 gün KV'de önbellekten dön -> günlük
 * IP kotası (KV) -> Workers AI ile Türkçe 7 günlük plan -> şema doğrulaması.
 * Workers AI yoksa, yanıt vermezse ya da günlük nöron kotası dolduysa (4006)
 * istek hata döndürmez: sektör/ platform/ hedef için hazırlanmış şablon plan
 * döner. Böylece ziyaretçi her durumda kullanılabilir bir plan görür.
 *
 * Editoryal kural (AGENTS.md): AI ile üretilen metin açıkça etiketlenir
 * ("AI ÜRETİMİ"), uydurma istatistik/övgü istenmez, plan bir öneridir ve
 * yayına almadan önce insan kontrolünden geçirilmesi söylenir.
 */

export const SEKTORLER = [
  { anahtar: 'kafe', ad: 'Kafe / kahveci' },
  { anahtar: 'restoran', ad: 'Restoran / esnaf lokantası' },
  { anahtar: 'kuafor', ad: 'Kuaför / güzellik salonu' },
  { anahtar: 'emlak', ad: 'Emlak / gayrimenkul ofisi' },
  { anahtar: 'butik', ad: 'Butik / moda mağazası' },
  { anahtar: 'egitim', ad: 'Kurs / eğitim merkezi' },
  { anahtar: 'dis-klinik', ad: 'Diş kliniği / sağlık muayenehanesi' },
  { anahtar: 'spor', ad: 'Spor salonu / fitness stüdyosu' },
  { anahtar: 'oto', ad: 'Oto servis / galeri' },
  { anahtar: 'diger', ad: 'Diğer yerel işletme' }
];

export const PLATFORMLAR = [
  { anahtar: 'instagram', ad: 'Instagram' },
  { anahtar: 'tiktok', ad: 'TikTok' },
  { anahtar: 'facebook', ad: 'Facebook' },
  { anahtar: 'youtube', ad: 'YouTube Shorts' }
];

export const HEDEFLER = [
  { anahtar: 'yeni-musteri', ad: 'Yeni müşteri çekmek' },
  { anahtar: 'taninirlik', ad: 'Adresimi duyurmak' },
  { anahtar: 'satis', ad: 'Ürün / kampanya satmak' },
  { anahtar: 'sadakat', ad: 'Mevcut müşteriyi geri getirmek' }
];

const GUNLER = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
const FORMATLAR = ['Reels', 'Gönderi', 'Story', 'Kısa video'];

function sec(liste, anahtar) {
  return liste.find(x => x.anahtar === anahtar) || null;
}

export function girdiNormalle(body) {
  const b = body && typeof body === 'object' ? body : {};
  const sektor = sec(SEKTORLER, String(b.sektor || '').toLowerCase());
  const platform = sec(PLATFORMLAR, String(b.platform || '').toLowerCase());
  const hedef = sec(HEDEFLER, String(b.hedef || '').toLowerCase());
  const isletme = String(b.isletme || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  if (!sektor || !platform || !hedef) {
    return { ok: false, error: 'Sektör, platform ve hedef üçlüsünden birini seçin.' };
  }
  return { ok: true, veri: { sektor, platform, hedef, isletme } };
}

export function istemMesajlari(v) {
  const system = [
    'Sen BTMEDYA İçerik Stüdyosu için çalışan Türkçe sosyal medya planlama asistanısın.',
    'Yerel bir işletme için 7 günlük uygulanabilir bir içerik planı üretirsin.',
    'Kurallar: uydurma istatistik, ödül, fiyat, kampanya indirimi veya müşteri yorumu yazma;',
    'işletmenin bilmediği hiçbir sayı ve tarih verme. Somut çekim/içerik fikirleri öner,',
    'kısa ve doğal Türkçe yaz, her metin yayına hazır bir taslak olsun.',
    'Yalnız geçerli JSON döndür, başka açıklama yazma.'
  ].join(' ');
  const user = [
    'Sektör: ' + v.sektor.ad,
    'İşletme adı: ' + (v.isletme || '(belirtilmedi, "işletme" diye hitap et)'),
    'Platform: ' + v.platform.ad,
    'Ana hedef: ' + v.hedef.ad,
    '',
    'JSON şeması:',
    '{"baslik":"haftanın kısa başlığı","ozet":"bir cümlelik plan özeti","gunler":[',
    '{"gun":"Pazartesi","format":"Reels|Gönderi|Story|Kısa video","fikir":"tek cümlelik içerik fikri","metin":"2-3 cümlelik yayına hazır metin","etiketler":["#..."],"saat":"18:30"}',
    '],"ipucu":"haftanın bir uygulama ipucu"}',
    'Tam 7 gün olsun, günler Pazartesi-Pazar sırasıyla yazılsın.'
  ].join('\n');
  return [{ role: 'system', content: system }, { role: 'user', content: user }];
}

export function metniAyikla(yanit) {
  const raw = typeof yanit === 'string' ? yanit : String(yanit && (yanit.response || yanit.output_text) || '');
  const bas = raw.indexOf('{');
  const son = raw.lastIndexOf('}');
  if (bas < 0 || son <= bas) return null;
  try {
    const j = JSON.parse(raw.slice(bas, son + 1));
    return j && typeof j === 'object' ? j : null;
  } catch {
    return null;
  }
}

function kisaMetin(x, n) {
  return String(x == null ? '' : x).replace(/\s+/g, ' ').trim().slice(0, n);
}

function etiketlerDuzelt(x) {
  const dizi = Array.isArray(x) ? x : (typeof x === 'string' ? x.split(/[\s,]+/) : []);
  const temiz = [];
  for (const e of dizi) {
    const t = kisaMetin(e, 30);
    if (!t) continue;
    temiz.push(t.startsWith('#') ? t : '#' + t.replace(/^#+/, ''));
    if (temiz.length >= 5) break;
  }
  return temiz;
}

/* Model çıktısını şemaya oturtur. Eksik gün varsa şablon planla tamamlanır;
   böylece bozuk ya da yarım yanıt ziyaretçiye boş kart olarak dönmez. */
export function planDuzelt(j, v) {
  if (!j || !Array.isArray(j.gunler)) return null;
  const sablon = sablonPlan(v);
  const gunler = [];
  for (let i = 0; i < 7; i++) {
    const kaynak = j.gunler.find(g => g && String(g.gun || '').toLowerCase() === GUNLER[i].toLowerCase()) || null;
    if (kaynak) {
      const format = FORMATLAR.find(f => f.toLowerCase() === String(kaynak.format || '').toLowerCase()) || sablon.gunler[i].format;
      const fikir = kisaMetin(kaynak.fikir, 180);
      const metin = kisaMetin(kaynak.metin, 600);
      if (!fikir || !metin) return null;
      gunler.push({
        gun: GUNLER[i],
        format,
        fikir,
        metin,
        etiketler: etiketlerDuzelt(kaynak.etiketler),
        saat: /^([01]\d|2[0-3]):[0-5]\d$/.test(String(kaynak.saat || '')) ? String(kaynak.saat) : sablon.gunler[i].saat
      });
    } else {
      gunler.push(sablon.gunler[i]);
    }
  }
  return {
    baslik: kisaMetin(j.baslik, 90) || sablon.baslik,
    ozet: kisaMetin(j.ozet, 220) || sablon.ozet,
    gunler,
    ipucu: kisaMetin(j.ipucu, 220) || sablon.ipucu
  };
}

/* AI'sız yedek: sektöre göre gerçekten kullanılabilir, iddiasız bir haftalık
   iskelet. Ziyaretçi bunu BTMEDYA'ya brief olarak getirebilir. */
export function sablonPlan(v) {
  const s = v.sektor.anahtar;
  const fikirler = {
    kafe: ['Evin/kafenin en çok istenen içeceğini hazırlanırken gösteren 15 saniyelik çekim', 'Arka tezgahta bir gün: açılıştan ilk müşteriye', 'Menüde az bilinen bir ürünü tanıtan gönderi', 'Kafenin köşesinde misafir yorumu soran sokak mikrofonu', 'Hafta sonu için önerilen ikili: kahve + tatlı', 'Baristaya tek soru: en çok hangi içecek tercih ediliyor?', 'Haftaya dair açılış saati + bir çağrı'],
    restoran: ['Mutfağın arka tarafından biten bir tabak: kısa çekim', 'Günün menüsünü gösteren gönderi', 'Ustanın elinden püf noktası: tek cümlelik ipucu', 'Müşteriye dolu tabakla tek soru', 'Hafta içi öğle molasına çağrı', 'Taze malzemenin geldiği an', 'Haftanın fiyatını net yazan gönderi'],
    kuafor: ['Bir müşterinin öncesi-sonrası geçişi (izinle)', 'Saç bakımında evde yapılan yanlışları anlatan 15 sn', 'Ekibin en sevdiği ürünü tanıtan gönderi', 'Randevu doluluğunu gösteren hızlı zaman akışı', 'Hafta sonu randevu için çağrı', 'Salonun bir köşesi ve çalışma anı', 'Sık sorulan bir soruya cevap'],
    emlak: ['Mahallenin bir sokağında 10 saniyelik gezi', 'Yeni portföyde bir dairenin 4 hızlı karesi', 'Ev alırken en sık yapılan hatayı anlatan gönderi', 'Bölgedeki fiyat aralığı için net ama iddiasız bilgi notu', 'Sahada çekim yaparken kısa an', 'Sık sorulan soruya cevap', 'Hafta sonu yer gösterme için çağrı'],
    butik: ['Yeni gelen ürünlerin teker teker tanıtımı', 'Mağazanın vitrinini sabahtan gösteren çekim', 'Kombin önerisi: 3 parça, 15 saniye', 'Dolapta unutulan bir parçayı gündeme alan gönderi', 'Hafta sonu mağaza saatleri', 'Sahibinden bir parçanın hikâyesi', 'Müşteriye tek soru: bugün ne arıyorsunuz?'],
    egitim: ['Kursta bir sınıftan 15 saniyelik an', 'Sınav/kayıt dönemine dair net tarih gönderisi', 'Eğitmenin tek cümlelik tavsiyesi', 'Öğrencinin çalışma masası: kısa çekim', 'Sık sorulan bir sorunun cevabı', 'Mezun/öğrenci deneyimi (yazılı izinle)', 'Hafta içi deneme dersi için çağrı'],
    'dis-klinik': ['İşlem odasının hazırlanışını gösteren sakin çekim', 'Evde diş bakımıyla ilgili tek doğru bilgi', 'Randevu günü akışı: 15 saniye', 'Sık sorulan bir sorunun cevabı (teşhis koymadan)', 'Tedavi süreciyle ilgili net bilgilendirme gönderisi', 'Ekipten bir yüz, tek cümle', 'Hafta içi randevu için çağrı'],
    spor: ['Sabah ilk derse katılanların 15 saniyelik anı', 'Bir hareketin doğru yapılışını gösteren çekim', 'Salonun bir bölümünü tanıtan gönderi', 'Üyenin kendi sözleriyle bir cümlesi (izinle)', 'Haftalık ders programı gönderisi', 'Eğitmenin tek cümlelik önerisi', 'Yeni başlayanlar için çağrı'],
    oto: ['Servise gelen bir aracın ilk kontrol anı', 'Bakımda sık değişen parçayı gösteren çekim', 'Ustanın tek cümlelik tavsiyesi', 'Bakıma girmeden önce kontrol listesi', 'Hafta içi randevu için çağrı', 'Galeride yeni gelen aracın 4 karesi', 'Sık sorulan bir soruya cevap'],
    diger: ['İşletmenin günlük akışından 15 saniyelik bir an', 'En çok sorulan soruya kısa cevap', 'Hizmeti anlatan tek karelik gönderi', 'Ekibin bir yüzü ve tek cümlesi', 'Hafta içi hizmet saatlerini gösteren gönderi', 'Müşteriye tek soru', 'Hafta sonu için net bir çağrı']
  };
  const kisa = {
    kafe: '#kahve #kafe #balikesir', restoran: '#restoran #balikesir #lezzet', kuafor: '#sacağbakım #kuaför #balikesir',
    emlak: '#emlak #balikesir #gayrimenkul', butik: '#moda #butik #balikesir', egitim: '#eğitim #kurs #balikesir',
    'dis-klinik': '#dişsağlığı #klinik #balikesir', spor: '#spor #salon #balikesir', oto: '#oto #servis #balikesir', diger: '#balikesir #yerelişletme'
  };
  const saat = v.platform.anahtar === 'tiktok' ? '20:00' : (v.platform.anahtar === 'youtube' ? '19:00' : '18:30');
  const formatlar = v.platform.anahtar === 'instagram' ? ['Reels', 'Gönderi', 'Story', 'Reels', 'Gönderi', 'Reels', 'Story'] : ['Kısa video', 'Gönderi', 'Kısa video', 'Kısa video', 'Gönderi', 'Kısa video', 'Kısa video'];
  const kapanis = {
    'yeni-musteri': 'İlk kez gelenler için kapımız açık; adres ve çalışma saatleri profilde.',
    'taninirlik': 'Bize adres ve çalışma saatlerinden ulaşabilirsiniz.',
    'satis': 'Haftanın önerisi için profildeki bağlantıya göz atabilirsiniz.',
    'sadakat': 'Tekrar gelmek isteyenlere kapımız açık, bu hafta da bekleriz.'
  }[v.hedef.anahtar];
  const etiketler = kisa[s] ? kisa[s].split(' ') : ['#balikesir'];
  const isim = v.isletme || 'İşletmeniz';
  return {
    baslik: v.sektor.ad + ' için 7 günlük ' + v.platform.ad + ' planı',
    ozet: 'Bir hafta boyunca her gün tek bir gönderi — hedef: ' + v.hedef.ad.toLowerCase() + '. ' + kapanis,
    gunler: GUNLER.map((gun, i) => ({
      gun,
      format: formatlar[i],
      fikir: fikirler[s][i],
      metin: isim + ': ' + kapanis + ' Bugünün konusu, ' + fikirler[s][i].toLowerCase() + '.',
      etiketler: etiketler.slice(0, 3),
      saat
    })),
    ipucu: 'Aynı gün iki farklı gönderi yerine tek gönderiyi iyi çek; hangi saatte beğeni geldiğini not al, ikinci hafta o saati kullan.'
  };
}

async function hashMetin(t) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
}

export async function icerikStudyosuApi(request, env, url) {
  if (url.pathname !== '/api/public/icerik-studyosu') return null;
  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ ok: false, error: 'Yalnız POST desteklenir.' }), { status: 405, headers: { 'content-type': 'application/json; charset=utf-8', allow: 'POST', 'cache-control': 'no-store' } });
  }
  const yanit = (govde, status = 200) => new Response(JSON.stringify(govde), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
  });

  const uzunluk = Number(request.headers.get('content-length') || 0);
  if (uzunluk > 4000) return yanit({ ok: false, error: 'İstek çok büyük.' }, 413);
  const govde = await request.json().catch(() => null);
  const n = girdiNormalle(govde);
  if (!n.ok) return yanit({ ok: false, error: n.error }, 400);
  const v = n.veri;
  const imza = [v.sektor.anahtar, v.platform.anahtar, v.hedef.anahtar].join('|');

  if (env?.KV) {
    try {
      const cacheKey = 'ics:v2:' + await hashMetin(imza);
      const cached = await env.KV.get(cacheKey, 'json');
      if (cached && cached.plan) return yanit({ ok: true, source: cached.source || 'önbellek', plan: cached.plan, etiket: 'AI ÜRETİMİ' });

      const ip = request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for') || 'anon';
      const pencere = new Date().toISOString().slice(0, 13);
      const rlKey = 'ics:rl:' + (await hashMetin(ip + '|' + pencere));
      const kullanim = Number(await env.KV.get(rlKey) || 0);
      if (kullanim >= 8) return yanit({ ok: false, error: 'Çok hızlı denediniz. Biraz sonra tekrar gelin.' }, 429);
      await env.KV.put(rlKey, String(kullanim + 1), { expirationTtl: 3600 }).catch(() => {});

      let plan = null;
      let source = 'şablon';
      if (env.AI) {
        try {
          const model = env.AI_FALLBACK_MODEL || '@cf/openai/gpt-oss-20b';
          const ai = await env.AI.run(model, { messages: istemMesajlari(v), max_tokens: 1800, temperature: 0.4 });
          plan = planDuzelt(metniAyikla(ai), v);
          if (plan) source = 'workers-ai';
        } catch (e) {
          console.warn('[icerik-studyosu] AI yanıtı alınamadı:', e?.message || e);
        }
      }
      if (!plan) { plan = sablonPlan(v); source = 'şablon'; }
      await env.KV.put(cacheKey, JSON.stringify({ source, plan }), { expirationTtl: 2592000 }).catch(() => {});
      return yanit({ ok: true, source, plan, etiket: 'AI ÜRETİMİ' });
    } catch (e) {
      console.warn('[icerik-studyosu] KV:', e?.message || e);
    }
  }
  // KV yoksa da sayfa çalışsın: doğrudan AI ya da şablon.
  let plan = null;
  let source = 'şablon';
  if (env?.AI) {
    try {
      const ai = await env.AI.run(env.AI_FALLBACK_MODEL || '@cf/openai/gpt-oss-20b', { messages: istemMesajlari(v), max_tokens: 1800, temperature: 0.4 });
      plan = planDuzelt(metniAyikla(ai), v);
      if (plan) source = 'workers-ai';
    } catch (e) {
      console.warn('[icerik-studyosu] AI:', e?.message || e);
    }
  }
  if (!plan) { plan = sablonPlan(v); source = 'şablon'; }
  return yanit({ ok: true, source, plan, etiket: 'AI ÜRETİMİ' });
}
