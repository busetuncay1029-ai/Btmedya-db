#!/usr/bin/env python3
"""BTMEDYA otomatik kapak üreticisi (10 Ekim, kullanıcı isteği: "tüm üretim
işlemlerini otomatik yapacak bir sistem").

NEDEN
Worker (Cloudflare) Python/Pillow çalıştıramadığı için Sabah Masası ve
Autopilot otomatik yayınladığında haberin gerçek kapağı üretilemiyor; kart
genel kategori plakası gösteriyor (kapakSec, src/worker.js). Bu betik canlı
yayın akışından kapaksız haberleri bulur, her birine plan girişi yazar ve
kapak üreticisini (haber-kapagi.py) çağırır. GitHub Actions'ta zamanlı çalışır
ve üretilen kapakları main'e commit eder; Workers Builds dağıtınca kapakSec
otomatik gerçek kapağı servis eder (D1 yazımı gerekmez).

DOĞRULUK
vurgu rakamı YALNIZ haberin başlığında/özetinde geçen bir sayıdan alınır
(uydurma yok). Güvenilir bir sayı yoksa vurgu boş bırakılır; kapak o zaman
editoryal zemin + kırmızı başlık olur. Kategori etiketi haberin kendi
kategorisidir.

KAPAK v3 (11 Ekim, kullanıcı isteği: "haberde geçen kişi ya da kurumlar ya
da haber ile ilgili görseller"; "otomatik yayın zincirini kur")
  - Akış öğesi kapak_metni taşıyorsa (Sabah Masası yazar: ust/kanca/ana/
    vurgu) plana alınır; haber metninde geçmeyen sayı içeren alan atılır
    (kapak-uyum-denetimi.py ile aynı sayı okuyucu).
  - Otomatik olarak yalnızca şehir/ilçe adıyla Commons fotoğrafı aranmaz.
    Yer fotoğrafı olay fotoğrafı değildir; konuya özgü, kaynak ve lisansı
    açıkça doğrulanmış görsel yoksa kapak fotoğrafsız editoryal grafik olur.

Çalıştır:
  python3 tools/kapak-otomasyonu.py              canlı akıştan üret
  python3 tools/kapak-otomasyonu.py --kaynak <url>   başka bir /api/news ucu
"""
import importlib.util
import json
import os
import re
import subprocess
import sys
import urllib.request

KOK = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PLAN = os.path.join(KOK, "public", "data", "haber-kapak-plani.json")
# Kapak üreticisi, haberle ilgisi yalnızca şehir adı üzerinden kurulan
# Commons fotoğraflarını otomatik kullanmaz. Konuya özgü ve hakları belgeli
# bir fotoğraf yoksa haber-kapagi.py fotoğrafsız editoryal grafik üretir.

# Sayı okuyucu tek kaynak: denetim aracıyla aynı kural (dosya adı tireli).
_spec = importlib.util.spec_from_file_location("kapak_uyum", os.path.join(KOK, "tools", "kapak-uyum-denetimi.py"))
_uyum = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_uyum)
VARSAYILAN_KAYNAK = "https://btmedya.com.tr/api/news?limit=100&live=1"
PLAKA = re.compile(r"/assets/kategori-kapak/")
KARE_VARYANT_SURUMU = 2

AYLAR = ["", "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz",
         "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"]

# Sayıyı bir birimle birlikte yakala: "9 milyon", "137 çeşit", "13 bin lira",
# "337 kez", "yüzde 24", "%86,6", "3-1". Birim listesi haber dilinden; birimsiz
# çıplak sayı (ör. tarih parçası) alınmaz, yanlış vurgu üretmesin.
BIRIMLER = (r"milyar|milyon|bin|çeşit|kez|kişi|lira|tl|₺|gün|saat|yıl|ay|"
            r"hafta|ton|kg|metre|km|adet|proje|il|ilçe|puan|derece|dakika|yüzde")
SAYI_DESENLERI = [
    re.compile(r"%\s?\d+(?:[.,]\d+)?"),
    re.compile(r"\byüzde\s+\d+(?:[.,]\d+)?", re.IGNORECASE),
    re.compile(r"\b\d{1,3}(?:[.\s]\d{3})*\s+(?:" + BIRIMLER + r")\b", re.IGNORECASE),
    re.compile(r"\b\d+\s+(?:" + BIRIMLER + r")\b", re.IGNORECASE),
    re.compile(r"\b\d+\s?[-–]\s?\d+\b"),  # skor: 3-1
]


