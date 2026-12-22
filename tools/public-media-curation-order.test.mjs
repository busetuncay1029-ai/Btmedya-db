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

console.log('Public media curation: ordered portfolio assets and video posters survive API limits.');
