#!/usr/bin/env node
import { chromium } from 'playwright';

const BASE = process.env.BTMEDYA_BASE_URL || 'https://btmedya.com.tr';
const pages = [
  {path:'/', name:'home'},
  {path:'/haberler/', name:'news'},
  {path:'/haberler/balikesir/', name:'category-balikesir'},
  {path:'/haberler/balikesir/bandirma/', name:'district-bandirma'},
  {path:'/haberler/balikesir/edremit/', name:'district-edremit'},
  {path:'/hizmetler/', name:'services'},
  {path:'/video-produksiyon/', name:'production'},
  {path:'/sosyal-medya/', name:'social'},
  {path:'/portfoy/', name:'portfolio'},
  {path:'/arsiv/', name:'archive'},
  {path:'/kaynak-masasi/', name:'sources'},
  {path:'/iletisim/', name:'contact'},
  {path:'/en/', name:'english'},
  {path:'/admin/', name:'admin'}
];
const viewports = [
  {name:'desktop', width:1440, height:900},
  {name:'tablet', width:768, height:1024},
  {name:'mobile', width:390, height:844}
];
const browser = await chromium.launch({headless:true});
const failures=[];
for (const vp of viewports) {
  const page=await browser.newPage({viewport:{width:vp.width,height:vp.height},deviceScaleFactor:1});
  // This smoke checks the hero source/markup, not media transport. Abort the background movie
  // locally before it reaches the Worker so page navigation cannot create a false disconnect issue.
  await page.route('**/assets/giris/**',route=>route.abort('blockedbyclient'));
  page.on('pageerror', e => failures.push(vp.name+' '+(page.url()||'page')+' pageerror: '+e.message));
  for (const item of pages) {
    const url=BASE+item.path;
    if(item.path==='/admin/'){
      const adminResponse=await page.request.get(url,{timeout:30000,failOnStatusCode:false}).catch(()=>null);
      const adminStatus=adminResponse?.status()||0;
      if(!adminResponse) failures.push(vp.name+' /admin/ HTTP NO_RESPONSE');
      else if(adminStatus!==401 && adminStatus!==200) failures.push(vp.name+' /admin/ HTTP '+adminStatus+' (expected 401/200)');
      continue;
    }
    const response=await page.goto(url,{waitUntil:'domcontentloaded',timeout:30000}).catch(e=>null);
    const status=response?.status()||0;
    if(!response || status>=400){ failures.push(vp.name+' '+item.path+' HTTP '+(status||'NO_RESPONSE')); continue; }
    await page.waitForTimeout(350);
    const result=await page.evaluate(() => {
      const html=document.documentElement;
      const body=document.body;
      const imgs=[...document.images];
      const unnamedButtons=[...document.querySelectorAll('button')].filter(b=>!((b.textContent||'').trim()||b.getAttribute('aria-label')||b.getAttribute('title')));
      const unnamedLinks=[...document.querySelectorAll('a')].filter(a=>!((a.textContent||'').trim()||a.getAttribute('aria-label')||a.getAttribute('title')) && !a.querySelector('img[alt]'));
      const pageRight=Math.max(document.documentElement.clientWidth,document.body?.clientWidth||0);
      const contentWidth=Math.max(html.scrollWidth,body?.scrollWidth||0);
      const meta=[...document.querySelectorAll('*')].map(el=>{
        const r=el.getBoundingClientRect();
        const out=r.left < -2 || r.right > pageRight+2;
        if(!out) return null;
        if(el.classList?.contains('skip') || el.getAttribute('aria-hidden')==='true') return null;
        let p=el.parentElement,contained=false,depth=0;
        while(p && p!==document.body && depth<20){
          const cs=getComputedStyle(p);
          const ox=cs.overflowX;
          if(['auto','scroll','hidden','clip'].includes(ox)){ contained=true; break; }
          p=p.parentElement; depth++;
        }
        return contained ? null : {tag:el.tagName,id:el.id||'',cls:(typeof el.className==='string'?el.className.slice(0,100):''),left:Math.round(r.left),right:Math.round(r.right),width:Math.round(r.width)};
      }).filter(Boolean).sort((a,b)=>(Math.max(0,b.right-pageRight)+Math.max(0,-b.left))-(Math.max(0,a.right-pageRight)+Math.max(0,-a.left))).slice(0,8);
      return {width:pageRight,scrollWidth:contentWidth,imageWithoutAlt:imgs.filter(i=>!i.hasAttribute('alt')).length,unnamedButtons:unnamedButtons.length,unnamedLinks:unnamedLinks.length,offenders:meta};
    });
    if(result.scrollWidth > result.width + 2 && result.offenders?.length){ failures.push(vp.name+' '+item.path+' horizontal-overflow '+result.scrollWidth+'>'+result.width); failures.push(vp.name+' '+item.path+' offenders '+JSON.stringify(result.offenders)); }
    if(result.imageWithoutAlt) failures.push(vp.name+' '+item.path+' images-without-alt '+result.imageWithoutAlt);
    if(result.unnamedButtons) failures.push(vp.name+' '+item.path+' unnamed-buttons '+result.unnamedButtons);
    if(result.unnamedLinks) failures.push(vp.name+' '+item.path+' unnamed-links '+result.unnamedLinks);
    if(item.path==='/' && vp.name==='mobile'){
      // The homepage must select the dedicated mobile entrance film, not the
      // wide desktop encode. This catches source-selection regressions without
      // depending on whether headless Chromium can decode the production codec.
      // Giriş filmi v5 (11 Ekim): film içinde etiket üstü dokunma alanları,
      // film sonunda bölüm paneli (HABER / SOSYAL MEDYA / PRODÜKSİYON).
      const v5=await page.locator('[data-giris-v5] video').count();
      const heroVideo=page.locator(v5?'[data-giris-v5] video':'.bt-clean-hero-video');
      if(await heroVideo.count()){
        await page.waitForFunction(sel => {
          const v=document.querySelector(sel);
          return !!(v && (v.currentSrc || v.src));
        }, v5?'[data-giris-v5] video':'.bt-clean-hero-video', {timeout:8000}).catch(()=>null);
        const media=await heroVideo.evaluate(v=>({
          source:v.currentSrc||v.src||'',
          poster:v.poster||'',
          hasFallbackPanel:!!document.querySelector('.bt-clean-finish-panel'),
          alanlar:[...document.querySelectorAll('.giris-v5-alan')].map(a=>({ad:a.getAttribute('aria-label')||'',href:a.getAttribute('href')||''})),
          panel:[...document.querySelectorAll('.giris-v5-kat a')].map(a=>({href:a.getAttribute('href')||'',label:(a.getAttribute('aria-label')||a.textContent||'').replace(/\s+/g,' ').trim()})),
          sessiz:v.muted
        }));
        const sourcePath=media.source ? new URL(media.source,BASE).pathname : '';
        const posterPath=media.poster ? new URL(media.poster,BASE).pathname : '';
        const beklenen=v5?['/btmedya-giris-v10-dikey.mp4','/btmedya-giris-v10-dikey-poster.jpg']:['/btmedya-ai-film.mp4','/btmedya-ai-film-poster.jpg'];
        // H.264 çözemeyen Chromium (CI) aynı mobil kurgunun WebM kopyasını
        // alır (giris-v5.js); ikisi de doğru seçimdir, geniş kurgu değildir.
        const kaynakTamam=sourcePath.endsWith(beklenen[0])||(v5&&sourcePath.endsWith(beklenen[0].replace(/\.mp4$/,'.webm')));
        if(!kaynakTamam) failures.push('mobile home hero selected unexpected film source '+(sourcePath||'NONE'));
        if(!posterPath.endsWith(beklenen[1])) failures.push('mobile home hero selected unexpected poster '+(posterPath||'NONE'));
        if(v5){
          const required=['/haberler/','/sosyal-medya/','/video-produksiyon/'];
          const panelHedefleri=new Set(media.panel.map(a=>a.href));
          if(required.some(h=>!panelHedefleri.has(h))||media.panel.some(a=>!a.label))
            failures.push('mobile home intro v5 end-of-film section panel missing or unnamed '+JSON.stringify(media.panel));

          // giris-v5.js disables legacy timed hotspots for custom v6/v7/v9/v10
          // films. Those films use the always-labelled static section panel instead.
          // Keep this matcher aligned with the production script's ozelFilm rule.
          const ozelFilm=/\/btmedya-giris-v(?:6|7|9|10)(?:-[^/?]+)?\.(?:mp4|webm)$/i.test(sourcePath);
          if(!ozelFilm){
            const hedefler=new Set(media.alanlar.map(a=>a.href));
            if(media.alanlar.length<3||media.alanlar.some(a=>!a.ad)||required.some(h=>!hedefler.has(h)))
              failures.push('mobile home intro legacy timed options missing or unnamed '+JSON.stringify(media.alanlar));
          }else if(media.alanlar.length){
            failures.push('mobile home custom film must use the static end panel, not stale legacy hotspots '+JSON.stringify(media.alanlar));
          }
          if(!media.sessiz) failures.push('mobile home intro v5 film is not muted');
        }else if(!media.hasFallbackPanel) failures.push('mobile home hero has no static finish/fallback panel');
      }else{
        failures.push('mobile home hero video element is missing');
      }
      const toggle=page.locator('#menuToggle');
      if(await toggle.count()){
        // The homepage intentionally hides navigation during the intro film.
        // Exercise the real user flow: wait for the film to finish and the
        // header to become interactive before testing the hamburger menu.
        // Simulate the visitor's skip gesture, then verify the complete homepage
        // is restored rather than leaving the intro-only shell active.
        await page.evaluate(() => window.dispatchEvent(new WheelEvent('wheel',{deltaY:120,bubbles:true})));
        await page.waitForFunction(() => document.body.classList.contains('film-bitti'), {timeout:8000});
        const homeLayers=await page.evaluate(() => {
          const visible=selector=>{const el=document.querySelector(selector);if(!el)return false;const cs=getComputedStyle(el);const r=el.getBoundingClientRect();return cs.display!=='none'&&cs.visibility!=='hidden'&&r.width>0&&r.height>0;};
          // The current homepage uses the live news grid and category sections; the former
          // standalone #storyCards module is optional and is not present in the current HTML.
          // If a future layout restores it, it must be visible after the intro finishes.
          return {news:visible('#newsGrid'),stories:!document.querySelector('#storyCards')||visible('#storyCards'),services:visible('#medya'),footer:visible('body>footer'),quickNav:visible('.mobile-quick-nav'),introOnly:document.body.classList.contains('ana-sade')};
        });
        if(!homeLayers.news||!homeLayers.stories||!homeLayers.services||!homeLayers.footer||!homeLayers.quickNav||homeLayers.introOnly)
          failures.push('homepage content remains hidden after intro '+JSON.stringify(homeLayers));
        await toggle.waitFor({state:'visible',timeout:5000});
        await toggle.click();
        await page.waitForTimeout(120);
        const state=await page.locator('#btKategoriMenu').evaluate(el=>({hidden:el.hidden,open:el.classList.contains('is-acik')}));
        if(state.hidden || !state.open) failures.push('mobile / category menu did not open');
        await page.keyboard.press('Escape');
        // Menü v4 kapanış animasyonu (daire küçülmesi) bitince gizlenir; sabit
        // bekleme yerine gizlenmeyi en çok 1,5 sn bekle.
        await page.waitForFunction(()=>{const m=document.getElementById('btKategoriMenu');return !m||m.hidden;},null,{timeout:1500}).catch(()=>null);
        const closed=await page.locator('#btKategoriMenu').evaluate(el=>el.hidden);
        if(!closed) failures.push('mobile / category menu did not close');
      }
    }
  }
  await page.close();
}

