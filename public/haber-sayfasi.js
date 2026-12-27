/* Dinamik haber sayfası (src/news-page.js) etkileşimleri.
   Kamuya açık sayfalarda CSP script-src 'self' satır içi betiği engellediği
   için bu davranışlar ayrı dosyada durur: kapak yedeği, mobil menü düğmesi,
   YouTube kapak karesine dokununca oynatıcının gelmesi. */
document.addEventListener('error', function (event) {
  var img = event.target;
  if (!img || img.tagName !== 'IMG') return;
  var src = String(img.getAttribute('src') || '');
  /* Otomasyon görselleri R2'de bulunamazsa temsili olduğu açıkça belirtilen
     nötr BTMEDYA haber görselini göster. */
  if (src.indexOf('/gorsel/otomasyon/') !== -1) {
    if (img.dataset.neutralFallback === '1') return;
    img.dataset.neutralFallback = '1';
    img.src = '/assets/paylasim/haberler.webp';
    img.alt = 'BTMEDYA genel haber görseli — temsili';
    var figure = img.closest('figure');
    if (figure) {
      var caption = figure.querySelector('figcaption');
      if (caption) caption.textContent = 'BTMEDYA · Genel haber görseli (temsili)';
      var badge = figure.querySelector('span');
      if (badge) badge.textContent = 'Temsili görsel';
    }
    return;
  }
  /* Kartlarda metinsiz "-foto.webp" varyantı yoksa haberin temel kapağına dön;
     o da yoksa aşağıdaki gibi kart "kapak bekliyor" kutusuna çekilir. */
  if (img.dataset.kapakYedegi === '1' && /-foto\.webp$/.test(src)) {
    img.dataset.kapakYedegi = '2';
    img.src = src.replace(/-foto\.webp$/, '.webp');
  }
}, true);

document.addEventListener('DOMContentLoaded', function () {
  /* MENU — bu sayfa script.js yuklemiyor; anasayfanin tum davranisini buraya
     tasimak gereksiz agirlik olurdu. Menunun ihtiyaci olan kadari burada. */
  var d = document.querySelector('.menu-toggle'), m = document.getElementById('anaMenu');
  if (d && m) {
    var ayarla = function (acik) {
      m.classList.toggle('open', acik);
      d.setAttribute('aria-expanded', acik ? 'true' : 'false');
      d.setAttribute('aria-label', acik ? 'Menüyü kapat' : 'Menüyü aç');
      document.body.classList.toggle('menu-acik', acik);
    };
    d.addEventListener('click', function () { ayarla(!m.classList.contains('open')); });
    m.addEventListener('click', function (e) { if (e.target.tagName === 'A') ayarla(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && m.classList.contains('open')) { ayarla(false); d.focus(); }
    });
  }

  /* Kapak karesine dokununca gercek oynatici gelir; oncesinde YouTube'dan
     hicbir sey inmez. autoplay=1 yalnizca kullanici tikladigi icin verilir. */
  document.querySelectorAll('.yt-lite').forEach(function (el) {
    el.addEventListener('click', function () {
      var id = el.dataset.yt; if (!id || el.dataset.on) return; el.dataset.on = '1';
      var f = document.createElement('iframe');
      f.src = 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&rel=0';
      f.title = 'Haber videosu';
      f.allow = 'accelerometer; autoplay; encrypted-media; picture-in-picture';
      f.allowFullscreen = true; f.loading = 'lazy';
      el.replaceChildren(f);
    });
  });
});
