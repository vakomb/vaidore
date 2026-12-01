// 36 - lengvos nuotraukos (v50). Kiekvienai katalogo nuotraukai yra WebP kopijos keliais pločiais (320 / 640 / 1024 / 1600,
// ne didesnės už originalą): tools/optimize-images.py → img/o/<raktas>-<plotis>.webp ir src/data/images.json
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
const imgUrl = (e, w) => `img/o/${e.k}-${w}.webp`;
// Kopijų rinkinys (srcset) ir atsarginis src (640 px arba didžiausia mažesnė) - tam pačiam <img> ar <source>
function imgSrcset(src) {
  const e = imgEntry(src);
  if (!e) return null;
  return { src: imgUrl(e, e.v.find(w => w >= 640) || e.v[e.v.length - 1]), srcset: e.v.map(w => `${imgUrl(e, w)} ${w}w`).join(", ") };
}
// <img> atributai: sizes - kiek ekrano pločio nuotrauka užima (pvz. „(min-width: 1024px) 340px, 80vw“)
function imgAttrs(src, sizes = "100vw") {
  const s = imgSrcset(src);
  return s ? `src="${s.src}" srcset="${s.srcset}" sizes="${sizes}"` : `src="${esc(src)}"`;
}
function imgBox(src) {
  const e = imgEntry(src);
  const b = e?.b;
  return b ? { t: b[0], b: b[1], l: b[2], r: b[3], a: e.w / e.h, cut: !!b[4] } : null;
}