// Admin browser + authorization smoke. Use a fresh no-cookie context deliberately:
// the Worker redirects anonymous HTML requests to /admin/ (login shell), while static JS/CSS assets
// may be fetched so the browser can load the login page. Do not expect Agency OS UI before login.
const adminPage = await browser.newPage({viewport:{width:390,height:844}});
const adminResponse = await adminPage.goto(BASE+'/admin/agency-os/',{waitUntil:'domcontentloaded',timeout:30000}).catch(()=>null);
if(!adminResponse){
  failures.push('anonymous admin page NO_RESPONSE');
}else{
  const anonymous=await adminPage.evaluate(()=>({
    status:document.readyState,
    url:location.pathname,
    noindex:!!document.querySelector('meta[name="robots"][content*="noindex"]'),
    loginForm:!!document.querySelector('form input[type="password"], input[name="password"], input[autocomplete="current-password"]'),
    hasAgencyShell:!!document.querySelector('#accessBrowserReadiness')
  }));
  // The worker may use an internal 401 login shell, an explicit redirect,
  // or Cloudflare Access may intercept the request and return its own login page
  // with HTTP 200 on a cloudflareaccess.com host. That is a valid auth gate,
  // provided the protected Agency OS shell is not present.
  const finalAdminUrl=new URL(adminPage.url());
  const isInternalLoginShell=/\/admin\/$/.test(finalAdminUrl.pathname);
  const isCloudflareAccessLogin=finalAdminUrl.hostname.endsWith('.cloudflareaccess.com')
    && finalAdminUrl.pathname.startsWith('/cdn-cgi/access/login/');
  const protectedStatus=[401,302,303].includes(adminResponse.status());
  if(!protectedStatus && !isInternalLoginShell && !isCloudflareAccessLogin){
    failures.push('anonymous admin page returned unexpected status '+adminResponse.status()+' at '+adminPage.url());
  }
  if(isCloudflareAccessLogin && anonymous.hasAgencyShell){
    failures.push('Cloudflare Access login page unexpectedly exposed the authenticated Agency OS shell');
  }
  if(anonymous.hasAgencyShell && adminResponse.status()!==200) failures.push('anonymous admin page exposed an authenticated widget under unexpected status '+adminResponse.status());
}
// Assert the Agency OS diagnostic exists in source without requiring an admin login cookie in CI.
const sourceChecks=[
  ['public/admin/agency-os/index.html',/id=["']accessBrowserReadiness["']/],
  ['public/admin/agency-os/agency-os.js',/function loadAccessBrowserReadiness\s*\(/],
  ['public/admin/agency-os/agency-os.js',/credentials:\s*['"]omit['"]/]
];
const fs=await import('node:fs/promises');
for(const [relative,pattern] of sourceChecks){
  const source=await fs.readFile(new URL('../'+relative,import.meta.url),'utf8').catch(()=>null);
  if(!source || !pattern.test(source)) failures.push('admin readiness source check failed: '+relative);
}
const anonPage=await browser.newPage();
for(const path of ['/api/admin/agency-supervisor','/api/admin/core','/api/admin/site-os','/api/admin/social/providers']){
  const res=await anonPage.request.get(BASE+path,{timeout:30000,failOnStatusCode:false}).catch(()=>null);
  const status=res?.status()||0;
  if(!res) failures.push('anonymous API guard NO_RESPONSE '+path);
  else if(status!==401&&status!==403) failures.push('anonymous API guard '+path+' returned '+status+' (expected 401/403)');
}
await anonPage.close();
await adminPage.close();

await browser.close();
if(failures.length){ console.error('RESPONSIVE_A11Y_SMOKE_FAILED'); failures.forEach(x=>console.error(x)); process.exit(1); }
console.log('BTMEDYA responsive/a11y smoke: OK · 3 viewports · 14 routes · no horizontal overflow or unnamed controls');
