import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const worker = readFileSync(new URL('../src/worker.js', import.meta.url), 'utf8');
const start = worker.indexOf("if(path==='/api/public/media'");
const end = worker.indexOf('const aiToken', start);
assert.ok(start >= 0 && end > start, 'public media endpoint must exist');
const media = worker.slice(start, end);

assert.match(media, /const isCuratedStatic=x=>/,
  'curated media must be identified independently from the full image catalog');
assert.match(media, /const curatedStatic=staticItems\.filter\(isCuratedStatic\)\.sort/,
  'ordered portfolio entries and video posters must be prioritized before ordinary assets');
assert.match(media, /const regularStatic=staticItems\.filter\(x=>!isCuratedStatic\(x\)\)/,
  'ordinary assets must remain available after curated entries');
assert.match(media, /const items=\[\.\.\.curatedStatic,\.\.\.regularStatic,\.\.\.uniqueR2\]\.slice\(0,limit\)/,
  'API limit must not truncate curated portfolio order or video poster metadata');

const manifest = JSON.parse(readFileSync(new URL('../public/data/medya-listesi.json', import.meta.url), 'utf8'));
const isCurated = x => (x.sira !== undefined && x.sira !== null && String(x.sira).trim() !== '') || Boolean(x.poster);
const curated = manifest.filter(isCurated).sort((a, b) => {
  const an = Number(a.sira), bn = Number(b.sira);
  const ah = Number.isFinite(an), bh = Number.isFinite(bn);
  if (ah && bh) return an - bn;
  if (ah) return -1;
  if (bh) return 1;
  return String(a.title || '').localeCompare(String(b.title || ''), 'tr');
});
const regular = manifest.filter(x => !isCurated(x));
const first200 = [...curated, ...regular].slice(0, 200);
assert.equal(first200.filter(x => x.sira !== undefined && x.sira !== null && String(x.sira).trim() !== '').length, 8,
  'all eight ordered showcase items must survive the 200-item API limit');
assert.equal(first200.filter(x => x.poster).length, 2,
  'both video poster records must survive the 200-item API limit');

console.log('Public media curation: all ordered portfolio items and video posters survive API limits.');
