/* BTMEDYA Haber Merkezi · kategori sahneleri
   Kategori adları/adresleri tek kaynak olan data/kategoriler.json'dan gelir.
   Yalnız yayına alınmış ve kategoriyle eşleşen video dosyaları kullanılır;
   diğer kartlar açıkça temsili grafik önizlemedir. */
(()=> {
  const section=document.querySelector('[data-hm-kategori-sahneleri]');
  // Telefonda kategori sayfasında önce haber listesi görünsün.
  const liste=document.querySelector('main.kategori-modu [data-hm-katsayfa]');
  if(section&&liste&&window.matchMedia('(max-width:900px)').matches)liste.after(section);
  const root=section?.querySelector('.hm-kategori-grid');
  if(!root)return;
  const reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const videos={
    balikesir:{src:'/assets/sosyal/balikesir-in-en-kalabalik-pazari-dikey.mp4',label:'GERÇEK VİDEO · YAYINLANMIŞ'},
    yasam:{src:'/assets/sosyal/balikesir-pazarinda-canli-helva-sovu-dikey.mp4',label:'GERÇEK VİDEO · YAYINLANMIŞ'},
    kultur:{src:'/assets/sosyal/el-emegi-yorganlar-artik-isitmiyor-dikey.mp4',label:'GERÇEK VİDEO · YAYINLANMIŞ'}
  };
  const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const color=s=>/^#[0-9a-f]{6}$/i.test(s||'')?s:'#64e4ff';
  const kart=(k,i)=>{
    const key=String(k.anahtar||'').toLowerCase();
    const video=videos[key];
    const label=video?video.label:'TEMSİLİ ÖNİZLEME · HAREKETLİ GRAFİK';
    const poster='/assets/kategori-kapak/'+encodeURIComponent(key)+'.webp';
    const media=video
      ? '<video muted playsinline loop preload="none" poster="'+poster+'" data-preview-src="'+video.src+'"></video>'
      : '<img src="'+poster+'" alt="" loading="lazy" decoding="async" width="960" height="540">';
    return '<article class="hm-kategori-kart" data-kategori="'+escape(key)+'" style="--hm-kat-renk:'+color(k.renk)+'">'+
      '<a href="'+escape(k.adres)+'" aria-label="'+escape(k.ad)+' kategorisindeki haberleri aç">'+
      '<span class="hm-kategori-gorsel">'+media+
      '<span class="hm-kategori-isik" aria-hidden="true"></span><span class="hm-kategori-halka" aria-hidden="true"></span><span class="hm-kategori-tarama" aria-hidden="true"></span>'+
      '<span class="hm-kategori-etiket">'+label+'</span><span class="hm-kategori-no">'+String(i+1).padStart(2,'0')+'</span></span>'+
      '<span class="hm-kategori-alt"><span><strong>'+escape(k.ad)+'</strong><small>HABER MERKEZİ / '+escape(k.ozet||'Güncel haberler')+'</small></span><i class="hm-kategori-ok" aria-hidden="true">↗</i></span>'+
      '<p class="hm-kategori-aciklama">'+escape(k.aciklama||'Kategori haberlerini kaynak ve tarih bilgisiyle takip edin.')+'</p></a>'+
      '<button class="hm-kategori-durdur" type="button" aria-label="'+escape(k.ad)+' önizlemesini duraklat" aria-pressed="false" title="Önizlemeyi duraklat">Ⅱ</button>'+
      '</article>';
  };
  const pause=card=>{
    card.classList.add('is-paused');
    const v=card.querySelector('video');if(v)v.pause();
    const b=card.querySelector('.hm-kategori-durdur');if(b){b.textContent='▶';b.setAttribute('aria-pressed','true');b.setAttribute('aria-label','Önizlemeyi oynat');b.title='Önizlemeyi oynat';}
  };
  const play=card=>{
    if(reduce||!card.isConnected)return;
    card.classList.remove('is-paused');
    const b=card.querySelector('.hm-kategori-durdur');if(b){b.textContent='Ⅱ';b.setAttribute('aria-pressed','false');b.setAttribute('aria-label','Önizlemeyi duraklat');b.title='Önizlemeyi duraklat';}
    const v=card.querySelector('video');
    if(v){
      if(!v.src){v.src=v.dataset.previewSrc;v.load();}
      const start=()=>{if(!card.matches(':hover')&&!card.classList.contains('is-paused'))v.play().catch(()=>{card.classList.add('is-video-fallback');});};
      if(v.readyState>=2)start();else v.addEventListener('canplay',start,{once:true});
    }
  };
  const render=items=>{
    const valid=(Array.isArray(items)?items:[]).filter(k=>k&&k.anahtar&&k.ad&&k.adres);
    root.innerHTML=valid.map(kart).join('');
    const originals=[...root.querySelectorAll('.hm-kategori-kart')];
    // Şerit kesintisiz döner; kopya kartlar erişilebilirlik ağacına ve klavye sırasına girmez.
    originals.forEach(card=>{
      const copy=card.cloneNode(true);
      copy.setAttribute('aria-hidden','true');
      copy.inert=true;
      copy.querySelectorAll('a,button').forEach(el=>el.setAttribute('tabindex','-1'));
      root.appendChild(copy);
    });
    root.setAttribute('aria-busy','false');
    const cards=originals;
    cards.forEach(card=>{
      const button=card.querySelector('.hm-kategori-durdur');
      button.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();card.classList.contains('is-paused')?play(card):pause(card);});
      card.addEventListener('mouseenter',()=>pause(card));
      card.addEventListener('mouseleave',()=>{if(!button.matches(':focus'))play(card);});
      card.addEventListener('focusin',()=>pause(card));
      card.addEventListener('focusout',e=>{if(!card.contains(e.relatedTarget))play(card);});
      const video=card.querySelector('video');
      if(video){
        video.addEventListener('error',()=>{
          video.remove();card.classList.add('is-video-fallback');
          const badge=card.querySelector('.hm-kategori-etiket');if(badge)badge.textContent='TEMSİLİ ÖNİZLEME · VİDEO ERİŞİLEMEDİ';
          const img=document.createElement('img');img.src='/assets/kategori-kapak/'+card.dataset.kategori+'.webp';img.alt='';img.loading='lazy';img.decoding='async';img.width=960;img.height=540;card.querySelector('.hm-kategori-gorsel').prepend(img);
        },{once:true});
      }
    });
    if(reduce)return;
    const durdur=()=>root.classList.add('is-akis-duraklatildi');
    const surdur=()=>root.classList.remove('is-akis-duraklatildi');
    root.addEventListener('pointerenter',durdur);
    root.addEventListener('pointerleave',surdur);
    root.addEventListener('touchstart',durdur,{passive:true});
    root.addEventListener('touchend',surdur,{passive:true});
    root.addEventListener('focusin',durdur);
    root.addEventListener('focusout',e=>{if(!root.contains(e.relatedTarget))surdur();});
    const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{
      if(entry.isIntersecting)play(entry.target);else{const v=entry.target.querySelector('video');if(v)v.pause();}
    }),{rootMargin:'100px 0px',threshold:.12});
    cards.forEach(card=>observer.observe(card));
  };
  fetch('/data/kategoriler.json',{headers:{accept:'application/json'}})
    .then(r=>{if(!r.ok)throw new Error('Kategori listesi alınamadı');return r.json();})
    .then(data=>render(data.kategoriler))
    .catch(()=>{
      root.innerHTML='<p class="hm-kategori-aciklama">Kategori önizlemeleri şu anda yüklenemiyor. <a href="/haberler/">Haber arşivini açın.</a></p>';
    });
})();
