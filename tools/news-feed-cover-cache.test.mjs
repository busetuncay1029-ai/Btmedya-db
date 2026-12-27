import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { enrichNewsCoverItems } from "../src/news-cover-enrichment.js";

const inventory = new Map([["balikesir-yol-calismasi", "grafik"]]);
const duplicate = new Set(["duplicate-story"]);
inventory.tekrarSlugs = duplicate;
const pick = (item, covers) => {
  if (covers.tekrarSlugs.has(item.slug)) return "";
  return covers.has(item.slug) ? `/assets/haber-kapak/${item.slug}.webp` : "";
};
const items = enrichNewsCoverItems([
  { slug: "balikesir-yol-calismasi", cover_url: "/assets/paylasim/haberler.webp", archive_note: "Eski kayıt" },
  { slug: "duplicate-story", cover_url: "/assets/haber-kapak/duplicate-story.webp" },
  { slug: "missing-story", cover_url: "/assets/haber-kapak/old-missing.webp" },
], inventory, pick);

assert.equal(items[0].cover_url, "/assets/haber-kapak/balikesir-yol-calismasi.webp");
assert.equal(items[0].kapak_turu, "grafik");
assert.match(items[0].cover_credit, /gerçek fotoğraf değildir/);
assert.equal(items[1].cover_url, "", "duplicate cached cover must be removed, not restored from stale KV");
assert.equal(items[2].cover_url, "", "missing cover must not retain an old or generic URL");

const worker = readFileSync(new URL("../src/worker.js", import.meta.url), "utf8");
const liveFeed = readFileSync(new URL("../public/haberler-akisi.js", import.meta.url), "utf8");
assert.match(liveFeed, /function kapak\(n\) \{ return kapakYoluDogrula\(n, n\.cover_url\); \}/, "live feed must validate story cover URLs instead of guessing a default");
assert.match(liveFeed, /function kare\(n\) \{ return kapakYoluDogrula\(n, n\.cover_card_url\); \}/, "square cards must only use the inventory-verified API field");
assert.doesNotMatch(liveFeed, /haberler\.webp|GÖRSEL KAYDI YOK|Kapak bekliyor/, "live feed must not use shared cover placeholders");
assert.match(liveFeed, /ÖZGÜN EDİTORYAL GRAFİK/, "missing photos must render a branded story-specific editorial graphic");
assert.match(worker, /const items=await cachedNewsWithCovers\(hot\.items\)/, "both KV hot-cache paths must re-enrich covers");
assert.match(worker, /const snapshotItems=await cachedNewsWithCovers\(publishedSnapshot\.items\)/, "last-good snapshot must use the same cover enrichment");
assert.match(worker, /cover_card_url:kapakKareSec\(n,inventory\)/, "cached news responses must expose verified textless cover variants");
assert.match(worker, /v\.cardSlugs=new Set\(\)/, "worker must inventory actual -foto.webp files before using them");
assert.match(worker, /const yedekGorsel=\(n,kompakt=false\)/, "server-rendered category cards must have a story-specific visual fallback");
assert.match(worker, /cover_card_url:kapakKareSec/, "D1 and static news items must include the verified card image URL");
assert.doesNotMatch(worker, /haberler\.webp|Kapak bekliyor · genel yer tutucu|genel haber yer tutucusu/, "server-rendered category pages must not reuse generic placeholders");
console.log("NEWS_FEED_COVER_CACHE_ENRICHMENT_TESTS_OK");
