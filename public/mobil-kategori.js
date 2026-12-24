/* Yalnız telefonda: kayan kategori kartlarına yayımdaki haber sayısı ve son başlık eklenir.
   Veri gelmezse kartlar olduğu gibi kalır. */
(()=>{
  if(!matchMedia('(max-width:760px)').matches)return;
  const root=document.querySelector('.hm-kategori-anasayfa .hm-kategori-grid');
  if(!root)return;
  const zaman=n=>Date.parse(n.original_date||n.published_at||'')||0;
  const haberler=fetch('/api/news?limit=500',{headers:{accept:'application/json'}})
    .then(r=>r.ok?r.json():null)
    .then(d=>Array.isArray(d)?d:(d&&(d.items||d.news))||[])
    .catch(()=>[]);
  const doldur=async()=>{
    const items=await haberler;
    if(!items.length)return;
    const sinif=n=>window.BTMEDYA_RELEVANCE?window.BTMEDYA_RELEVANCE.category(n):'';
    root.querySelectorAll('.hm-kategori-kart:not([data-ozetli])').forEach(kart=>{
      const k=kart.dataset.kategori;
      const liste=items.filter(n=>n.kategori_anahtari?n.kategori_anahtari===k||(n.kategori_ikincil||[]).includes(k):sinif(n)===k).sort((a,b)=>zaman(b)-zaman(a));
      const alt=kart.querySelector('.hm-kategori-alt');
      if(!liste.length||!alt)return;
      kart.dataset.ozetli='1';
      const kutu=document.createElement('span');
      kutu.className='mk-ozet';
      const sayi=document.createElement('b');sayi.textContent=liste.length+' HABER';
      const baslik=document.createElement('span');baslik.textContent=liste[0].title||'';
      const tarih=document.createElement('small');
      if(zaman(liste[0]))tarih.textContent=new Date(zaman(liste[0])).toLocaleDateString('tr-TR',{day:'numeric',month:'long',year:'numeric'});
      kutu.append(sayi,baslik,tarih);
      alt.after(kutu);
    });
  };
  if(root.querySelector('.hm-kategori-kart'))doldur();
  new MutationObserver((_,o)=>{if(root.querySelector('.hm-kategori-kart')){o.disconnect();doldur();}}).observe(root,{childList:true});
})();
