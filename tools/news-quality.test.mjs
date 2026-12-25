import assert from "node:assert/strict";
import {
  parseNewsDate,
  sourcePublicationTime,
  newsFreshness,
  ensureNewsSourcePublicationSchema,
  storyImageMatchesText
} from "../src/news-quality.js";

const now = Date.UTC(2026, 11, 23, 12, 0, 0);

assert.equal(parseNewsDate("2026-12-22T12:00:00.000Z"), Date.UTC(2026,11,22,12));
assert.equal(typeof ensureNewsSourcePublicationSchema,"function","news source-date migration must be exported for all automatic channels");
assert.equal(parseNewsDate("22.12.2026"), Date.UTC(2026,11,22,12));
assert.equal(parseNewsDate("22 Aralık 2026"), Date.UTC(2026,11,22,12));
assert.equal(parseNewsDate("03/04/2026"), Date.UTC(2026,3,3,12), "Turkish slash dates are day-first");
assert.ok(Number.isNaN(parseNewsDate("31.02.2026")), "invalid calendar days are rejected");
assert.ok(Number.isNaN(parseNewsDate("tarih bilinmiyor")));

const archived = {
  original_date: "18.11.2026",
  published_at: "2026-12-23T11:00:00.000Z",
  updated_at: "2026-12-23T11:55:00.000Z"
};
assert.equal(sourcePublicationTime(archived).field, "original_date");
assert.equal(newsFreshness(archived,{now}).ok, false, "Editing an archive must not revive it");

assert.equal(newsFreshness({published_at:"2026-12-22T12:00:00.000Z"},{now}).ok,true);
assert.equal(newsFreshness({published_at:"2026-12-22T12:00:00.000Z"},{now,sourceOnly:true}).ok,false,"CMS publication timestamps must not prove source freshness");
assert.equal(newsFreshness({original_date:"22.12.2026",published_at:"2026-12-23T11:00:00.000Z"},{now,sourceOnly:true}).ok,false,"legacy original_date is not proof of verified source provenance");
assert.equal(newsFreshness({original_date:"22.12.2026",source_date_kind:"unknown",published_at:"2026-12-23T11:00:00.000Z"},{now,sourceOnly:true}).ok,false,"legacy records default to an unverified state");
assert.equal(newsFreshness({original_date:"22.12.2026",source_date_kind:"published",published_at:"2026-12-23T11:00:00.000Z"},{now,sourceOnly:true}).ok,true,"verified source publication dates remain eligible");
assert.equal(newsFreshness({published_at:"2026-12-20T11:59:00.000Z"},{now}).ok,false);
assert.equal(newsFreshness({published_at:null},{now}).ok,false);
assert.equal(newsFreshness({published_at:"2026-12-24T12:00:00.000Z"},{now}).ok,false);

assert.equal(storyImageMatchesText("Ayvalık Limanı","Ayvalık Limanı yeni yolcu iskelesi"),true);
assert.equal(storyImageMatchesText("Futbol stadında maç oynanıyor","Ayvalık Limanı'nda yeni yolcu iskelesi açıldı"),false);
assert.equal(storyImageMatchesText("Balıkesir generic category news","Balıkesir'de öğretmenlere diyabet eğitimi verildi"),false);

console.log("news-quality checks passed");
