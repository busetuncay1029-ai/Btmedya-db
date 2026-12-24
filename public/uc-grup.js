/* Ana sayfa bölümlerini üç grupta toplar: Haber, Prodüksiyon, Sosyal Medya.
   Gruba girmeyen bölümler (kurucu, reklam, iletişim) yerinde kalır. Betiği kaldırmak eski sırayı geri getirir. */
(()=>{
  const ilk=document.querySelector('#news');
  if(!ilk)return;
  const GRUPLAR=[
    ['haber','Haber','Güncel haberler, kategoriler, programlar ve kaynaklar',['#news','.hm-kategori-anasayfa','#siyah-oda','#programlar','#dosyalar','#sehir-radari','#kaynaklar']],
    ['produksiyon','Prodüksiyon','Çekim hizmetleri, paketler ve gerçek işler',['#medya','#hizli-baslangic','#portfoy','#gercek-arsiv','#nextgen-proof']],
    ['sosyal-medya','Sosyal Medya','Paylaşımlar, hesaplar ve yapay zekâ çalışmaları',['#sosyal-akis','#ai-lab']]
  ];
  const yer=document.createComment('uc-grup');
  ilk.before(yer);
  const nav=document.createElement('nav');
  nav.className='ug-nav';nav.setAttribute('aria-label','Ana bölümler');
  yer.before(nav);
  GRUPLAR.forEach(([id,ad,ozet,secici])=>{
    const bolumler=secici.map(s=>document.querySelector(s)).filter(Boolean);
    if(!bolumler.length)return;
    const bas=document.createElement('header');
    bas.className='ug-bas';bas.id='grup-'+id;
    const h=document.createElement('h2');h.textContent=ad;
    const p=document.createElement('p');p.textContent=ozet;
    bas.append(h,p);
    yer.before(bas,...bolumler);
    const a=document.createElement('a');a.href='#grup-'+id;a.textContent=ad;
    nav.append(a);
  });
})();
