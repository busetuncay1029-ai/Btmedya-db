// Yapay Zekâ Çalışma Alanı (müşteri portalı) birim testi.
// Ağ ve Cloudflare gerekmez. Çalıştır: node tools/yapay-zeka-portal-testi.mjs
import * as P from '../src/client-portal.js';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const sha = s => createHash('sha256').update(String(s)).digest('hex');
const TOKEN = 'a'.repeat(64);
const HASH = sha(TOKEN);
const GECMIS = new Date(Date.now() + 86400000 * 30).toISOString();

const dataset = {
  tokenRow: {
    __hash: HASH, token_id: 't1', expires_at: GECMIS, revoked_at: null,
    id: 'c1', name: 'Örnek Firma', slug: 'ornek-firma', sector: 'Yerel işletme', website_url: 'https://ornek.example',
    logo_url: '', brand_voice: 'Samimi ve net', services_json: '[]', modules_json: '{"ads":false}',
    automation_enabled: 1, social_management_enabled: 1, web_management_enabled: 0, ads_management_enabled: 0
  },
  client: { id: 'c1', name: 'Örnek Firma', sector: 'Yerel işletme', brand_voice: 'Samimi ve net', status: 'active' },
  strategy: { positioning: 'Balıkesir’in güvenilir fırını', content_pillars_json: '["ürün","müşteri hikâyesi"]', approval_required: 1, autopublish_enabled: 0 },
  contents: [
    { id: 'k1', client_id: 'c1', title: 'Yeni kahvaltı menüsü', content_type: 'social', engine: 'btmedya-ai', brief: 'Kahvaltı', body: JSON.stringify({ caption: 'Sabahın tadı', hashtags: ['#kahvalti'] }), preview_json: '{}', status: 'draft', client_approved: 0, published_at: null, updated_at: '2026-12-24T10:00:00.000Z' },
    { id: 'k2', client_id: 'c2', title: 'Başka müşterinin içeriği', content_type: 'social', engine: 'btmedya-ai', brief: '', body: '{}', preview_json: '{}', status: 'draft', client_approved: 0, published_at: null, updated_at: '2026-12-24T10:00:00.000Z' }
  ],
  accounts: [{ id: 'a1', network: 'instagram', handle: '@ornekfirma', profile_url: 'https://instagram.com/ornekfirma', active: 1 }]
};

function sahteDB() {
  const yazilan = [];
  return {
    yazilan,
    prepare(sql) {
      const s = String(sql).replace(/\s+/g, ' ');
      const q = {
        _args: [],
        bind(...a) { q._args = a; return q; },
        async run() { yazilan.push({ sql: s, args: q._args }); return { success: true }; },
        async first() {
          if (s.includes('FROM client_portal_tokens t JOIN client_workspaces c')) return dataset.tokenRow.__hash === q._args[0] ? dataset.tokenRow : null;
          if (s.includes('FROM client_content WHERE id=?')) return dataset.contents.find(c => c.id === q._args[0]) || null;
          if (s.includes('FROM client_workspaces WHERE id=?')) return dataset.client.id === q._args[0] ? dataset.client : null;
          if (s.includes('FROM client_strategies WHERE client_id=?')) return dataset.strategy;
          return null;
        },
        async all() {
          if (s.includes('FROM client_content WHERE client_id=?')) return { results: dataset.contents.filter(c => c.client_id === q._args[0]) };
          if (s.includes('FROM client_social_accounts WHERE client_id=?')) return { results: dataset.accounts };
          return { results: [] };
        }
      };
      return q;
    }
  };
}

const db = sahteDB();
const env = { DB: db };
const cagir = (yol, { yontem = 'GET', token = '', govde = null } = {}) => {
  const headers = { 'content-type': 'application/json' };
  if (token) headers['x-portal-token'] = token;
  const req = new Request('https://btmedya.com.tr' + yol, { method: yontem, headers, body: govde ? JSON.stringify(govde) : undefined });
  return P.clientPortalApi(req, env, new URL('https://btmedya.com.tr' + yol));
};

// Kapsam dışı yol null döner; başka API'lerin rotasına dokunulmaz.
assert.equal(await cagir('/api/client-hub/workspaces'), null);
assert.equal(await cagir('/api/health'), null);

