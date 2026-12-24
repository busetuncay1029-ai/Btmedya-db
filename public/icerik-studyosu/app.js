/* BTMEDYA AI İçerik Stüdyosu — sayfa betiği (CSP: satır içi betik yok). */
(function(){
  var form=document.getElementById('stForm'), statusEl=document.getElementById('stStatus'), planEl=document.getElementById('stPlan'),
      actions=document.getElementById('stActions'), submit=document.getElementById('stSubmit'), copyBtn=document.getElementById('stCopy'),
      waBtn=document.getElementById('stWa');
  var current=null;
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c];});}
  function planYaz(plan){
    var h='<div class="st-head"><div><h2>'+esc(plan.baslik)+'</h2><p>'+esc(plan.ozet)+'</p></div><span class="st-tag">AI ÜRETİMİ</span></div><div class="st-days">';
    (plan.gunler||[]).forEach(function(g){
      h+='<article class="st-day"><small><span>'+esc(g.gun)+' · '+esc(g.format)+'</span><b>'+esc(g.saat)+'</b></small><h3>'+esc(g.fikir)+'</h3><p>'+esc(g.metin)+'</p>';
      if(g.etiketler&&g.etiketler.length) h+='<div class="st-tags">'+g.etiketler.map(function(t){return '<span>'+esc(t)+'</span>';}).join('')+'</div>';
      h+='</article>';
    });
    h+='</div>';
    if(plan.ipucu) h+='<p class="st-status">İpucu: '+esc(plan.ipucu)+'</p>';
    planEl.innerHTML=h; planEl.hidden=false; actions.hidden=false;
  }
  function metinDuz(plan){
    var out=plan.baslik+'\n'+plan.ozet+'\n\n';
    (plan.gunler||[]).forEach(function(g){
      out+='['+g.gun+' · '+g.format+' · '+g.saat+']\n'+g.fikir+'\n'+g.metin+'\n'+(g.etiketler||[]).join(' ')+'\n\n';
    });
    if(plan.ipucu) out+='İpucu: '+plan.ipucu+'\n';
    return out;
  }
  form.addEventListener('submit',function(e){
    e.preventDefault();
    submit.disabled=true; statusEl.textContent='Plan hazırlanıyor…'; planEl.hidden=true; actions.hidden=true;
    var govde={sektor:form.sektor.value,platform:form.platform.value,hedef:form.hedef.value,isletme:form.isletme.value||''};
    fetch('/api/public/icerik-studyosu',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(govde)})
      .then(function(r){return r.json().catch(function(){return {ok:false,error:'Sunucu yanıtı okunamadı.'};});})
      .then(function(d){
        submit.disabled=false;
        if(!d||!d.ok||!d.plan){statusEl.textContent=(d&&d.error)||'Plan şu anda üretilemedi. Biraz sonra tekrar deneyin.';return;}
        current=d.plan;
        statusEl.textContent=d.source==='şablon' ? 'Hazır şablon plan gösteriliyor.' : 'Plan hazır.';
        planYaz(d.plan);
        var ozet=govde.sektor+' · '+govde.platform+' · '+govde.hedef;
        waBtn.href='https://wa.me/905416401029?text='+encodeURIComponent('Merhaba BTMEDYA, İçerik Stüdyosu’nda aldığım 7 günlük planı sizinle üretmek istiyorum ('+ozet+').');
      })
      .catch(function(){submit.disabled=false;statusEl.textContent='Bağlantı kurulamadı. İnternetinizi kontrol edip tekrar deneyin.';});
  });
  copyBtn.addEventListener('click',function(){
    if(!current) return;
    var t=metinDuz(current);
    if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(t).then(function(){copyBtn.textContent='KOPYALANDI ✓';setTimeout(function(){copyBtn.textContent='PLANI KOPYALA';},1800);});}
    else{statusEl.textContent='Kopyalama bu tarayıcıda desteklenmiyor.';}
  });
})();
