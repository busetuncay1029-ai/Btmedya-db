#!/usr/bin/env python3
"""BTMEDYA sosyal medya kapak stilleri.

Dört ayrı 4:5 (1080x1350) poster dili; her haber için stil habercinin
metnine göre seçilir (soru / son dakika / veri / manşet) ve üzerine
kategorinin rengi eklenir. "Her gönderi ya da metin için özel" isteği:
kart, haberin kendi başlığı, özeti ve doğrulanmış rakamıyla kurulur;
yeni metin yeni bir düzen ve renk dengesiyle çıkar.

Stiller:
  - manset : fotoğraf üstü katmanlı manşet (haber-kapagi.manset_karti)
  - flas   : derin lacivert zemin, marka plakası, sarı FLAŞ bandı, siyah
             kutu içinde büyük beyaz başlık, kırmızı/mavi eğik etiketler
  - soru   : aynı dil içinde soru başlık + büyük '?' + yorum çağrısı
  - veri   : açık zemin, kategori bandı, dev vurgu rakamı ve satır satır
             haber özeti (yalnız metinde geçen bilgiler)
  - grafik : fotoğrafı olmayan haberler için editöryel kart (sosyal-kart.kart)
"""
import importlib.util
import os
import re

from PIL import Image, ImageDraw, ImageFilter

KOK = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
_spec = importlib.util.spec_from_file_location("kapak", os.path.join(KOK, "tools", "haber-kapagi.py"))
kapak = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(kapak)

W, H = 1080, 1350
KEN = 56
KIRMIZI = (214, 20, 26)
SARI = (255, 212, 0)
MAVI = (26, 86, 214)
BEYAZ = (255, 255, 255)
LACIVERT_KOYU = (5, 16, 44)

SOSYAL_STILLER = ("manset", "flas", "soru", "veri", "grafik")
STIL_SURUMU = 1

_SON_DAKIKA = re.compile(
    r"\b(son dakika|fla[şs]|flash|acil|operasyon|g[öo]zalt[ıi]?|tutukla\w*|deprem\w*|"
    r"yang[ıi]n\w*|kaza(?:da|ya|s[ıi])?|hayat[ıi]n[ıi] kayb\w*|yaral[ıi]\w*|"
    r"sald[ıi]r[ıi]\w*|patlama\w*|istifa\w*|rekor\w*|iddia\w*)\b",
    re.IGNORECASE)
_SAYI = re.compile(r"(?:%\s?\d|\b\d[\d.,]*\s?(?:milyon|milyar|bin|kişi|lira|tl|gün|saat|yıl|derece|puan|marka|adet|ton|km|metre|kez|proje|il|ilçe))", re.IGNORECASE)


def _norm(s):
    return kapak.kapak_norm(s)


def sayi_sayisi(metin):
    return len(_SAYI.findall(str(metin or "")))


def stil_sec(h, tur="ai", kaynak_var=True):
    """Plan kaydındaki sosyal_stil açıkça yazılmışsa ona uyar; yoksa haberin
    metnine göre stil seçer. Karar deterministiktir: aynı metin aynı stili alır."""
    istenen = str(h.get("sosyal_stil") or "").strip().lower()
    if istenen in SOSYAL_STILLER:
        return istenen
    baslik = str(h.get("baslik") or "").strip()
    spot = str(h.get("spot") or "").strip()
    metin = baslik + " " + spot
    if "?" in baslik:
        return "soru"
    if _SON_DAKIKA.search(metin):
        return "flas"
    if sayi_sayisi(baslik + " " + spot) >= 2:
        return "veri"
    if kaynak_var:
        return "manset"
    if spot:
        return "veri"
    return "grafik"


class _Boyut:
    """kapak modülü W/H'yi modül düzeyinde kullanıyor; geçici olarak 4:5 ölçüye
    alır, sonunda eski değeri geri koyar."""
    def __enter__(self):
        self.eski = (kapak.W, kapak.H)
        kapak.W, kapak.H = W, H
        return self
    def __exit__(self, *a):
        kapak.W, kapak.H = self.eski


