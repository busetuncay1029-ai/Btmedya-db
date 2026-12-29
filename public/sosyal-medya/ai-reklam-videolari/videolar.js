// Satır içi betik CSP'ye takıldığı için ayrı dosyada tutulur.
(async () => {
  const durum = document.getElementById('durum');
  const liste = document.getElementById('liste');
  try {
    const yanit = await fetch('/api/public/media?limit=200&category=ai-reklam');
    if (!yanit.ok) throw new Error(yanit.status);
    const { items = [] } = await yanit.json();
    const videolar = items.filter(x => String(x.mime).startsWith('video/'));
    for (const v of videolar) {
      const kart = document.createElement('figure');
      const video = document.createElement('video');
      Object.assign(video, { src: v.url, controls: true, playsInline: true, preload: 'metadata' });
      const yazi = document.createElement('figcaption');
      const etiket = document.createElement('small');
      // Etiket belirsizse depo kuralı gereği AI ÜRETİMİ sayılır.
      etiket.textContent = (v.tags || []).includes('gercek') ? 'GERÇEK ÇEKİM' : 'AI ÜRETİMİ';
      const baslik = document.createElement('strong');
      baslik.textContent = v.title || String(v.original_name || '').replace(/\.[^.]+$/, '');
      yazi.append(etiket, document.createElement('br'), baslik);
      kart.append(video, yazi);
      liste.append(kart);
    }
    durum.textContent = videolar.length ? '' : 'Videolar çok yakında burada.';
  } catch {
    durum.textContent = 'Videolar şu anda yüklenemiyor. Lütfen sayfayı yenileyin.';
  }
})();
