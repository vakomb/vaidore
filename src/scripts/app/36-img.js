// 36 - lengvos nuotraukos (v50; v63-v64 - ruošiamos surinkimo metu, tools/img-build.mjs). Kiekvienai katalogo nuotraukai
// yra WebP ir AVIF kopijos keliais pločiais (160-2560, ne didesnės už originalą) → img/o/<raktas>-<plotis>.webp|avif
// (→ window.VAIDORE_IMGS, tools/build.mjs). imgAttrs(src, sizes) - src + srcset + sizes: naršyklė pagal ekraną ir jo
// tankį pasirenka tinkamo dydžio kopiją (kokybė ta pati, failas ~5-8 kartus mažesnis). Šaltinio sąraše nėra (ką tik
// įkelta administravime) - originalas, kaip anksčiau. imgBox(src) - kategorijų plytelių kompozicijos ribos (07-home.js),
// apskaičiuotos surinkimo metu, todėl telefone nebereikia skaityti nuotraukos drobėje.
let IMGS = null;
function imgEntry(src) {
  if (!src) return null;
  IMGS ||= window.VAIDORE_IMGS || {};
  const s = String(src);
  const pre = `${SB?.url || "https://zzcafgpamvqbphztoalc.supabase.co"}/storage/v1/object/public/products/`;
  return IMGS[s.startsWith(pre) ? `~${s.slice(pre.length)}` : s] || null;
}
// v64: AVIF (tos pačios kokybės ~20 % lengvesnis), jei naršyklė jį rodo - tikrina index.html <head> (VD_AVIF, įsimenama
// localStorage vd_avif); nežinoma ar nerodo - WebP. Įrašas be a (senas images.json) - tik WebP
const imgFmt = (e, fmt) => (e.a && (fmt ? fmt === "avif" : window.VD_AVIF === true) ? "avif" : "webp");
const imgUrl = (e, w, fmt = "webp") => `img/o/${e.k}-${w}.${fmt}`;
// Kopijų rinkinys (srcset) ir atsarginis src (640 px arba didžiausia mažesnė) - tam pačiam <img> ar <source>.
// fmt - "avif" / "webp" (<picture> šaltiniams); be jo - pagal naršyklę
function imgSrcset(src, fmt) {
  const e = imgEntry(src);
  if (!e) return null;
  const f = imgFmt(e, fmt);
  return { src: imgUrl(e, e.v.find(w => w >= 640) || e.v[e.v.length - 1], f), srcset: e.v.map(w => `${imgUrl(e, w, f)} ${w}w`).join(", "), avif: !!e.a };
}
// v64: 3x ekranams (iPhone, daug Android) - 2x raiškos kopija: tokiame ekrane akimi neatskiriama, o failas ~2 kartus
// mažesnis. sizes kiekvienai daliai pridedamas variantas „(min-resolution: 2.5dppx) … ⅔ pločio“ (be JS skaičiavimų, tas
// pats tekstas ir preload - tools/build-site.mjs capSizes; jei keisite - abiejose vietose)
const HI_DPR = "(min-resolution: 2.5dppx)";
function capSizes(sizes) {
  const parts = String(sizes).split(",").map(x => x.trim()).filter(Boolean);
  const hi = parts.map(x => {
    const m = x.match(/^(.*?)\s*(\d+(?:\.\d+)?)(px|vw)$/);
    return m && `${HI_DPR}${m[1] ? ` and ${m[1]}` : ""} ${Math.round((m[2] * 200) / 3) / 100}${m[3]}`;
  });
  return hi.length && hi.every(Boolean) ? [...hi, ...parts].join(", ") : sizes;
}
// <img> atributai: sizes - kiek ekrano pločio nuotrauka užima (pvz. „(min-width: 1024px) 340px, 80vw“)
function imgAttrs(src, sizes = "100vw") {
  const s = imgSrcset(src);
  return s ? `src="${s.src}" srcset="${s.srcset}" sizes="${capSizes(sizes)}"` : `src="${esc(src)}"`;
}
function imgBox(src) {
  const e = imgEntry(src);
  const b = e?.b;
  return b ? { t: b[0], b: b[1], l: b[2], r: b[3], a: e.w / e.h, cut: !!b[4] } : null;
}
