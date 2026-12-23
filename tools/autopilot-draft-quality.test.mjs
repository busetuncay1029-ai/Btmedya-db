import assert from "node:assert/strict";
import { draftBodyQuality, normalizeDraftParagraphs, sourceCopyRatio } from "../src/autopilot.js";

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

const continuous=[
  "Balıkesir Büyükşehir Belediyesi kent genelinde ulaşım hizmetlerine yönelik yeni bir düzenleme açıkladı.",
  "Kurumun duyurusunda uygulamanın hangi hatları ve durakları kapsadığı ayrıntılı biçimde belirtildi.",
  "Yolcuların sefer saatlerini resmî internet sitesi ve duyuru kanalları üzerinden kontrol etmesi istendi.",
  "Çalışmanın başlangıç tarihi ve uygulama süresi açıklamada ayrıca paylaşıldı.",
  "Belediye, değişikliklerin hizmet planlaması kapsamında yapıldığını bildirdi.",
  "Vatandaşların güncel bilgi için belediyenin resmî kanallarını takip edebileceği kaydedildi."
].join(" ");
const split=normalizeDraftParagraphs(continuous);
assert.ok(split.split(/\n\s*\n/).filter(Boolean).length>=3,"continuous AI text should be grouped into real paragraph blocks");
assert.equal(split.replace(/\s+/g," ").trim(),continuous.replace(/\s+/g," ").trim(),"paragraph normalization must not add, remove, or rewrite source sentences");
assert.ok(draftBodyQuality({...valid,body:split}).paragraphs>=3);
const twoSentences=normalizeDraftParagraphs("Balıkesir'de çalışma başladı. Kurum ayrıntıları açıkladı.");
assert.ok(draftBodyQuality({...valid,body:twoSentences}).paragraphs<3,"a short two-sentence teaser must remain below the paragraph gate");

const copiedSource=Array.from({length:9},(_,i)=>[
  "Balıkesir'de ilgili kurum tarafından yayımlanan açıklamada çalışma programının ayrıntıları paylaşıldı.",
  "Duyuruda uygulamanın kapsamı, başlangıç tarihi ve vatandaşların izlemesi gereken resmî kanallar açıklandı.",
  "Kurum, hizmet planının belirtilen takvim doğrultusunda uygulanacağını ve yeni bilgilerin resmî kanallardan duyurulacağını bildirdi."
][i%3]).join(" ");
assert.ok(sourceCopyRatio(copiedSource,copiedSource)>0.9,"verbatim source body must be recognized as copied");
assert.equal(draftBodyQuality({...valid,body:copiedSource},copiedSource).ok,false,"verbatim third-party source content must never pass as an original BTMEDYA draft");
assert.equal(normalizeDraftParagraphs("").length,0);
console.log("AUTOPILOT_DRAFT_QUALITY_TESTS_OK");
