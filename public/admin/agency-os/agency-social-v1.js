/* BTMEDYA Agency OS · native social status + quick actions */
(function(){
  const esc=s=>String(s??'').replace(/[&<>"]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m]));
  async function load(){
    const box=document.querySelector('#socialCommand');
    if(!box)return;
    const names={
      instagram:{label:'Instagram',handle:'@btmedyajans',url:'https://www.instagram.com/btmedyajans/'},
      facebook:{label:'Facebook',handle:'BTMEDYA',url:'https://www.facebook.com/profile.php?id=100080226545931'},
      youtube:{label:'YouTube',handle:'@BTmedyaAjans',url:'https://www.youtube.com/@BTmedyaAjans'},
      tiktok:{label:'TikTok',handle:'@btmedya1010',url:'https://www.tiktok.com/@btmedya1010'}
    };
    let data=null;
    try{const r=await fetch('/api/admin/control-center',{credentials:'same-origin',cache:'no-store'});if(r.ok)data=await r.json();}catch(e){}
    const social=data?.social||{};
    const status=key=>{
      const s=social[key]||{};
      if(s.connected)return ['ok','HESAP BAĞLI'];
      if(s.configured)return ['pending','API HAZIR · HESAP YETKİSİ AYRI'];
      return ['warn','OAUTH / PLATFORM YETKİSİ BEKLİYOR'];
    };
    const cards=Object.keys(names).map(key=>{
      const n=names[key],st=status(key);
      return '<article class="social-card '+st[0]+'"><b>'+n.label+'</b><small>'+n.handle+'</small><span class="social-status">'+st[1]+'</span><div class="social-actions"><a href="'+n.url+'" target="_blank" rel="noopener">Profili aç ↗</a><a href="/admin/social-os/">Hesapları bağla ↗</a></div></article>';
    }).join('');
    box.innerHTML='<div class="social-grid">'+cards+'</div><p class="social-note">BTMEDYA Direct Social, Facebook Page ve Instagram Professional hesaplarını resmî Meta OAuth üzerinden bağlar. TikTok ve YouTube için ayrı platform yetkilendirmesi gerekir. Profil bağlantısı tek başına otomatik yayın yetkisi anlamına gelmez.</p>';
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',load,{once:true});else load();
  setInterval(load,60000);
})();