def vurgu_bul(metin):
    """Başlık/özetten en güçlü sayı ifadesini döndürür; yoksa ''."""
    for desen in SAYI_DESENLERI:
        m = desen.search(metin or "")
        if m:
            deger = re.sub(r"\s+", " ", m.group(0)).strip()
            return deger[:14]
    return ""


def kapak_metni_al(h, kaynak_metin):
    """Akıştaki kapak_metni'ni (dict ya da JSON metni) doğrulayıp döndürür.
    Haber metninde olmayan bir sayı taşıyan alan atılır; kapak o katmanı
    başlıktan türetir (haber-kapagi.py kapak_metni)."""
    km = h.get("kapak_metni")
    if isinstance(km, str):
        try:
            km = json.loads(km)
        except ValueError:
            return {}
    if not isinstance(km, dict):
        return {}
    kaynak = _uyum.degerler(kaynak_metin)
    temiz = {}
    for alan in ("ust", "kanca", "ana", "vurgu"):
        deger = re.sub(r"\s+", " ", str(km.get(alan) or "")).strip()[:70]
        if not deger:
            continue
        sayilar = _uyum.degerler(re.sub(r"(\d)\.(?=\s|$)", r"\1", deger))
        if sayilar and not sayilar <= kaynak:
            print(f"  ! kapak_metni.{alan} atıldı (metinde olmayan sayı): {deger}")
            continue
        temiz[alan] = deger
    return temiz


def tarih_tr(iso):
    m = re.match(r"(\d{4})-(\d{2})-(\d{2})", str(iso or ""))
    if not m:
        return ""
    y, ay, g = int(m.group(1)), int(m.group(2)), int(m.group(3))
    return f"{g} {AYLAR[ay]} {y}"


def akis_oku(url):
    req = urllib.request.Request(url, headers={"Accept": "application/json",
                                               "User-Agent": "BTMEDYA-kapak-otomasyonu"})
    with urllib.request.urlopen(req, timeout=30) as r:
        d = json.load(r)
    if isinstance(d, list):
        return d
    for k in ("haberler", "news", "items", "sonuclar"):
        if isinstance(d.get(k), list):
            return d[k]
    return []


