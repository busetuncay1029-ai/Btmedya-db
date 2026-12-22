import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const source = readFileSync(new URL('../public/home.js', import.meta.url), 'utf8');
const start = source.indexOf('const loadNews = async');
const end = source.indexOf('filterBar?.addEventListener', start);
assert.ok(start >= 0 && end > start, 'loadNews block must exist');
const block = source.slice(start, end);
assert.doesNotMatch(block, /fetch\(['"]\/data\/haberler\.json['"]\)/, 'stale static news snapshot must not be used as a live-feed fallback');
assert.match(block, /allNews\s*=\s*\[\]/, 'failed live API must clear homepage news data');
console.log('Homepage news freshness: stale snapshot fallback disabled.');
