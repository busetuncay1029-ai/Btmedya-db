import assert from "node:assert/strict";
import { draftBodyQuality } from "../src/autopilot.js";

const valid={
 title:"TCDD 77 işçi alacak: Başvurular 25 Aralık'ta bitiyor",
 excerpt:"TCDD'nin 77 kişilik işçi alımında başvurular 25 Aralık'ta sona erecek; noter kurası 14 Ocak'ta yapılacak.",
 body:Array.from({length:5},(_,i)=>("TCDD'nin işçi alım ilanında görev ve başvuru şartları açıklandı. Adayların İŞKUR üzerinden başvuru yapması gerekiyor. İlan metninde belirtilen işyeri, mesleki eğitim ve sağlık koşulları başvuru öncesinde dikkatle incelenmeli. ").repeat(3)).join("\n\n")
};
assert.equal(draftBodyQuality(valid).ok,true);
assert.equal(draftBodyQuality({...valid,body:"Kısa metin."}).ok,false);
assert.equal(draftBodyQuality({...valid,excerpt:"kısa"}).ok,false);
console.log("AUTOPILOT_DRAFT_QUALITY_TESTS_OK");