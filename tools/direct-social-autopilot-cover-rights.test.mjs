import assert from "node:assert/strict";
import { autopilotCoverRightsError } from "../src/direct-social.js";

const job={media_key:"static/sosyal-kart/ornek-haber.jpg"};
const news={status:"published",cover_url:"/assets/sosyal-kart/ornek-haber.jpg"};
const credit={
  cover_url:"/assets/sosyal-kart/ornek-haber.jpg",
  photo_type:"archive",
  creator:"Fotoğrafçı",
  license:"CC BY 4.0",
  license_url:"https://creativecommons.org/licenses/by/4.0",
  source_url:"https://commons.wikimedia.org/wiki/File:Example.jpg"
};

assert.equal(autopilotCoverRightsError(job,news,credit),"");
assert.match(autopilotCoverRightsError({media_key:"static/kategori-kapak/balikesir-sosyal.jpg"},news,credit),/Kategori/);
assert.match(autopilotCoverRightsError(job,news,null),/künyesi yok/);
assert.match(autopilotCoverRightsError(job,{...news,cover_url:"/assets/another.jpg"},credit),/eşleşmiyor/);
assert.match(autopilotCoverRightsError(job,news,{...credit,photo_type:"graphic"}),/gerçek kaynak\/arşiv fotoğrafı/);
assert.match(autopilotCoverRightsError(job,news,{...credit,source_url:""}),/kaynak bağlantısı eksik/);
assert.match(autopilotCoverRightsError(job,news,{...credit,license_url:"javascript:alert(1)"}),/kaynak bağlantısı eksik/);

console.log("DIRECT_SOCIAL_AUTOPILOT_COVER_RIGHTS_TESTS_OK");
