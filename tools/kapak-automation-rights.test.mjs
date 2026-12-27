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
assert.ok(socialCard.includes('panel = Image.new("RGBA", (W, GORSEL_H), (*ZEMIN, 255))'),"graphic overlay base must match the upper panel dimensions");
assert.ok(socialCard.includes("Image.alpha_composite(panel, katman)"),"graphic overlay must composite with matching dimensions");
assert.ok(socialCard.includes('im.paste(panel.convert("RGB"), (0, 0))'),"composited panel must be pasted into the full social card");
