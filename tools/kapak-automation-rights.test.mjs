import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const generator=readFileSync(new URL("./kapak-otomasyonu.py",import.meta.url),"utf8");
assert.doesNotMatch(generator,/import\s+commons_gorsel/,"automatic covers must not use city-only Commons photo lookup");
assert.doesNotMatch(generator,/yer_fotografi\s*\(/,"location-only photos must not be assigned as story covers");
assert.match(generator,/konuya özgü, kaynak ve lisansı/i,"the generator must document the subject-specific rights gate");
assert.match(generator,/fotoğrafsız editoryal grafik/i,"no verified story photo must fall back to an editorial graphic");
console.log("COVER_AUTOMATION_PHOTO_RIGHTS_GUARD_OK");

const renderer=readFileSync(new URL("./haber-kapagi.py",import.meta.url),"utf8");
assert.match(renderer,/etiket = \("BTMEDYA GRAFİK" if not foto else/,"photo-free covers must be labelled as BTMEDYA graphics, not AI images");
assert.match(renderer,/else "grafik" if \(h.get\("vurgu"\) or not h.get\("foto"\)\)/,"photo-free covers must be classified as graphics in metadata");

const socialCard=readFileSync(new URL("./sosyal-kart.py",import.meta.url),"utf8");
assert.ok(socialCard.includes('if tur == "grafik":'),"photo-free graphic posts must use a dedicated social layout");
assert.ok(socialCard.includes("grafik_panel(im, renk)"),"photo-free social cards must render a vector graphic panel");
assert.ok(socialCard.includes('yol = gorsel(h["slug"])'),"non-graphic cards may reuse source image crops");

assert.match(renderer,/bilgi_karti_foto\(h, os\.path\.join\(hedef, h\["slug"\] \+ "-foto\.webp"\)\)/,"photo-free editorial covers must also produce their story-specific square feed asset");
assert.match(generator,/kart_varyanti_eksik/,"the hourly cover sweep must detect missing square variants on existing plans");
assert.match(generator,/not os\.path\.isfile\(kart_varyanti\)/,"existing plans should regenerate only when their square asset is missing");
console.log("COVER_CARD_VARIANT_COMPLETENESS_GUARD_OK");

assert.match(renderer,/def kare_vurgusu\(h\):/,"photo-free square covers must extract a headline/spot cue");
assert.match(renderer,/metin = baslik \+ " " \+ spot/,"square-card cues must use both headline and news excerpt");
assert.match(renderer,/deger_raw, etiket_raw = kare_vurgusu\(h\)/,"square covers must render the extracted story-specific cue rather than a repeated city label");
assert.match(generator,/KARE_VARYANT_SURUMU = 2/,"square-card design updates must have an explicit version");
assert.match(generator,/str\(plan_kaydi\.get\("kare_varyant_surumu"\) or ""\) != str\(KARE_VARYANT_SURUMU\)/,"existing generic squares must be regenerated once after the design version changes");
console.log("COVER_STORY_SPECIFIC_SQUARE_GUARD_OK");

const stiller=readFileSync(new URL("./sosyal-stilleri.py",import.meta.url),"utf8");
assert.match(stiller,/SOSYAL_STILLER = \("manset", "flas", "soru", "veri", "grafik"\)/,"social card style set must be explicit");
assert.match(stiller,/def stil_sec\(/,"every post must get a deterministic per-text style selection");
assert.match(socialCard,/stiller\.stil_sec/,"social card generator must route through the style engine");
assert.match(stiller,/def flas_karti\(/,"flash-news style must exist");
assert.match(stiller,/def soru_karti\(/,"question style must exist");
assert.match(stiller,/def veri_karti\(/,"data/list style must exist");
console.log("SOCIAL_CARD_STYLE_ENGINE_OK");
