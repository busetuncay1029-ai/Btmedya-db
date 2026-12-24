import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MIN_PUBLICATION_SEO, editorialSeoScore, publicationGuard } from '../src/editorial-guardrails.js';

assert.equal(MIN_PUBLICATION_SEO, 70, 'backend yayın SEO eşiği 70 olmalı');
const complete = {
  title: 'BTMEDYA test haberi yayın akışı doğrulaması',
  slug: 'btmedya-test-haberi-yayin-akisi-dogrulamasi',
  excerpt: 'Bu içerik, BTMEDYA yayın akışının canlı testini doğrulamak için hazırlanmış açıkça etiketlenmiş bir sistem denemesidir.',
  body: 'BTMEDYA test haberi, yayın akışının güvenli biçimde çalıştığını doğrulamak amacıyla hazırlanmıştır. İçerik gerçek bir olay, kişi, sayı veya alıntı iddiası taşımaz. Test kaydı, kaynak bağlantısı ve medya hakkı bilgisiyle birlikte editör panelinden oluşturulur. Kontrol tamamlandığında test kaydı yayından kaldırılmak üzere işaretlenir.',
  source_url: 'https://btmedya.com.tr/',
  cover_url: '/assets/kategori-kapak/balikesir.webp',
  media_rights: 'btmedya'
};
const seo = editorialSeoScore(complete);
assert.ok(seo.score >= 70, `tam içerik SEO skoru 70 üstü olmalı: ${seo.score}`);
assert.equal(publicationGuard(complete).ok, true, 'hakları belirtilen kapak yayın kapısından geçmeli');
assert.equal(publicationGuard({ ...complete, media_rights: '' }).ok, false, 'medya hakkı belirtilmeyen kapak yayınlanmamalı');
assert.equal(publicationGuard({ ...complete, source_url: '' }).ok, false, 'kaynak URL olmadan yayınlanmamalı');

const editor = readFileSync(new URL('../public/admin/editor/index.html', import.meta.url), 'utf8');
const seoTargets = [...editor.matchAll(/seo:(\d+)/g)].map(m => Number(m[1]));
assert.ok(seoTargets.length > 10, 'kategori SEO hedefleri bulunmalı');
assert.ok(seoTargets.every(x => x === 70), `editör kategori hedefleri yalnızca 70 olmalı: ${seoTargets.join(',')}`);
assert.doesNotMatch(editor, /seo:8[0258]/, 'editörde eski 80/82/85/88 SEO eşiği kalmamalı');

const autopilot = readFileSync(new URL('../src/autopilot.js', import.meta.url), 'utf8');
// Konuyla eşleşmeyen görsel kapak yapılmaz (#29); kategori grafiği yedeği kaldırıldı.
assert.match(autopilot, /if\(!relevant\.length\) return null;/);
assert.match(autopilot, /if\(!image && !video\) return null;/);
assert.match(autopilot, /startsWith\("static\/"\) \? "btmedya" : ""/);
console.log('EDITORIAL GUARDRAIL TESTLERİ GEÇTİ');