def _kategori_plaka(d, y, kategori, renk=KIRMIZI, x=KEN):
    kf = kapak.f_mr(22)
    kt = kapak.buyuk(kategori or "HABER")
    kw = kapak.olcu_aralikli(d, kt, kf, 2.2)
    d.rectangle([x, y, x + kw + 36, y + 44], fill=renk)
    kapak.aralikli(d, (x + 16, y + 9), kt, kf, kapak.yazi_rengi(renk), 2.2)
    return kw + 36


def _marka_plakasi(im, d):
    """Üstte kırmızı 'BTMEDYA' + sarı 'HABER' yuvarlak plakası."""
    f = kapak.f_baslik(82)
    ad = "BTMEDYA"
    ab = d.textbbox((0, 0), ad, font=f)
    aw = ab[2] - ab[0] + 46
    w1, h1 = aw, 132
    hb = d.textbbox((0, 0), "HABER", font=f)
    bw = hb[2] - hb[0] + 40
    w2 = bw + 26
    toplam = w1 + 18 + w2
    x = (W - toplam) // 2
    y = 44
    d.rounded_rectangle([x, y, x + w1, y + h1], radius=18, fill=KIRMIZI)
    d.text((x + 23 - ab[0], y + (h1 - (ab[3] - ab[1])) // 2 - ab[1]), ad, font=f, fill=BEYAZ)
    x2 = x + w1 + 18
    d.rounded_rectangle([x2, y, x2 + w2, y + h1], radius=18, fill=SARI)
    d.text((x2 + 18 - hb[0], y + (h1 - (hb[3] - hb[1])) // 2 - hb[1]), "HABER", font=f, fill=(10, 12, 14))
    return y + h1


def _alt_bar(im, d, kategori=""):
    """Alt iletişim bandı: ne yazıldığı kadar, yazının kime ait olduğu da belli."""
    y0 = H - 112
    d.rectangle([0, y0, W, H], fill=(4, 6, 9))
    d.rectangle([0, y0, W, y0 + 6], fill=KIRMIZI)
    f1 = kapak.f_mr(24)
    f2 = kapak.f_baslik(40)
    d.text((KEN, y0 + 44), "WHATSAPP İHBAR HATTI", font=f1, fill=SARI)
    num = "+90 541 640 10 29"
    nb = d.textbbox((0, 0), num, font=f2)
    d.text((W - KEN - (nb[2] - nb[0]) - nb[0], y0 + 22), num, font=f2, fill=BEYAZ)
    d.text((KEN, y0 + 78), "btmedya.com.tr", font=kapak.f_mr(20), fill=(170, 180, 194))


def _baslik_satir(d, metin, genislik, en_buyuk, en_kucuk, azami=4, font_fn=None):
    font_fn = font_fn or kapak.f_baslik
    punto = en_buyuk
    while punto > en_kucuk:
        f = font_fn(punto)
        if len(kapak.sar(d, metin, f, genislik)) <= azami:
            return f, kapak.sar(d, metin, f, genislik)[:azami]
        punto -= 3
    f = font_fn(en_kucuk)
    return f, kapak.sar(d, metin, f, genislik)[:azami]


def _vurgulu_satirlar(im, d, satirlar, x, y, font, sat_y, dolgu=BEYAZ, vurgu_renk=SARI):
    """Başlık satırlarında sayı içeren ya da en uzun kelimeyi sarıya alır;
    yeni kelime eklemez, yalnız hiyerarşi kurar."""
    kelimeler = [w for s in satirlar for w in s.split() if len(re.sub(r"\W", "", w)) >= 4]
    hedef = ""
    sayili = [w for w in kelimeler if re.search(r"\d", w)]
    if sayili:
        hedef = max(sayili, key=len)
    elif kelimeler:
        hedef = max(kelimeler, key=len)
    for satir in satirlar:
        x0 = x
        for parca in re.split(r"(\s+)", satir):
            if parca.isspace() or not parca:
                x0 += d.textlength(parca, font=font)
                continue
            temiz = re.sub(r"^[^0-9A-Za-zÇĞİÖŞÜçğıöşü]+|[^0-9A-Za-zÇĞİÖŞÜçğıöşü]+$", "", parca)
            renk = vurgu_renk if temiz == re.sub(r"[^\w]", "", hedef) or re.search(r"\d", parca) and hedef and re.search(r"\d", hedef) else dolgu
            d.text((x0, y), parca, font=font, fill=renk, stroke_width=0)
            x0 += d.textlength(parca, font=font)
        y += sat_y
    return y


def flas_karti(h, cikti, spot="", tur="ai"):
    """Son dakika / flaş kartı: marka plakası, sarı FLAŞ bandı, siyah kutu."""
    with _Boyut():
        im = kapak.manset_zemini()
        d = ImageDraw.Draw(im)
        alt_marka = _marka_plakasi(im, d)

        # İnce alt satır: kanal etiketleri (referans düzeni, marka kendi kanalları)
        fk = kapak.f_mr(19)
        kanallar = "FACEBOOK  ·  INSTAGRAM  ·  TIKTOK  ·  YOUTUBE"
        kw = kapak.olcu_aralikli(d, kanallar, fk, 1.6)
        kapak.aralikli(d, ((W - kw) // 2, alt_marka + 22), kanallar, fk, SARI, 1.6)

        # Sarı kayan bant: FLAŞ tekrarı; metin değil, biçim.
        bant_y = 288
        d.rectangle([0, bant_y, W, bant_y + 86], fill=SARI)
        bf = kapak.f_baslik(62)
        parca = "FLAŞ  •  FLAŞ  •  FLAŞ  •  FLAŞ  •  FLAŞ  •  FLAŞ  •  "
        d.text((0, bant_y + 8), parca, font=bf, fill=KIRMIZI)
        d.text((d.textlength(parca, font=bf), bant_y + 8), parca, font=bf, fill=KIRMIZI)

        # Siyah ana kutu
        bx0, by0, bx1, by1 = 46, 410, W - 46, 1000
        d.rounded_rectangle([bx0, by0, bx1, by1], radius=10, fill=(5, 7, 10), outline=(255, 255, 255, 40), width=2)

        # Kırmızı / mavi eğik etiketler (kutunun sol kenarında)
        kapak.egik_serit(im, 18, 392, "FLAŞ", kapak.f_baslik(72), KIRMIZI, BEYAZ, egim=16, pad=(26, 10))
        kapak.egik_serit(im, 18, 486, "HABER", kapak.f_baslik(72), MAVI, BEYAZ, egim=16, pad=(26, 10))

        # Başlık: beyaz, sayı/en uzun kelime sarı; kutu içinde ortalı değil,
        # sol boşluk verilerek (etiketlerin altında) yazılır.
        baslik = kapak.buyuk(h.get("baslik") or "")
        ic_gen = bx1 - bx0 - 96
        f, satirlar = _baslik_satir(d, baslik, ic_gen, 86, 44, azami=4)
        toplam_y = len(satirlar) * int(f.size * 1.02)
        y = by0 + max(150, (by1 - by0 - toplam_y) // 2 + 30)
        _vurgulu_satirlar(im, d, satirlar, bx0 + 48, y, f, int(f.size * 1.02), BEYAZ, SARI)

        # Kutu altı özet
        if spot:
            sf = kapak.f_mr(30)
            ss = kapak.sar(d, spot, sf, W - 2 * KEN)[:2]
            sy = 1030
            for s in ss:
                d.text((KEN, sy), s, font=sf, fill=(236, 240, 246))
                sy += 40

        _alt_bar(im, d)
        return _kaydet(im, cikti)


def soru_karti(h, cikti, spot="", tur="ai"):
    """Soru başlıklar: siyah kutu, dev '?', yorum çağrısı."""
    with _Boyut():
        im = kapak.manset_zemini()
        d = ImageDraw.Draw(im)
        _marka_plakasi(im, d)

        # Dev soru işareti: metnin parçası değil, soru dilinin işareti.
        qf = kapak.f_baslik(330)
        qb = d.textbbox((0, 0), "?", font=qf)
        d.text((W - 220 - (qb[2] - qb[0]), 190), "?", font=qf, fill=SARI)

        bx0, by0, bx1, by1 = 46, 470, W - 46, 1010
        d.rounded_rectangle([bx0, by0, bx1, by1], radius=10, fill=(5, 7, 10), outline=(255, 255, 255, 40), width=2)
        kapak.egik_serit(im, 18, 448, "SORU", kapak.f_baslik(64), SARI, (10, 12, 14), egim=16, pad=(24, 9))
        kapak.egik_serit(im, 18, 536, "CEVAP", kapak.f_baslik(64), KIRMIZI, BEYAZ, egim=16, pad=(24, 9))

        baslik = kapak.buyuk(h.get("baslik") or "")
        ic_gen = bx1 - bx0 - 96
        f, satirlar = _baslik_satir(d, baslik, ic_gen, 82, 42, azami=4)
        toplam_y = len(satirlar) * int(f.size * 1.02)
        y = by0 + max(150, (by1 - by0 - toplam_y) // 2 + 24)
        _vurgulu_satirlar(im, d, satirlar, bx0 + 48, y, f, int(f.size * 1.02), BEYAZ, SARI)

        # Yorum çağrısı butonları (görsel çağrı; gerçek form değil)
        by = 1040
        f1 = kapak.f_mr(23)
        for i, etiket in enumerate(("YORUM YAZ", "SEN NE DÜŞÜNÜYORSUN?")):
            w = d.textlength(etiket, font=f1) + 44
            if i == 0:
                x = KEN
                d.rounded_rectangle([x, by, x + w, by + 46], radius=8, fill=SARI)
                d.text((x + 22, by + 9), etiket, font=f1, fill=(10, 12, 14))
            else:
                x = KEN + 230
                d.rounded_rectangle([x, by, x + w + 60, by + 46], radius=8, fill=(10, 14, 22), outline=SARI, width=2)
                d.text((x + 30, by + 9), etiket, font=f1, fill=SARI)

        if spot:
            sf = kapak.f_mr(27)
            ss = kapak.sar(d, spot, sf, W - 2 * KEN)[:2]
            sy = 1110
            for s in ss:
                d.text((KEN, sy), s, font=sf, fill=(232, 237, 245))
                sy += 36

        _alt_bar(im, d)
        return _kaydet(im, cikti)


def veri_karti(h, cikti, spot="", tur="ai"):
    """Veri / liste kartı: açık zemin, kategori bandı, dev vurgu, satırlar.

    Satırlar yalnız haberin özetindeki cümlelerdir; sayı ya da etiket
    uydurulmaz. Özet tek cümleyse kelime sınırından bölünür."""
    with _Boyut():
        renk = kapak.kategori_rengi(h.get("kategori") or "")
        zemin = (244, 240, 232)
        im = Image.new("RGB", (W, H), zemin)
        d = ImageDraw.Draw(im)
        metin_acik = kapak.yazi_rengi(renk)

        # Kategori bandı
        d.rectangle([0, 0, W, 104], fill=renk)
        _kategori_plaka(d, 30, h.get("kategori") or "HABER", renk=(10, 12, 14), x=KEN)
        d.rectangle([KEN, 30, KEN + 8, 74], fill=BEYAZ)
        # Bandın solundaki plakayı koyu zeminle çiz (üstüne yazıldığı için)
        d.rectangle([KEN, 30, KEN + 8, 74], fill=BEYAZ)
        ftarih = kapak.f_mr(21)
        tarih = str(h.get("altbilgi") or "").replace("BTMEDYA · ", "")
        tb = d.textbbox((0, 0), tarih, font=ftarih)
        d.text((W - KEN - (tb[2] - tb[0]) - tb[0], 40), tarih, font=ftarih, fill=metin_acik)

        # Başlık
        baslik = kapak.buyuk(h.get("baslik") or "")
        ic_gen = W - 2 * KEN
        f, satirlar = _baslik_satir(d, baslik, ic_gen, 104, 50, azami=4)
        sy = 140
        y = sy
        for s in satirlar:
            # Sayı içeren kelime kategori renginde ya da koyu; hepsi mürekkep.
            d.text((KEN, y), s, font=f, fill=(16, 16, 16))
            y += int(f.size * 1.02)

        # Dev vurgu bloğu: plan vurgusu ya da başlık/özetten bulunan ilk sayı.
        vurgu = (h.get("vurgu") or {}).get("deger") or ""
        if not vurgu:
            m = _SAYI.search(baslik + " " + spot)
            vurgu = m.group(0).strip() if m else ""
        y += 26
        if vurgu:
            vf = kapak.f_baslik(120)
            vb = d.textbbox((0, 0), vurgu, font=vf)
            vw = min(ic_gen, vb[2] - vb[0] + 64)
            d.rounded_rectangle([KEN, y, KEN + vw, y + 150], radius=10, fill=renk)
            vf2 = kapak.f_baslik(96)
            d.text((KEN + 32 - d.textbbox((0, 0), vurgu, font=vf2)[0], y + 16), vurgu, font=vf2, fill=kapak.yazi_rengi(renk))
            y += 176

        # Satırlar: özet cümleleri; en fazla 4 satır, her satır gerçek metin.
        parcalar = [p.strip() for p in re.split(r"(?<=[.!?])\s+(?=[A-ZÇĞİÖŞÜ])", spot) if p.strip()]
        if len(parcalar) < 2 and spot:
            kelimeler = spot.split()
            parcalar = []
            while kelimeler:
                satir = []
                while kelimeler and len(" ".join(satir + [kelimeler[0]])) <= 110:
                    satir.append(kelimeler.pop(0))
                if not satir:
                    satir = [kelimeler.pop(0)]
                parcalar.append(" ".join(satir))
        parcalar = parcalar[:4]
        kalan_y = H - 130 - y
        satir_h = min(142, max(66, kalan_y // max(1, len(parcalar)))) if parcalar else 0
        for i, metin in enumerate(parcalar):
            ry = y + i * satir_h
            d.rectangle([KEN, ry, W - KEN, ry + satir_h - 12], fill=(255, 255, 255) if i % 2 == 0 else (232, 226, 214))
            d.rectangle([KEN, ry, KEN + 10, ry + satir_h - 12], fill=renk)
            nf = kapak.f_baslik(max(26, int(satir_h * 0.42)))
            d.text((KEN + 28, ry + 12), f"{i + 1:02d}", font=nf, fill=renk)
            tf = kapak.f_mr(max(22, int(satir_h * 0.30)))
            satirlar_i = kapak.sar(d, metin, tf, W - 2 * KEN - 128)[:2]
            ty = ry + (satir_h - 12 - len(satirlar_i) * int(tf.size * 1.25)) // 2
            for satir in satirlar_i:
                d.text((KEN + 98, ty), satir, font=tf, fill=(22, 22, 22))
                ty += int(tf.size * 1.25)

        # Alt bar
        d.rectangle([0, H - 88, W, H], fill=(10, 12, 16))
        d.rectangle([0, H - 88, W, H - 80], fill=renk)
        d.text((KEN, H - 62), "BTMEDYA", font=kapak.f_baslik(40), fill=BEYAZ)
        dm = "btmedya.com.tr"
        dmf = kapak.f_mr(24)
        db = d.textbbox((0, 0), dm, font=dmf)
        d.text((W - KEN - (db[2] - db[0]) - db[0], H - 54), dm, font=dmf, fill=SARI)
        return _kaydet(im, cikti)


def _kaydet(im, cikti):
    os.makedirs(os.path.dirname(cikti), exist_ok=True)
    im.save(cikti, "JPEG", quality=88, optimize=True, progressive=True)
    return os.path.getsize(cikti)


def ciz(stil, h, cikti, spot="", tur="ai"):
    if stil == "flas":
        return flas_karti(h, cikti, spot, tur)
    if stil == "soru":
        return soru_karti(h, cikti, spot, tur)
    if stil == "veri":
        return veri_karti(h, cikti, spot, tur)
    raise ValueError("Bilinmeyen sosyal stil: " + str(stil))
