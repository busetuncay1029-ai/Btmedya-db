/* Mobil girişte tek dokunuşla sesli film + bölüm seslendirmesi.
   Tarayıcılar dokunuş olmadan sesli oynatmaya izin vermez. */
(()=>{
  const kok=document.querySelector('[data-giris-v5]');
  const film=kok&&kok.querySelector('video');
  if(!film||innerWidth/innerHeight>=0.8)return;
  const ses=window.speechSynthesis;
  const METIN=[
    ['','BTMEDYA’da üç bölüm var.'],
    ['.k-haber','Haber: Balıkesir, Türkiye, dünya, gündem, ekonomi ve Siyah Oda.'],
    ['.k-sosyal','Sosyal medya: hesap yönetimi, kısa video, kanallar, arama görünürlüğü ve yapay zekâ.'],
    ['.k-produksiyon','Prodüksiyon: tanıtım filmi, gerçek işler, düğün, etkinlik ve portföy.']
  ];
  const d=document.createElement('button');
  d.type='button';
  d.textContent='Sesli izle';
  d.style.cssText='position:absolute;z-index:30;left:50%;transform:translateX(-50%);top:calc(env(safe-area-inset-top,0px) + 84px);min-height:48px;padding:0 26px;border:1px solid #fff;border-radius:999px;background:rgba(0,0,0,.72);color:#fff;font:600 16px/1 system-ui,sans-serif;white-space:nowrap';
  kok.appendChild(d);
  const st=document.createElement('style');
  st.textContent='@media (max-aspect-ratio:4/5){.giris-v5-ses{display:none!important}}';
  document.head.appendChild(st);
  // Önce sesli başlamayı dene; tarayıcı engellerse sessiz devam et.
  let denenen='';
  const sesliDene=()=>{
    if(denenen===film.currentSrc||kok.classList.contains('is-bitti'))return;
    denenen=film.currentSrc;
    film.pause();film.muted=false;
    film.play().then(()=>{istendi=true;d.textContent='Sesi kapat';})
      .catch(()=>{film.muted=true;film.play().catch(()=>{});});
  };
  film.addEventListener('playing',sesliDene);
  if(!film.paused)sesliDene();
  let istendi=false;
  const vurgula=s=>kok.querySelectorAll('.giris-v5-kat-k').forEach(e=>{e.style.outline=s&&e.matches(s)?'2px solid #fff':'';});
  const sus=()=>{if(ses)ses.cancel();vurgula('');};
  const anlat=()=>{
    if(!ses){d.remove();return;}
    sus();d.textContent='Anlatımı durdur';
    const tr=ses.getVoices().find(v=>/^tr/i.test(v.lang));
    METIN.forEach(([secici,yazi],i)=>{
      const u=new SpeechSynthesisUtterance(yazi);
      u.lang='tr-TR';if(tr)u.voice=tr;
      u.onerror=()=>{vurgula('');d.textContent='Bölümleri dinle';};
      u.onstart=()=>vurgula(secici);
      if(i===METIN.length-1)u.onend=()=>{vurgula('');d.textContent='Bölümleri dinle';};
      ses.speak(u);
    });
  };
  d.addEventListener('click',()=>{
    if(d.textContent==='Anlatımı durdur'){sus();d.textContent='Bölümleri dinle';return;}
    if(kok.classList.contains('is-bitti')){anlat();return;}
    if(d.textContent==='Sesi kapat'){film.muted=true;istendi=false;d.textContent='Sesli izle';return;}
    istendi=true;
    // iOS: konuşma motoru dokunuş anında açılmalı.
    if(ses){const u=new SpeechSynthesisUtterance(' ');u.volume=0;ses.speak(u);}
    film.currentTime=0;film.muted=false;
    film.play().then(()=>{d.textContent='Sesi kapat';}).catch(()=>{film.muted=true;istendi=false;});
  });
  film.addEventListener('ended',()=>{d.hidden=false;d.textContent='Bölümleri dinle';if(istendi&&!film.muted)anlat();});
  // Film kaydırarak ya da Esc ile geçilirse düğme anlatım düğmesine döner.
  new MutationObserver(()=>{if(kok.classList.contains('is-bitti')&&(d.textContent==='Sesli izle'||d.textContent==='Sesi kapat')){d.hidden=false;d.textContent='Bölümleri dinle';}}).observe(kok,{attributes:true,attributeFilter:['class']});
  kok.querySelectorAll('a').forEach(a=>a.addEventListener('click',sus));
  addEventListener('pagehide',sus);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)sus();});
})();
