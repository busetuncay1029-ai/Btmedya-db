/* BTMEDYA Yapay Zekâ Çalışma Alanı — müşteri portalı arayüzü.
   Erişim bağlantısı (?t=...) ya da yapıştırılan bağlantı/kod ile açılır.
   Her istek x-portal-token başlığıyla yapılır; token localStorage'da tutulur. */
(() => {
  const $ = s => document.querySelector(s);
  const TOKEN_KEY = 'btmedya_portal_token';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MODULLER = [
    ['social', 'Sosyal Medya Uzmanı', 'İçerik planı, AI taslak, onay ve paylaşım'],
    ['visibility', 'AI Görünürlük Uzmanı', 'Yapay zekâ aramalarında görünürlük'],
    ['seo', 'SEO & Blog Uzmanı', 'Arama trafiği ve blog içerikleri'],
    ['ads', 'Reklam Uzmanı', 'Kampanya brifi ve reklam metni'],
    ['studio', 'Görsel & Video Stüdyo', 'Kreatif brief ve video senaryosu'],
    ['comments', 'Yorum Yöneticisi', 'Yorum ve mesaj yanıt taslakları']
  ];
  const TIP = { social: 'Sosyal medya', reel: 'Reels / video', seo: 'SEO / blog', ads: 'Reklam', web: 'Web içeriği', campaign: 'Kampanya' };
  const DURUM = { draft: 'Taslak', approved: 'Onaylandı', revision_requested: 'Revizyon istendi', rejected: 'Reddedildi', published: 'Yayınlandı', yayinlandi: 'Yayınlandı' };
  let token = '';
  let state = null;

  function tokenAyarla(t) {
    token = String(t || '').trim();
    try { token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY); } catch {}
  }
  function baglantiTokeni(girdi) {
    const s = String(girdi || '').trim();
    if (!s) return '';
    try { const u = new URL(s, location.origin); const t = u.searchParams.get('t'); if (t) return t; } catch {}
    const m = s.match(/[?&]t=([A-Za-z0-9_\-%]+)/); if (m) return decodeURIComponent(m[1]);
    return s;
  }
  function ilkToken() {
    const u = new URL(location.href);
    let t = u.searchParams.get('t') || '';
    if (t) {
      u.searchParams.delete('t');
      history.replaceState(null, '', u.pathname + u.search + u.hash);
      tokenAyarla(t);
      return t;
    }
    try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; }
  }
  async function api(yol, opts = {}) {
    const headers = Object.assign({ 'x-portal-token': token }, opts.headers || {});
    if (opts.body) headers['content-type'] = 'application/json';
    const r = await fetch(yol, Object.assign({}, opts, { headers }));
    const d = await r.json().catch(() => ({ ok: false, error: 'Sunucu yanıtı okunamadı' }));
    if (!r.ok || d.ok === false) { const e = new Error(d.error || 'İşlem başarısız'); e.status = r.status; throw e; }
    return d;
  }

  function mesaj(metin, hatali) {
    for (const sel of ['#portalMsg', '#portalMsgOfis']) {
      const el = $(sel);
      if (!el) continue;
      el.hidden = !metin;
      el.textContent = metin || '';
      el.classList.toggle('hata', Boolean(hatali));
    }
  }

  function modulYaz(m) {
    const root = $('#ofisModuller');
    if (!root) return;
    root.innerHTML = MODULLER.map(([k, ad, kisa]) => {
      const acik = m[k] !== false;
      return '<article class="of-modul' + (acik ? '' : ' kapali') + '"><b>' + esc(ad) + '</b><small>' + esc(kisa) + '</small><span>' + (acik ? 'Açık' : 'Kapalı') + '</span></article>';
    }).join('');
  }

  function govdeCoz(item) {
    let b = {};
    try { b = JSON.parse(String(item.body || '{}')) || {}; } catch { b = {}; }
    const p = item.preview || {};
    return {
      caption: b.caption || p.caption || '',
      cta: b.cta || '',
      seo_title: b.seo_title || '',
      seo_description: b.seo_description || '',
      hashtags: Array.isArray(b.hashtags) ? b.hashtags : []
    };
  }

  function icerikYaz(list) {
    const root = $('#ofisIcerik');
    if (!root) return;
    if (!list.length) { root.innerHTML = '<p class="of-bos">Henüz içerik yok. Yukarıdan bir brief yazıp AI ile üretebilirsiniz.</p>'; return; }
    root.innerHTML = list.map(item => {
      const g = govdeCoz(item);
      const durum = DURUM[item.status] || item.status || 'Taslak';
      const onay = Number(item.client_approved) === 1;
      const bekliyor = item.status === 'draft' || item.status === 'onayda' || item.status === 'revision_requested';
      const etiket = Array.isArray(g.hashtags) && g.hashtags.length ? '<p class="of-etiket">' + g.hashtags.map(h => '#' + esc(String(h).replace(/^#/, ''))).join(' ') + '</p>' : '';
      const seo = g.seo_title ? '<small class="of-seo">SEO: ' + esc(g.seo_title) + '</small>' : '';
      return '<article class="of-kart" data-id="' + esc(item.id) + '">' +
        '<div class="of-ust"><span class="of-tip">' + esc(TIP[item.content_type] || item.content_type || 'İçerik') + '</span>' +
        '<span class="of-durum ' + (onay ? 'onay' : '') + '">' + esc(durum) + '</span></div>' +
        '<h3>' + esc(item.title || 'Başlıksız taslak') + '</h3>' +
        '<p class="of-metin">' + esc(g.caption || '') + '</p>' +
        (g.cta ? '<p class="of-cta">CTA: ' + esc(g.cta) + '</p>' : '') +
        etiket + seo +
        (bekliyor ? '<div class="of-karar"><button type="button" class="of-btn onayla" data-karar="approved" data-id="' + esc(item.id) + '">✓ Onayla</button>' +
          '<button type="button" class="of-btn" data-karar="revision" data-id="' + esc(item.id) + '">↺ Revizyon</button>' +
          '<button type="button" class="of-btn" data-karar="rejected" data-id="' + esc(item.id) + '">× Uygun değil</button></div>' : '') +
        '</article>';
    }).join('');
  }

  function ofisYaz() {
    const ofis = $('#ofis');
    if (!state || !ofis) return;
    ofis.hidden = false;
    $('#girisKart').hidden = true;
    $('#ofisAd').textContent = state.client.name || 'Çalışma alanı';
    const alt = [state.client.sector, state.client.website_url].filter(Boolean).join(' · ');
    $('#ofisAlt').textContent = alt || 'BTMEDYA Yapay Zekâ Çalışma Alanı';
    const s = state.stats || {};
    $('#ofisOzet').innerHTML = '<span>' + esc(s.contents || 0) + ' içerik</span><span>' + esc(s.approved || 0) + ' onaylı</span><span>' + esc(s.published || 0) + ' yayın</span><span>' + esc(s.socialAccounts || 0) + ' sosyal hesap</span>';
    modulYaz(state.modules || {});
    const hesaplar = (state.socialAccounts || []).map(x => '<li><b>' + esc(String(x.network || '').toUpperCase()) + '</b> ' + esc(x.handle || '') + '</li>').join('');
    $('#ofisHesaplar').innerHTML = hesaplar ? '<ul>' + hesaplar + '</ul>' : '<p class="of-bos">Henüz sosyal hesap bağlanmadı. BTMEDYA ekibi hesaplarınızı bağladığında burada görünür.</p>';
    icerikYaz(state.contents || []);
  }

  async function yukle() {
    if (!token) { mesaj('Erişim bağlantınızı girin ya da yönetici bağlantınızı iletin.', true); return; }
    mesaj('Çalışma alanı açılıyor…', false);
    try {
      state = await api('/api/client-portal/session');
      mesaj('', false);
      ofisYaz();
    } catch (e) {
      if (e.status === 401 || e.status === 404 || e.status === 410) tokenAyarla('');
      mesaj(e.message || 'Çalışma alanı açılamadı.', true);
    }
  }

  async function gonder(karar, id) {
    const not = karar === 'approved' ? '' : (prompt(karar === 'revision' ? 'Revisyon notunuz:' : 'Neden uygun değil?') || '');
    try {
      const d = await api('/api/client-portal/content/' + encodeURIComponent(id) + '/decision', { method: 'POST', body: JSON.stringify({ decision: karar, comment: not }) });
      mesaj(d.message || 'Kaydedildi.', false);
      await yukle();
    } catch (e) { mesaj(e.message, true); }
  }

  async function uret(ev) {
    ev.preventDefault();
    const brief = ($('#uretimBrief')?.value || '').trim();
    if (brief.length < 10) { mesaj('En az 10 karakterlik bir brief yazın.', true); return; }
    const btn = $('#uretimBtn'); if (btn) btn.disabled = true;
    mesaj('İçerik üretiliyor…', false);
    try {
      await api('/api/client-portal/generate', { method: 'POST', body: JSON.stringify({ brief, content_type: $('#uretimTip')?.value || 'social' }) });
      const ta = $('#uretimBrief'); if (ta) ta.value = '';
      await yukle();
      mesaj('Taslak hazır — aşağıda inceleyip onaylayabilirsiniz.', false);
    } catch (e) { mesaj(e.message, true); }
    finally { if (btn) btn.disabled = false; }
  }

  function kur() {
    const form = $('#portalForm');
    if (form) form.addEventListener('submit', ev => { ev.preventDefault(); const t = baglantiTokeni($('#portalInput').value); if (!t) return; tokenAyarla(t); if ($('#portalInput')) $('#portalInput').value = ''; yukle(); });
    const uretim = $('#uretimForm'); if (uretim) uretim.addEventListener('submit', uret);
    document.addEventListener('click', ev => {
      const b = ev.target.closest('[data-karar]');
      if (b) { gonder(b.dataset.karar, b.dataset.id); return; }
      if (ev.target.closest('#cikisBtn')) { tokenAyarla(''); state = null; $('#ofis').hidden = true; $('#girisKart').hidden = false; mesaj('', false); }
    });
    token = ilkToken();
    if (token) yukle();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', kur); else kur();
})();
