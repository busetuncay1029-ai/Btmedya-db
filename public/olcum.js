/* BTMEDYA site etkileşim ölçümü.
   Kamuya açık her sayfada yüklenir; yalnız WhatsApp, telefon ve e-posta
   temaslarını sayfa yolu düzeyinde kaydeder. Üçüncü taraf yayın analitiği yoktur.

   Ölçüme girmeyenler, çünkü gerçek okur değiller ve rakamı şişirirler:
   - otomatik tarayıcılar (Playwright, Puppeteer, başsız Chrome):
     sitenin kendi denetim ve testleri her gün anasayfayı onlarca kez açıyor;
   - arama/bot kullanıcı ajanları;
   - ?olcum=kapat ile kendini dışarıda bırakan ekip tarayıcıları
     (?olcum=ac geri açar). */
(function () {
  try {
    const p = new URLSearchParams(location.search).get('olcum');
    if (p === 'kapat') localStorage.setItem('bt_olcum_kapali', '1');
    if (p === 'ac') localStorage.removeItem('bt_olcum_kapali');
    if (localStorage.getItem('bt_olcum_kapali') === '1') return;
  } catch (e) { /* Depolama kapalıysa ölçüm sürer. */ }
  if (navigator.webdriver) return;
  if (/HeadlessChrome|bot|crawler|spider|Lighthouse|PageSpeed/i.test(navigator.userAgent)) return;
  /* Satış temasları: WhatsApp / telefon / e-posta bağlantısına tıklayan
     okur hangi sayfadaydı? Yalnız kanal ve sayfa yolu gider; kişisel veri yok.
     sendBeacon sayfa değişse de isteği tamamlar. */
  document.addEventListener('click', function (olay) {
    const bag = olay.target && olay.target.closest ? olay.target.closest('a[href]') : null;
    if (!bag) return;
    const h = bag.getAttribute('href') || '';
    const kanal = /^https?:\/\/(wa\.me|api\.whatsapp\.com)\//i.test(h) ? 'whatsapp'
      : /^tel:/i.test(h) ? 'telefon' : /^mailto:/i.test(h) ? 'eposta' : '';
    if (!kanal || !navigator.sendBeacon) return;
    try {
      navigator.sendBeacon('/api/sales/temas', new Blob([JSON.stringify({ kanal: kanal, sayfa: location.pathname })], { type: 'application/json' }));
    } catch (e) { /* Ölçüm tıklamayı asla engellemez. */ }
  }, { capture: true, passive: true });
  // Üçüncü taraf Metricool izleme kodu tamamen kaldırıldı.
})();
