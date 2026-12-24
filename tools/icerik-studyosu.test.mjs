import assert from "node:assert/strict";
import { girdiNormalle, sablonPlan, planDuzelt, metniAyikla, istemMesajlari, icerikStudyosuApi, SEKTORLER, PLATFORMLAR, HEDEFLER } from "../src/icerik-studyosu.js";

// Girdi doğrulama
assert.equal(girdiNormalle({}).ok, false, "boş girdi reddedilmeli");
assert.equal(girdiNormalle({ sektor: "kafe", platform: "instagram" }).ok, false, "hedef zorunlu");
const gecerli = girdiNormalle({ sektor: "kafe", platform: "instagram", hedef: "yeni-musteri", isletme: "  Karya   Kahve " });
assert.equal(gecerli.ok, true);
assert.equal(gecerli.veri.isletme, "Karya Kahve", "işletme adı sadeleştirilmeli");

// Şablon plan her sektör/platform/hedef üçlüsünde 7 günlük ve dolu gelir
for (const s of SEKTORLER) {
  for (const p of PLATFORMLAR) {
    const h = HEDEFLER[0];
    const plan = sablonPlan({ sektor: s, platform: p, hedef: h, isletme: "" });
    assert.equal(plan.gunler.length, 7, s.anahtar + "/" + p.anahtar + " 7 gün olmalı");
    for (const g of plan.gunler) {
      assert.ok(g.fikir && g.metin && g.etiketler.length && /^\d{2}:\d{2}$/.test(g.saat), "her gün fikir, metin, etiket ve saat taşımalı");
    }
    assert.ok(plan.baslik.includes(s.ad));
  }
}

// Model çıktısı ayrıştırma: açıklama içindeki JSON'u bulur
const ornek = 'İşte plan: {"baslik":"Hafta","ozet":"Özet","gunler":[{"gun":"Pazartesi","format":"Reels","fikir":"F1","metin":"M1","etiketler":["#kafe"],"saat":"18:30"}],"ipucu":"İ"}';
const ayik = metniAyikla(ornek);
assert.ok(ayik && ayik.baslik === "Hafta");
assert.equal(metniAyikla("JSON yok"), null);

// Bozuk/yarım model çıktısı ya reddedilir ya da şablonla tamamlanır
const v = girdiNormalle({ sektor: "kuafor", platform: "tiktok", hedef: "taninirlik" }).veri;
assert.equal(planDuzelt({ gunler: "yok" }, v), null, "gunler dizi değilse plan reddedilmeli");
assert.equal(planDuzelt({ gunler: [{ gun: "Pazartesi", format: "Reels", fikir: "", metin: "M" }] }, v), null, "boş fikirli gün reddedilmeli");
const kismi = planDuzelt({ gunler: [{ gun: "Pazartesi", format: "Reels", fikir: "Bir fikir", metin: "Bir metin", etiketler: ["kuafor"], saat: "25:99" }] }, v);
assert.equal(kismi.gunler.length, 7, "eksik günler şablonla tamamlanmalı");
assert.equal(kismi.gunler[0].saat, sablonPlan(v).gunler[0].saat, "geçersiz saat şablondan gelmeli");
assert.deepEqual(kismi.gunler[0].etiketler, ["#kuafor"], "etiketler # ile normalize edilmeli");

// İstem mesajları işletme adını ve kuralı taşır
const istem = istemMesajlari({ ...v, isletme: "Karya Kahve" });
assert.match(istem[1].content, /Karya Kahve/);
assert.match(istem[0].content, /uydurma istatistik/i);

// Uç davranışı: AI hata verse bile şablon plan 200 ile döner; ikinci istek önbellekten gelir
const store = new Map();
let aiCalls = 0;
const env = {
  KV: {
    async get(k, mode) { const r = store.get(k); return r ? (mode === "json" ? JSON.parse(r) : r) : null; },
    async put(k, val) { store.set(k, String(val)); }
  },
  AI: { async run() { aiCalls++; throw new Error("4006: daily free allocation"); } }
};
const url = new URL("https://btmedya.com.tr/api/public/icerik-studyosu");
const req = () => new Request(url, { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "1.2.3.4" }, body: JSON.stringify({ sektor: "kafe", platform: "instagram", hedef: "satis" }) });
const r1 = await icerikStudyosuApi(req(), env, url);
assert.equal(r1.status, 200);
const d1 = await r1.json();
assert.equal(d1.ok, true);
assert.equal(d1.source, "şablon", "AI kotası dolu olunca şablon plan dönmeli");
assert.equal(d1.etiket, "AI ÜRETİMİ", "AI etiketi her yanıtta olmalı");
assert.equal(d1.plan.gunler.length, 7);
const r2 = await icerikStudyosuApi(req(), env, url);
const d2 = await r2.json();
assert.equal(d2.ok, true);
assert.equal(aiCalls, 1, "aynı girdi önbellekten gelmeli, AI tekrar çağrılmamalı");

// Geçersiz istek 400, yanlış yöntem 405
const r3 = await icerikStudyosuApi(new Request(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sektor: "kafe" }) }), env, url);
assert.equal(r3.status, 400);
const r4 = await icerikStudyosuApi(new Request(url, { method: "GET" }), env, url);
assert.equal(r4.status, 405);

console.log("ICERIK_STUDYOSU_TESTS_OK");
