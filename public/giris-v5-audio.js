/* BTMEDYA mobile intro audio v2
 * Original BTMEDYA cue rendered to MP3, cut to the v8 film; no third-party music.
 * Browser autoplay remains muted until the visitor explicitly taps the sound control.
 */
(() => {
  const video = document.querySelector('[data-giris-v5] video');
  const button = document.querySelector('[data-giris-v5-music]');
  if (!video || !button) return;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isPortrait = () => window.innerWidth / Math.max(1, window.innerHeight) < 0.8;
  let context = null;
  let muzik = null;
  let kaynak = null;
  let enabled = false;
  let generation = 0;

  const state = (on) => {
    enabled = on;
    button.classList.toggle('is-acik', on);
    button.setAttribute('aria-pressed', String(on));
    button.textContent = on ? 'MÜZİĞİ KAPAT' : 'MÜZİĞİ AÇ';
    button.setAttribute('aria-label', button.textContent);
  };

  const stop = (hide = false) => {
    generation++;
    if (kaynak) {
      try { kaynak.stop(); } catch {}
      kaynak = null;
    }
    state(false);
    if (hide) button.hidden = true;
  };

  // Müzik ayrı dosyadadır: film dosyaları sessiz kalır (gerileme-denetimi.mjs)
  // ve mobil otomatik oynatma bozulmaz. Dosya yalnız dokununca iner. Web Audio
  // kullanılır; <audio> sunucu Range vermezse ileri saramaz ve filmden geri kalır.
  const playCue = async () => {
    const myGeneration = ++generation;
    const Ses = window.AudioContext || window.webkitAudioContext;
    if (!Ses) throw new Error('Bu tarayıcı Web Audio desteklemiyor.');
    if (!context) context = new Ses();
    // iOS izni dokunuş anında ister; indirme beklenmeden açılır.
    const acilis = context.resume();
    if (!muzik) {
      const yanit = await fetch('/assets/media/web/btmedya-giris-v8-muzik.mp3?v=20261223-1');
      if (!yanit.ok) throw new Error('Müzik yüklenemedi.');
      const veri = await yanit.arrayBuffer();
      muzik = await new Promise((tamam, hata) => context.decodeAudioData(veri, tamam, hata));
    }
    await acilis;
    if (myGeneration !== generation || video.ended) return;
    const calan = context.createBufferSource();
    const seviye = context.createGain();
    seviye.gain.value = 0.8;
    calan.buffer = muzik;
    calan.connect(seviye);
    seviye.connect(context.destination);
    calan.onended = () => { if (kaynak === calan) stop(false); };
    kaynak = calan;
    calan.start(0, Math.min(muzik.duration, Math.max(0, Number(video.currentTime) || 0)));
    state(true);
  };

  button.addEventListener('click', async (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (enabled) {
      stop(false);
      return;
    }
    try {
      await playCue();
    } catch (error) {
      state(false);
      button.textContent = 'TEKRAR DENE';
      button.setAttribute('aria-label', button.textContent);
    }
  });

  video.addEventListener('ended', () => stop(true));
  video.addEventListener('pause', () => {
    if (!video.ended) stop(true);
  });
  video.addEventListener('error', () => stop(true));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop(true);
    else updateVisibility();
  });
  const updateVisibility = () => {
    if (reducedMotion || !isPortrait() || video.ended) stop(true);
    else button.hidden = false;
  };
  window.addEventListener('resize', updateVisibility, {passive:true});
  updateVisibility();
})();
