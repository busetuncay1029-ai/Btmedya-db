import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const generator=readFileSync(new URL("./kapak-otomasyonu.py",import.meta.url),"utf8");
assert.doesNotMatch(generator,/import\s+commons_gorsel/,"automatic covers must not use city-only Commons photo lookup");
assert.doesNotMatch(generator,/yer_fotografi\s*\(/,"location-only photos must not be assigned as story covers");
assert.match(generator,/konuya özgü, kaynak ve lisansı/i,"the generator must document the subject-specific rights gate");
assert.match(generator,/fotoğrafsız editoryal grafik/i,"no verified story photo must fall back to an editorial graphic");
console.log("COVER_AUTOMATION_PHOTO_RIGHTS_GUARD_OK");
