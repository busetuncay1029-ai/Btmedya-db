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
const brief={...valid,body:[
  "Balıkesir'de belediye ekipleri kent genelinde yeni bir çalışma başlattı. Resmî açıklamada çalışmaların kapsamı ve hedefi hakkında bilgi verildi. Uygulamanın ilgili mahallelerde yürütüleceği belirtildi. Çalışmanın ilgili güzergâhlarda planlandığı, kurumun duyurusunda vatandaşlarla paylaşıldı. Ekiplerin program doğrultusunda sahada görev yapacağı bildirildi.",
  "Yetkililer, planlanan çalışmanın vatandaşların günlük yaşamını kolaylaştırmasının amaçlandığını açıkladı. Çalışmanın takvimi ve uygulama alanları kurumun duyurusunda paylaşıldı. Başvuru ve bilgilendirme kanallarının kurumun resmî internet sitesinde yer aldığı belirtildi. Açıklamada uygulamanın hangi birimler tarafından yürütüleceğine de yer verildi.",
  "Ayrıntılı bilgi almak isteyen vatandaşların kurumun resmî internet sitesindeki açıklamayı takip edebileceği bildirildi. Duyuruda yer alan bilgiler dışında farklı bir tarih, ücret veya uygulama kapsamı açıklanmadı. Haber, kurumun yayımladığı açıklamadaki bilgilerle sınırlı tutuldu. Metinde adı geçen mahalleler, hizmet birimleri ve başlama takvimi yalnızca duyuruda aktarıldığı ölçüde haberleştirildi."
].join("\n\n")};
assert.equal(draftBodyQuality(brief).ok,true,"a complete 120+ word / 3-paragraph short news item should pass");
console.log("AUTOPILOT_DRAFT_QUALITY_TESTS_OK");