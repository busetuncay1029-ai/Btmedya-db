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
assert.match(liveFeed, /function kapak\\(n\\).*encodeURIComponent\\(n\\.slug\\).*haber-kapak/, "live feed must prefer a story-specific generated cover over a generic image");
assert.doesNotMatch(liveFeed, /function kapak\\(n\\) \\{ return n\\.cover_url \\|\\| '\\/assets\\/paylasim\\/haberler\\.webp'/, "live feed must not reuse a generic share placeholder");
assert.match(liveFeed, /GÖRSEL KAYDI YOK/, "missing image files must degrade to a neutral editorial placeholder");
assert.match(worker, /const items=await cachedNewsWithCovers\(hot\.items\)/, "both KV hot-cache paths must re-enrich covers");
assert.match(worker, /const snapshotItems=await cachedNewsWithCovers\(publishedSnapshot\.items\)/, "last-good snapshot must use the same cover enrichment");
console.log("NEWS_FEED_COVER_CACHE_ENRICHMENT_TESTS_OK");
