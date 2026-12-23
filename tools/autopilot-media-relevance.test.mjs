import assert from "node:assert/strict";
import { mediaTitleMatchesStory, editorialCoverPrompt, fetchLicensedSourceCover, generateAutopilotImage } from "../src/autopilot.js";

assert.equal(
  mediaTitleMatchesStory(
    "BTMEDYA Haber - SPK'den Şirketlerin İhraç Başvurularına Onay",
    "TCDD İşletmesi Genel Müdürlüğü 77 işçi alacak"
  ),
  false,
  "A same-category SPK image must not be assigned to a TCDD recruitment story"
);
assert.equal(
  mediaTitleMatchesStory(
    "TCDD 77 İşçi Alımı - İş İlanı Görseli",
    "TCDD İşletmesi Genel Müdürlüğü 77 işçi alacak"
  ),
  true,
  "A subject-matched TCDD cover should pass"
);
assert.equal(
  mediaTitleMatchesStory(
    "Balıkesir Ekonomi Haberleri",
    "TCDD İşletmesi Genel Müdürlüğü 77 işçi alacak"
  ),
  false,
  "Category and generic editorial terms are not subject matches"
);
assert.equal(mediaTitleMatchesStory("", "TCDD 77 işçi alacak"), false);
assert.equal(mediaTitleMatchesStory("TCDD 77 işçi alacak", ""), false);

const generatedPrompt=editorialCoverPrompt({
  title:"Türkiye'nin rüzgâr ve güneş enerjisi gücü 45 bin megavatı aştı",
  excerpt:"Rüzgâr ve güneş enerjisinin toplam kurulu gücü yükseldi.",
  article_text:"Enerji ve Tabii Kaynaklar Bakanı açıklama yaptı."
});
assert.match(generatedPrompt,/rüzgâr ve güneş enerjisi/i);
assert.match(generatedPrompt,/wide horizontal news scene for a 16:9 center crop/);
assert.match(generatedPrompt,/No words, no letters/);
assert.match(generatedPrompt,/not a generic category symbol/);
assert.match(generatedPrompt,/Do not invent or depict a real identifiable person/);

assert.equal(await fetchLicensedSourceCover({MEDIA:{put:async()=>{throw new Error("must not fetch")}}},{
  source_image_url:"https://publisher.example/photo.jpg",source_image_rights:"unknown",source_host:"publisher.example"
}),null,"unknown image rights must never be treated as permission");
assert.equal(await fetchLicensedSourceCover({MEDIA:{put:async()=>{throw new Error("must not fetch")}}},{
  source_image_url:"https://evil.example/photo.jpg",source_image_rights:"open",source_host:"publisher.example"
}),null,"image host must belong to the trusted publisher host");


const originalFetch=globalThis.fetch;
let storedKey="";
let storedMediaValues=null;
const mediaDb={
  prepare(sql){
    assert.match(sql,/source_note,source_url,license_url/);
    return {bind(...values){storedMediaValues=values;return {run:async()=>({success:true})}}};
  }
};
try{
  globalThis.fetch=async()=>new Response(new Uint8Array([0xff,0xd8,0xff,0xd9]),{status:200,headers:{"content-type":"image/jpeg"}});
  const sourceCover=await fetchLicensedSourceCover({
    DB:mediaDb,
    MEDIA:{put:async(key,bytes,options)=>{storedKey=key;assert.equal(bytes.byteLength,4);assert.equal(options.httpMetadata.contentType,"image/jpeg");}}
  },{
    source_image_url:"https://cdn.publisher.example/photo.jpg",
    source_image_rights:"open",
    source_image_license:"https://creativecommons.org/licenses/by/4.0/",
    source_host:"www.publisher.example",
    source_url:"https://www.publisher.example/news/story",
    source_name:"Publisher",
    source_image_alt:"Rüzgâr ve güneş enerjisi santrali",
    title:"Rüzgâr ve güneş enerjisi kurulu gücü 45 bin megavatı aştı"
  });
  assert.ok(sourceCover?.cover_url,"licensed source image should become the primary cover");
  assert.ok(storedKey.startsWith("source-covers/")&&storedKey.endsWith(".jpg"));
  assert.equal(sourceCover.media_rights,'cc_by');
  assert.match(sourceCover.attribution_note,/Publisher/);
  assert.match(sourceCover.attribution_note,/creativecommons/);
  assert.ok(storedMediaValues,"media record must store provenance");
  assert.ok(storedMediaValues.includes("https://www.publisher.example/news/story"));
  assert.ok(storedMediaValues.includes("https://creativecommons.org/licenses/by/4.0/"));
}finally{globalThis.fetch=originalFetch}

// FLUX.1 Schnell accepts prompt/steps, not width or height parameters.
// The site derives truthful dimensions from the returned JPEG bytes.
const generatedJpeg=new Uint8Array([
  0xff,0xd8,0xff,0xc0,0x00,0x11,0x08,0x02,0x40,0x04,0x00,0x03,
  0x01,0x11,0x00,0x02,0x11,0x00,0x03,0x11,0x00,0xff,0xd9
]);
let aiInput=null;
let uploadedDimensions=null;
const generated=await generateAutopilotImage({
  AI:{run:async(model,input)=>{assert.equal(model,"@cf/black-forest-labs/flux-1-schnell");aiInput=input;return {image:Buffer.from(generatedJpeg).toString("base64")};}},
  MEDIA:{put:async(key,bytes)=>{uploadedDimensions=bytes.byteLength;}}
},{prompt:"A distinct editorial illustration about a railway story",title:"Demiryolu haberi"});
assert.deepEqual(Object.keys(aiInput),["prompt"],"FLUX.1 Schnell must not receive unsupported width/height arguments");
assert.equal(generated.ok,true);
assert.equal(generated.width,1024);
assert.equal(generated.height,576);
assert.equal(generated.aspect,"16:9");
assert.equal(uploadedDimensions,generatedJpeg.byteLength);

console.log("AUTOPILOT_MEDIA_RELEVANCE_TESTS_OK");