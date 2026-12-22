import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const home = readFileSync(new URL('../public/home.js', import.meta.url), 'utf8');
const worker = readFileSync(new URL('../src/worker.js', import.meta.url), 'utf8');
const start = home.indexOf('const loadNews = async');
const end = home.indexOf('filterBar?.addEventListener', start);
assert.ok(start >= 0 && end > start, 'loadNews block must exist');
const block = home.slice(start, end);
assert.match(block, /fetch\(['"]\/api\/news\?limit=100&live=1['"]/, 'homepage must request the D1-only live feed');
assert.doesNotMatch(block, /fetch\(['"]\/data\/haberler\.json['"]\)/, 'stale static news snapshot must not be used as a live-feed fallback');
assert.match(block, /allNews\s*=\s*\[\]/, 'failed live API must clear homepage news data');
assert.match(worker, /const liveOnly=url\.searchParams\.get\('live'\)==='1'/, 'news API must expose an explicit live-only mode');
assert.match(worker, /if\(liveOnly\)[\s\S]*source:'unavailable'[\s\S]*source:'d1'/, 'live-only mode must never return the static archive');
console.log('Homepage news freshness: D1-only feed and no stale snapshot fallback.');
