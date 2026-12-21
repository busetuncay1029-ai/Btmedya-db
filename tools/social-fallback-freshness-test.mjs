import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const home = readFileSync(new URL('../public/home.js', import.meta.url), 'utf8');

assert.ok(!html.includes('Metricool snapshot · 2026-10-05'), 'dated Metricool snapshot must not be presented as current');
assert.ok(!/<a class="social-feed-fallback-card"/.test(html), 'static dated social posts must not remain in no-JS fallback');
assert.ok(html.includes('Paylaşım akışı yalnızca güncel bağlantıdan alınır.'), 'fallback must clearly identify live-only feed data');
assert.ok(home.includes('eski gönderiler gösterilmiyor'), 'API failure state must not claim an old snapshot is verified/current');

console.log('SOCIAL_FALLBACK_FRESHNESS_PASS');
