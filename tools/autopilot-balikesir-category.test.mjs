import assert from "node:assert/strict";
import { categoryFor } from "../src/autopilot.js";

const ayvalik=categoryFor({category:"Yerel",title:"AYVALIK’TA MOTOSİKLET SÜRÜCÜLERİNE GÜVENLİ SÜRÜŞ EĞİTİMİ VERİLDİ",source_url:"https://cumha.com.tr/ayvalikta-motosiklet-suruculerine-guvenli-surus-egitimi"});
assert.equal(ayvalik,"Balıkesir","Ayvalık local news should enter Balıkesir category");
const bandirma=categoryFor({category:"Yerel",title:"Bandırma'da yeni hizmet başladı",source_url:"https://example.org/bandirma"});
assert.equal(bandirma,"Balıkesir","Bandırma local news should enter Balıkesir category");
const bursa=categoryFor({category:"Yerel",title:"Bursa'da yerel etkinlik düzenlendi",source_url:"https://example.org/bursa"});
assert.equal(bursa,"Yerel","Other-city local news must stay in Yerel");
console.log("AUTOPILOT_BALIKESIR_CATEGORY_TESTS_OK");
