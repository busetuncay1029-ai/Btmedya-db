/* Mobil girişte tek dokunuşla sesli film.
   Giriş filmi kendi Türkçe anlatımını ve müziğini taşır; tarayıcılar
   dokunuş olmadan sesli oynatmaya izin vermez. Bu düğme filmi baştan,
   sesi açık oynatır. */
(() => {
  const kok = document.querySelector('[data-giris-v5]');
  const film = kok && kok.querySelector('video');
  if (!kok || !film || innerWidth / innerHeight >= 0.8) return;

  const d = document.createElement('button');
  d.type = 'button';
  d.textContent = 'Sesli izle';
  d.style.cssText = 'position:absolute;z-index:30;left:50%;transform:translateX(-50%);top:calc(env(safe-area-inset-top,0px) + 84px);min-height:48px;padding:0 26px;border:1px solid #fff;border-radius:999px;background:rgba(0,0,0,.72);color:#fff;font:600 16px/1 system-ui,sans-serif;white-space:nowrap';
  kok.appendChild(d);
  const st = document.createElement('style');
  st.textContent = '@media (max-aspect-ratio:4/5){.giris-v5-ses{display:none!important}}';
  document.head.appendChild(st);

  const guncelle = () => {
    if (kok.classList.contains('is-bitti') || film.ended) { d.hidden = true; return; }
    d.hidden = false;
    d.textContent = film.muted ? 'Sesli izle' : 'Sesi kapat';
    d.setAttribute('aria-label', d.textContent);
  };

  d.addEventListener('click', () => {
    if (!film.muted) { film.muted = true; guncelle(); return; }
    try { film.currentTime = 0; } catch (e) {}
    film.muted = false;
    const oynatma = film.play();
    if (oynatma && oynatma.catch) oynatma.catch(() => { film.muted = true; guncelle(); });
    guncelle();
  });

  film.addEventListener('volumechange', guncelle);
  film.addEventListener('ended', guncelle);
  new MutationObserver(guncelle).observe(kok, { attributes: true, attributeFilter: ['class'] });
  guncelle();
})();