def main():
    kaynak = VARSAYILAN_KAYNAK
    if "--kaynak" in sys.argv:
        kaynak = sys.argv[sys.argv.index("--kaynak") + 1]

    with open(PLAN, encoding="utf-8") as f:
        plan = json.load(f)
    mevcut = {h["slug"] for h in plan}
    mevcut_kayit = {h["slug"]: h for h in plan}

    haberler = akis_oku(kaynak)
    print(f"Kapak kaynağından {len(haberler)} haber alındı: {kaynak}")
    if not haberler:
        print("UYARI: canlı haber akışı boş döndü; kapak planına dokunulmadı.")
        return 0
    yeni = []
    guncellenecek = []
    yeniden_uretilecek = []
    kart_varyanti_eksik = []
    for h in haberler:
        slug = (h.get("slug") or "").strip()
        if not slug:
            continue
        if slug in mevcut:
            # Fotoğrafsız editoryal kapakların -foto.webp kare sürümü eski
            # planlarda bulunmayabilir. Eksikse yalnızca bu varlığı bir kez üret.
            plan_kaydi = mevcut_kayit[slug]
            kapak_dosyasi = os.path.join(KOK, "public", "assets", "haber-kapak", slug + ".webp")
            kart_varyanti = os.path.join(KOK, "public", "assets", "haber-kapak", slug + "-foto.webp")
            if (not os.path.isfile(kapak_dosyasi) or
                    (not plan_kaydi.get("foto") and not plan_kaydi.get("temsili")
                     and (not os.path.isfile(kart_varyanti)
                          or str(plan_kaydi.get("kare_varyant_surumu") or "") != str(KARE_VARYANT_SURUMU)))):
                kart_varyanti_eksik.append(slug)
            # Eski planlarda spot yoksa canlı haber özetinden bir kez al.
            # force_regenerate açık olan kayıtlar için, lisans/kaynak verisini
            # değiştirmeden ayrı BTMEDYA editoryal grafik yeniden üretilir.
            if mevcut_kayit[slug].get("force_regenerate"):
                yeniden_uretilecek.append(slug)
            spot = re.sub(r"\s+", " ", str(h.get("excerpt") or h.get("ozet") or "")).strip()[:180]
            if spot and not mevcut_kayit[slug].get("spot"):
                mevcut_kayit[slug]["spot"] = spot
                guncellenecek.append(slug)
            continue
        cover = str(h.get("cover_url") or h.get("kapak") or h.get("cover") or "")
        # Zaten gerçek kapağı olan (plan dışı ama /assets/haber-kapak/) atlanır.
        if cover and not PLAKA.search(cover) and "/assets/haber-kapak/" in cover:
            continue
        baslik = (h.get("title") or h.get("baslik") or "").strip()
        if not baslik:
            continue
        kategori = (h.get("category") or h.get("kategori") or "Gündem").strip()
        deger = vurgu_bul(baslik + " " + (h.get("excerpt") or h.get("ozet") or ""))
        kayit = {
            "slug": slug,
            "baslik": baslik,
            "spot": re.sub(r"\s+", " ", str(h.get("excerpt") or h.get("ozet") or "")).strip()[:180],
            "kategori": kategori,
            "altbilgi": "BTMEDYA · " + (tarih_tr(h.get("published_at") or h.get("tarih")) or "Haber Merkezi"),
            "imza": "BTMEDYA HABER MERKEZİ",
        }
        if deger:
            kayit["vurgu"] = {"deger": deger, "etiket": ""}
        govde = h.get("body") or ""
        kaynak_metin = " ".join([baslik, h.get("excerpt") or h.get("ozet") or "",
                                 " ".join(govde) if isinstance(govde, list) else str(govde)])
        km = kapak_metni_al(h, kaynak_metin)
        if km:
            kayit["kapak_metni"] = km
        # Konu-özel lisanslı fotoğraf haber kaydından açıkça gelmiyorsa
        # otomatik şehir/ilçe fotoğrafı aramayız; kapak editoryal grafik kalır.
        plan.append(kayit)
        mevcut.add(slug)
        yeni.append(slug)

    hedefler = list(dict.fromkeys(yeni + guncellenecek + yeniden_uretilecek + kart_varyanti_eksik))
    if not hedefler:
        print("Kapak planı güncel; yeni spot veya kapaksız haber yok.")
        return 0

    with open(PLAN, "w", encoding="utf-8") as f:
        json.dump(plan, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print(f"{len(yeni)} yeni plan girişi, {len(guncellenecek)} eski plan spot güncellemesi, {len(kart_varyanti_eksik)} eksik kare varyantı:")
    for s in yeni:
        print("  +", s)
    for s in guncellenecek:
        print("  ~ spot:", s)
    for s in kart_varyanti_eksik:
        print("  ~ kare varyantı:", s)

    # Yenileme işareti yalnız bütün kapaklar başarılı üretildikten sonra silinir.
    # Üretim hatası halinde saatlik iş bir sonraki döngüde yeniden dener.
    cmd = [sys.executable, os.path.join(KOK, "tools", "haber-kapagi.py"), *hedefler]
    code = subprocess.run(cmd, check=False).returncode
    if code == 0:
        hedef_seti = set(hedefler)
        for h in plan:
            slug = h.get("slug")
            if slug not in hedef_seti:
                continue
            if not h.get("foto") and not h.get("temsili"):
                h["kare_varyant_surumu"] = KARE_VARYANT_SURUMU
            if slug in yeniden_uretilecek:
                h.pop("force_regenerate", None)
        with open(PLAN, "w", encoding="utf-8") as f:
            json.dump(plan, f, ensure_ascii=False, indent=1)
            f.write("\n")
        if yeniden_uretilecek:
            print(f"{len(yeniden_uretilecek)} tekrar kullanılan arşiv kapağı, özgün BTMEDYA grafik kapağıyla değiştirildi.")

    return code


if __name__ == "__main__":
    raise SystemExit(main())
