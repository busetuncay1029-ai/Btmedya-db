// Otomatik paylaşım hattı tazelik denetimleri:
// 1) Sabah Masası kaynak tarihini "published" olarak kaydeder.
// 2) 72 saatlik pencereyi aşan keşif kayıtları kuyruktan düşer.
// 3) Kategori kapağı JPEG'i otomatik paylaşımda reddedilmez.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kaynakYayinAlani } from "../src/sabah-masasi.js";
import { isStaleNewsIntelligence } from "../src/news-intelligence.js";

const sabah = kaynakYayinAlani("Mon, 25 Dec 2026 09:00:00 +0300", Date.parse("2026-12-25T12:00:00Z"));
assert.equal(sabah.source_date_kind, "published");
assert.equal(sabah.original_date, "2026-12-25T06:00:00.000Z");
assert.equal(kaynakYayinAlani("25.12.2026", Date.parse("2026-12-25T12:00:00Z")).source_date_kind, "published");
assert.equal(kaynakYayinAlani("", Date.parse("2026-12-25T12:00:00Z")).source_date_kind, "unknown");
assert.equal(kaynakYayinAlani("Mon, 25 Dec 2027 09:00:00 +0300", Date.parse("2026-12-25T12:00:00Z")).source_date_kind, "unknown");

const now = Date.parse("2026-12-25T12:00:00Z");
assert.equal(isStaleNewsIntelligence({ source_published_at: "2026-12-21T11:59:00Z" }, now), true);
assert.equal(isStaleNewsIntelligence({ source_published_at: "2026-12-22T13:00:00Z" }, now), false);
assert.equal(isStaleNewsIntelligence({ first_seen_at: "2026-12-20T00:00:00Z" }, now), true);
assert.equal(isStaleNewsIntelligence({}, now), false);

const direct = readFileSync(new URL("../src/direct-social.js", import.meta.url), "utf8");
assert.equal(direct.includes("static\\/kategori-kapak\\/|static\\/paylasim\\/"), false, "autopilot queue must accept category JPEG covers");
const metricool = readFileSync(new URL("../src/metricool-scheduler.js", import.meta.url), "utf8");
assert.ok(metricool.includes("&& !/\\.jpe?g$/i.test(String(row.media_key"), "metricool queue must keep the JPEG category cover allowance");
const sabahSource = readFileSync(new URL("../src/sabah-masasi.js", import.meta.url), "utf8");
assert.match(sabahSource, /source_date_kind,archive_note,updated_at/, "Sabah Masası insert must write source_date_kind");

console.log("OTOMATIK_PAYLASIM_TAZELIK_TESTS_OK");
