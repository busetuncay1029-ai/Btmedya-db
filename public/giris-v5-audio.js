/* BTMEDYA giriş filmi ses düğmesi (v3)
 * Giriş filmi artık kendi Türkçe anlatımını ve müziğini taşır (mp4/webm ses
 * izi). Tarayıcılar ziyaretçi dokunuşu olmadan sesli oynatmaya izin vermediği
 * için film sessiz başlar; bu düğme aynı filmi sesi açık oynatır. Ayrı bir
 * müzik dosyası indirilmez, Web Audio katmanı kurulmaz. */
(() => {
  const kok = document.querySelector('[data-giris-v5]');
  const video = kok && kok.querySelector('video');
  const button = document.querySelector('[data-giris-v5-music]');
  if (!kok || !video || !button) return;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const state = (on) => {
    button.classList.toggle('is-acik', on);
    button.setAttribute('aria-pressed', String(on));
    button.textContent = on ? 'SESİ KAPAT' : 'SESİ AÇ';
    button.setAttribute('aria-label', button.textContent);
  };

  const bittiMi = () => kok.classList.contains('is-bitti') || video.ended;
  const updateVisibility = () => {
    if (reducedMotion || bittiMi()) {
      button.hidden = true;
      video.muted = true;
    } else {
      button.hidden = false;
    }
  };

  button.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (!video.muted) {
      video.muted = true;
      state(false);
      return;
    }
    video.muted = false;
    const p = video.play();
    if (p && p.catch) p.catch(() => { video.muted = true; state(false); });
    state(true);
  });

  video.addEventListener('volumechange', () => state(!video.muted));
  video.addEventListener('ended', updateVisibility);
  video.addEventListener('error', updateVisibility);
  new MutationObserver(updateVisibility).observe(kok, { attributes: true, attributeFilter: ['class'] });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) video.muted = true;
    updateVisibility();
  });
  window.addEventListener('resize', updateVisibility, { passive: true });
  state(!video.muted);
  updateVisibility();
})();