// Token yok / yanlış → yetkisiz; başka müşterinin alanına geçiş yok.
let r = await cagir('/api/client-portal/session');
assert.equal(r.status, 401);
r = await cagir('/api/client-portal/session', { token: 'b'.repeat(64) });
assert.equal(r.status, 404);
let d = await r.json();
assert.equal(d.ok, false);

// Modül yardımcısı: eksik modül açık sayılır, false kapalıdır.
assert.deepEqual(P.portalModulleri('{}'), { social: true, visibility: true, seo: true, ads: true, studio: true, comments: true });
assert.equal(P.portalModulleri('{"ads":false}').ads, false);
assert.equal(P.portalModulleri('bozuk').social, true);

// Geçerli token → yalnız kendi müşterisinin içerikleri ve modülleri.
r = await cagir('/api/client-portal/session', { token: TOKEN });
assert.equal(r.status, 200);
d = await r.json();
assert.equal(d.ok, true);
assert.equal(d.client.name, 'Örnek Firma');
assert.equal(d.modules.ads, false);
assert.equal(d.modules.social, true);
assert.equal(d.contents.length, 1, 'başka müşterinin içeriği listelenmemeli');
assert.equal(d.contents[0].id, 'k1');
assert.equal(JSON.parse(d.contents[0].body).caption, 'Sabahın tadı');
assert.equal(d.socialAccounts[0].handle, '@ornekfirma');
assert.equal(d.stats.contents, 1);
assert.equal(d.strategy.positioning, 'Balıkesir’in güvenilir fırını');

// Başka müşterinin içeriğine karar verilemez.
r = await cagir('/api/client-portal/content/k2/decision', { yontem: 'POST', token: TOKEN, govde: { decision: 'approved' } });
assert.equal(r.status, 404);
assert.equal(db.yazilan.some(x => x.sql.includes('UPDATE client_content') && x.args.includes('k2')), false);

// Kendi içeriği onaylanır; güncelleme hem id hem client_id ile kapsanır.
r = await cagir('/api/client-portal/content/k1/decision', { yontem: 'POST', token: TOKEN, govde: { decision: 'approved', comment: 'Harika' } });
assert.equal(r.status, 200);
d = await r.json();
assert.equal(d.status, 'approved');
const upd = db.yazilan.find(x => x.sql.includes('UPDATE client_content'));
assert.ok(upd, 'onay güncellemesi yazılmalı');
assert.ok(upd.sql.includes('client_id=?'), 'güncelleme müşteri kapsamlı olmalı');
assert.equal(upd.args[3], 'k1');
assert.equal(upd.args[4], 'c1');
const evt = db.yazilan.find(x => x.sql.includes('INSERT INTO client_review_events'));
assert.ok(evt, 'onay olayı kaydedilmeli');

// AI servisi yokken üretim 503 döner; servis varken taslak müşteri kapsamıyla kaydedilir.
r = await cagir('/api/client-portal/generate', { yontem: 'POST', token: TOKEN, govde: { brief: 'Kahvaltı menüsü için duyuru metni', content_type: 'social' } });
assert.equal(r.status, 503);
env.AI = { run: async () => ({ response: JSON.stringify({ title: 'Kahvaltı duyurusu', caption: 'Sabahın tadı yeni menüyle', creative_brief: 'Tezgahta kahvaltı fotoğrafı', cta: 'Gel', seo_title: 'Kahvaltı', seo_description: 'Kahvaltı menüsü', hashtags: ['#kahvalti'] }) }) };
r = await cagir('/api/client-portal/generate', { yontem: 'POST', token: TOKEN, govde: { brief: 'Kahvaltı menüsü için duyuru metni', content_type: 'social' } });
assert.equal(r.status, 200);
d = await r.json();
assert.equal(d.item.title, 'Kahvaltı duyurusu');
assert.equal(d.item.engine, 'btmedya-ai');
const ekle = db.yazilan.find(x => x.sql.includes('INSERT INTO client_content') && x.args.includes('c1'));
assert.ok(ekle, 'AI taslağı müşterinin client_id kapsamında kaydedilmeli');
// AI servisi varken kısa brief 400 döner.
r = await cagir('/api/client-portal/generate', { yontem: 'POST', token: TOKEN, govde: { brief: 'kısa' } });
assert.equal(r.status, 400);

// Geçersiz karar 400.
r = await cagir('/api/client-portal/content/k1/decision', { yontem: 'POST', token: TOKEN, govde: { decision: 'belki' } });
assert.equal(r.status, 400);

console.log('Yapay zekâ çalışma alanı testi geçti.');
