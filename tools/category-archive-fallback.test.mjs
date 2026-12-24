import assert from "node:assert/strict";
import fs from "node:fs";
import { haberleriGuncellikteAyir } from "../src/kategori-sistemi.js";

const now=Date.parse("2026-12-24T03:00:00.000Z");
const rows=[
  {slug:"guncel",published_at:"2026-12-23T12:00:00.000Z"},
  {slug:"arsiv",published_at:"2026-12-09T12:00:00.000Z"},
  {slug:"gelecek",published_at:"2026-12-25T12:00:00.000Z"},
  {slug:"tarihsiz",published_at:""}
];
const split=haberleriGuncellikteAyir(rows,{now});
assert.deepEqual(split.current.map(x=>x.slug),["guncel"]);
assert.deepEqual(split.archive.map(x=>x.slug),["arsiv"]);
assert.deepEqual(split.future.map(x=>x.slug),["gelecek"]);
assert.equal(split.current.length+split.archive.length+split.future.length,3,"undated rows must not appear in public current or archive lists");

const worker=fs.readFileSync("src/worker.js","utf8");
const start=worker.indexOf("async function temizKategoriSayfasi");
const end=worker.indexOf("// Eski sorgu tabanlı kategori adresleri",start);
const route=worker.slice(start,end);
assert.match(route,/const archiveItems=eskiBolum\.filter\(ilceEslesir\)\.slice\(0,8\)/,"category pages must include a bounded historical archive");
assert.match(route,/Arşivden son haberler/,"archive content must have an explicit archive heading");
assert.match(route,/n\._arsiv\?'<span class="hm-format">ARŞİV/,"each historical card must carry a separate archive badge");
assert.match(route,/hm-kaynak.*gorselEtiketi\(n\)/,"archive status must not overwrite the actual image-source label");
assert.match(route,/Son 14 günde yeni haber yayımlanmadı/,"empty current feed must explain the 14-day window");
assert.match(route,/items\.length\+archiveItems\.length/,"CollectionPage ItemList must include visible archive stories");
assert.match(route,/ilceSayilari\[a\]=\(ilceSayilari\[a\]\|\|0\)\+1/,"district links must be derived from historical as well as current published stories");

console.log("BTMEDYA_CATEGORY_ARCHIVE_FALLBACK_TESTS_OK");
