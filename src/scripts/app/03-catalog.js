// 03 - katalogas: kvapai, šeimos, kategorijos, nustatymai. Pradžioje - surinkimo metu įdėtas window.VAIDORE_CATALOG
// (iš duomenų bazės arba src/data/catalog.json), vėliau setCatalog() pakeičia jį šviežiais duomenimis iš Supabase (20-supabase.js).
// Visi kintamieji - let: po atnaujinimo perskaičiuojami (BY_ID, paieškos indeksas…).
let CAT, SET, PRODUCTS, ALL_PRODUCTS, BY_ID, FAMILY, CATEGORY, SEARCH_IX, DISC, NOTE_IMG, SCENT_INFO;
// v70: katalogo parašas - lyginama be laukų, kurių į puslapį įdėtas katalogas neturi arba turi kitaip (prekių „updated“;
// lietuviškame puslapyje - vertimai „i18n“). CAT_SIG - GAUTŲ (dar nepakeistų) duomenų parašas: setCatalog() prekes
// papildo (originalo nuotrauka iš to paties kvapo, talpos, vertimai), todėl lyginant su CAT jie skirdavosi visada ir
// po kiekvieno įkėlimo visas puslapis būdavo perpieštas - nuotraukos kraudavosi iš naujo, karuselės nušokdavo.
// Raktų tvarka nesvarbi (įdėtame kataloge ir iš bazės ji skiriasi) - objektų raktai surikiuojami.
let CAT_SIG = "";
function catalogSig(c) {
  return JSON.stringify(c, (k, v) => {
    if (k === "updated" || (k === "i18n" && LANG === "lt")) return undefined;
    if (!v || typeof v !== "object" || Array.isArray(v)) return v;
    const o = {};
    for (const x of Object.keys(v).sort()) o[x] = v[x];
    return o;
  });
}
// v36: kvepalai parduotuvėje - tik jei yra bent vienas matomas kvepalų produktas (administravime visus kvepalus paslėpus -
// dingsta ir visa kvepalų sąsaja: „Kvepalai ▾“, mėginukai, atradimų rinkinys, kvapo testas; meniu - „Kvapai“ pagal lytį)
let PERF = true;
// Bendras sąrašo puslapis (paieška, „Naujienos“, kvapo šeimos): su kvepalais - kvepalai, be jų - visos prekės
const shopHome = () => (PERF ? "kvepalai" : "visos-prekes");
const shopHomeName = () => (PERF ? t("type.kvepalai.title") : t("shop.all.title"));
const SAMPLE_ML = 2;
// Buteliukų talpos - tik 33 ml ir 100 ml (+ 2 ml mėginukas). Kitos (seni 30 / 50 ml įrašai) parduotuvėje nerodomos.
const BOTTLE_ML = [33, 100];

// Prekės tipai (v13, v15 - 5 tipai; v34 - + namų purškikliai, kaitinami vaškai, aromalempos): pradžios plytelės, meniu,
// katalogo puslapiai /<tipas>.
// Lytis, mėginukas 2 ml, koncentracija ir talpos 33 / 100 ml - tik kvepalams. Tipas be prekių - nerodomas.
// scented - turi kvapą (elektrinis difuzorius - prietaisas be kvapo); n - daiktavardis skaičiui (1 / 2 / 10).
const TYPES = [
  { id: "kvepalai", scented: true },
  { id: "difuzoriai", scented: true },
  { id: "zvakes", scented: true },
  { id: "aliejai", scented: true },
  { id: "elektriniai-difuzoriai", scented: false },
  { id: "purskikliai", scented: true },
  { id: "automobiliu-kvapai", scented: true }, // v46: automobilių kvapai (8 ml pakabinamas flakonas)
  { id: "vaskai", scented: true },
  { id: "aromalempos", scented: false }
].map(x => ({ ...x, name: t(`type.${x.id}.name`), one: t(`type.${x.id}.single`), title: t(`type.${x.id}.title`) }));
// Kiek prekių: „3 kvapai“ / „3 fragrances“ (v33: žodyne type.<id>.count)
const typeCount = (id, n) => (!id && !PERF ? tn("shop.count.items", n) : tn(`type.${TYPE.has(id) ? id : "kvepalai"}.count`, n));
const TYPE = new Map(TYPES.map(tx => [tx.id, tx]));
const typeOf = p => (TYPE.has(p?.type) ? p.type : "kvepalai");
const isPerfume = p => typeOf(p) === "kvepalai";
// Prietaisai be kvapo (v34): elektrinis difuzorius, aromalempa - be talpų pasirinkimo, „1 vnt.“
const DEVICE_TYPES = new Set(["elektriniai-difuzoriai", "aromalempos"]);
const isDevice = p => DEVICE_TYPES.has(typeOf(p));
// Su alkoholiu (degus skystis - tik antžeminis transportas, v33g): kvepalai ir namų purškikliai (v34)
const hasAlcohol = p => isPerfume(p) || typeOf(p) === "purskikliai";
const hasSample = p => isPerfume(p) && Number(p.sample) > 0;
const perfumes = () => PRODUCTS.filter(isPerfume);
const typesInUse = () => TYPES.filter(tx => PRODUCTS.some(p => typeOf(p) === tx.id));
// Po pavadinimu - „Eau de Parfum“ kvepalams, tipas kitoms prekėms
const kindName = p => (isPerfume(p) ? CONC_NAME[p.conc] || p.conc : TYPE.get(typeOf(p)).one);
const GENDER_NAME = { moterims: t("gender.moterims"), vyrams: t("gender.vyrams"), unisex: t("gender.unisex") };
// Unisex kvapai rodomi ir „Moterims“, ir „Vyrams“ (puslapiai, skyriai, plytelės); „Unisex“ - tik unisex (v20)
const forGender = (p, g) => !g || g === "all" || p.gender === g || (p.gender === "unisex" && (g === "moterims" || g === "vyrams"));
// Lyties puslapio pavadinimas: su kvepalais - „Kvepalai moterims“, be jų (v36) - „Kvapai moterims“ (visos prekės pagal originalo lytį)
const genderTitle = g => t(PERF ? `gender.title.${g}` : `gender.scents.${g}`);
const CONC_NAME = { EDT: "Eau de Toilette", EDP: "Eau de Parfum", Parfum: "Parfum", Extrait: "Extrait de Parfum" };
// Tipo savybės (products.attrs) - tos pačios kaip administravime (13-autofill.js)
const ATTR_DEFS = {
  difuzoriai: [
    ["sticks", t("attr.sticks"), t("unit.pcs")],
    ["weeks", t("attr.weeks"), t("unit.weeks")]
  ],
  zvakes: [
    ["burn", t("attr.burn"), t("unit.h")],
    ["wax", t("attr.wax"), ""],
    ["wick", t("attr.wick"), ""]
  ],
  aliejai: [
    ["weeks", t("attr.weeks"), t("unit.weeks")],
    ["forDiffuser", t("attr.forDiffuser"), ""]
  ],
  "elektriniai-difuzoriai": [
    ["tank", t("attr.tank"), "ml"],
    ["runtime", t("attr.runtime"), t("unit.h")],
    ["light", t("attr.light"), ""]
  ],
  purskikliai: [["forTextile", t("attr.forTextile"), ""]],
  "automobiliu-kvapai": [
    ["days", t("attr.days"), t("unit.days")],
    ["glass", t("attr.glass"), ""],
    ["cap", t("attr.cap"), ""]
  ],
  vaskai: [
    ["pieces", t("attr.pieces"), t("unit.pcs")],
    ["wax", t("attr.wax"), ""],
    ["forBurner", t("attr.forBurner"), ""]
  ],
  aromalempos: [
    ["material", t("attr.material"), ""],
    ["dims", t("attr.dims"), "cm"],
    ["heat", t("attr.heat"), ""]
  ]
};
// Prekės savybės puslapiui: [[pavadinimas, reikšmė]] (tik įrašytos)
const attrList = p =>
  (ATTR_DEFS[typeOf(p)] || [])
    .filter(([k]) => p.attrs?.[k] != null && p.attrs[k] !== "" && p.attrs[k] !== false)
    .map(([k, label, unit]) => [label, p.attrs[k] === true ? t("common.yes") : nb(`${attrVal(p.attrs[k])}${unit ? ` ${unit}` : ""}`)]);
const LEVEL = ["", t("level.1"), t("level.2"), t("level.3"), t("level.4"), t("level.5")];
const LASTS = ["", "2-3", "3-5", "5-7", "7-9", "9+"].map(x => (x ? `${x} ${t("unit.h")}` : ""));

// v33: kita kalba - vertimai (i18n.<kalba>) uždedami ant kopijos: prekės, šeimos, kolekcijos, kvapai, nustatymai.
// Lietuviški tekstai lieka o.lt (paieškai); originalas (telefono atmintyje, bazėje) nekeičiamas.
const LT_PREFIX_TYPE = {
  "kvapni žvakė": "zvakes",
  "aromatinis aliejus": "aliejai",
  "namų kvapų difuzorius": "difuzoriai",
  difuzorius: "difuzoriai",
  "elektrinis difuzorius": "elektriniai-difuzoriai",
  "namų purškiklis": "purskikliai",
  "kaitinamas vaškas": "vaskai",
  "automobilio kvapas": "automobiliu-kvapai",
  aromalempa: "aromalempos"
};
const LT_NAME_PREFIX = /^(kvapni žvakė|aromatinis aliejus|namų kvapų difuzorius|elektrinis difuzorius|difuzorius|namų purškiklis|kaitinamas vaškas|automobilio kvapas|aromalempa)(?=\s)/i;
function localizeCatalog(c) {
  c = JSON.parse(JSON.stringify(c));
  const over = o => {
    const tr = o?.i18n?.[LANG];
    if (tr && typeof tr === "object")
      for (const [k, v] of Object.entries(tr))
        if (typeof v === "string" ? v.trim() : v != null && typeof v !== "object") {
          (o.lt ??= {})[k] = o[k];
          o[k] = v;
        }
    return o;
  };
  for (const k of ["products", "families", "categories", "scents"]) (c[k] || []).forEach(over);
  // Neišverstas pavadinimas su lietuvišku tipo priešdėliu („Kvapni žvakė X“) - tipas verčiamas automatiškai („Scented candle X“)
  for (const p of c.products || [])
    if (!p.i18n?.[LANG]?.name) {
      const m = String(p.name || "").match(LT_NAME_PREFIX);
      if (m) p.name = `${t(`type.${LT_PREFIX_TYPE[m[1].toLowerCase()]}.single`)}${p.name.slice(m[1].length)}`;
    }
  c.settings = localizeSettings(c.settings || {});
  return c;
}
// Nustatymų vertimai (settings.i18n.<kalba>) - pagal stabilius raktus: objektai (hero, story, inspired, discovery, business)
// sujungiami, tekstai (tagline, dispatch) pakeičiami, sąrašai - pagal id (rails, shipping, slides, topbar.items) ar key (tiles)
function localizeSettings(S) {
  const tr = S?.i18n?.[LANG];
  if (!tr || typeof tr !== "object") return S;
  const byId = (list, map, key = "id") => (Array.isArray(list) ? list.map(x => (x && map?.[x[key]] ? { ...x, ...clean(map[x[key]]) } : x)) : list);
  const clean = o => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => (typeof v === "string" ? v.trim() : v != null)));
  const out = { ...S };
  for (const k of ["hero", "story", "inspired", "discovery", "business", "gift"]) if (tr[k] && S[k]) out[k] = { ...S[k], ...clean(tr[k]) };
  for (const k of ["tagline", "dispatch"]) if (typeof tr[k] === "string" && tr[k].trim()) out[k] = tr[k];
  out.rails = byId(S.rails, tr.rails);
  out.shipping = byId(S.shipping, tr.shipping);
  out.slides = byId(S.slides, tr.slides);
  out.tiles = byId(S.tiles, tr.tiles, "key");
  if (S.topbar?.items) out.topbar = { ...S.topbar, items: byId(S.topbar.items, tr.topbar) };
  return out;
}
function setCatalog(c) {
  CAT_SIG = catalogSig(c);
  plainDeep(c); // v30: įdėtas, išsaugotas telefone ar iš bazės - be ilgų brūkšnių
  // v71: rinka - turinys, kainos rinkos valiuta, prekių matomumas, nuolaidos (market.js - tas pats kaip serveryje)
  const raw = c;
  if (c.market) c = { ...mkCatalog(c, c.market), market: c.market };
  Object.defineProperty(c, "raw", { value: raw, enumerable: false, configurable: true });
  if (LANG !== "lt") c = localizeCatalog(c);
  CAT = c;
  for (const p of c.products) {
    if (!TYPE.has(p.type)) p.type = "kvepalai";
    if (p.type !== "kvepalai") continue; // difuzorių ir aliejų talpos - laisvos
    const ok = (p.sizes || []).filter(s => BOTTLE_ML.includes(Number(s.ml)));
    if (ok.length) p.sizes = ok;
  }
  // Originalo nuotrauka (v22): jei prekė jos neturi - imama iš to paties kvapo (scent) arba to paties originalo prekės
  const inspKey = s => fold(String(s || "")).replace(/[^a-z0-9]+/g, " ").trim();
  const byScent = new Map(),
    byInsp = new Map();
  for (const p of c.products)
    if (p.inspiredImage) {
      if (p.scent && !byScent.has(p.scent)) byScent.set(p.scent, p.inspiredImage);
      if (inspKey(p.inspired) && !byInsp.has(inspKey(p.inspired))) byInsp.set(inspKey(p.inspired), p.inspiredImage);
    }
  for (const p of c.products) if (!p.inspiredImage && p.inspired) p.inspiredImage = (p.scent && byScent.get(p.scent)) || byInsp.get(inspKey(p.inspired)) || "";
  SET = window.__vdPreviewSet ? { ...c.settings, ...window.__vdPreviewSet } : c.settings; // administravimo peržiūra (25)
  // v29: natų biblioteka (natos vardas → nuotrauka) ir bendrų kvapų nuotaikos juosta (28-story.js - moodOf).
  // Produktų objektai nekeičiami - kitaip kiekvienas katalogo atnaujinimas perpieštų puslapį.
  // Numatytoji biblioteka (data/notes.json - ingredientai iš tikrų produktų nuotraukų), bazės įrašai ją papildo ir perrašo
  NOTE_IMG = new Map([...(window.VAIDORE_NOTES || []), ...(c.noteMedia || [])].filter(n => n?.name && n.image).map(n => [noteKey(n.name), { name: n.name, image: n.image }]));
  SCENT_INFO = new Map((c.scents || []).filter(s => s?.id).map(s => [s.id, s]));
  ALL_PRODUCTS = c.products;
  PRODUCTS = c.products.filter(p => p.visible !== false);
  BY_ID = new Map(c.products.map(p => [p.id, p]));
  FAMILY = new Map(c.families.map(f => [f.id, f]));
  CATEGORY = new Map((c.categories || []).map(x => [x.id, x]));
  PERF = PRODUCTS.some(isPerfume);
  DISC = PERF ? SET.discovery || null : null;
  SEARCH_IX = new Map(
    c.products.map(p => [
      p.id,
      fold(
        [
          p.name,
          p.lt?.name || "",
          (SET.inspired?.show !== false && p.inspired) || "",
          p.tagline,
          p.lt?.tagline || "",
          familyName(p.family),
          GENDER_NAME[p.gender],
          p.conc,
          CONC_NAME[p.conc],
          ...(p.categories || []).map(id => CATEGORY.get(id)?.name || ""),
          ...p.notes.top,
          ...p.notes.heart,
          ...p.notes.base,
          ...(LANG === "lt" ? [] : [...p.notes.top, ...p.notes.heart, ...p.notes.base].map(noteName)),
          TYPE.get(p.type)?.one || ""
        ].join(" ")
      )
    ])
  );
}
// Natos raktas natų bibliotekai: be diakritikų, mažosiomis, vienas tarpas („Tabako  Lapai“ = „tabako lapai“)
function noteKey(s) {
  return fold(s).replace(/\s+/g, " ").trim();
}
const visibleFamilies = () => CAT.families.filter(f => f.visible !== false);
const visibleCategories = () => (CAT.categories || []).filter(c => c.visible !== false).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));

const minPrice = p => Math.min(...p.sizes.map(s => s.price));
// Akcija: tūrio „was“ - ankstesnė kaina (administratorius įrašo tik tikrą - mažiausią per 30 d., Omnibus direktyva)
const wasOf = (p, ml) => {
  const s = ml === SAMPLE_ML ? null : p.sizes.find(x => x.ml === ml);
  return s?.was > s?.price ? s.was : null;
};
const cheapestSize = p => p.sizes.reduce((a, b) => (b.price < a.price ? b : a), p.sizes[0]);
const onSale = p => p.sizes.some(s => s.was > s.price);
// Didžiausia nuolaida, % (pagal tikrą seną kainą - sizes[].was)
const salePct = p => Math.max(0, ...p.sizes.filter(s => s.was > s.price).map(s => Math.round((1 - s.price / s.was) * 100)));
// „Didžiausios nuolaidos“ - turimi kvapai su nuolaida, didžiausia nuolaida pirma
const saleList = () => PRODUCTS.filter(p => inStock(p) && onSale(p)).sort((a, b) => salePct(b) - salePct(a) || a.rank - b.rank);
// „Bestselleriai“ - populiariausi (eilė „rank“ - administravimo skydelyje)
const BEST_N = 8;
const bestList = () => [...PRODUCTS].sort((a, b) => a.rank - b.rank).slice(0, BEST_N);
// Trys būdingiausios natos (po vieną iš viršutinių, širdies, bazinių) - kortelėse ir kvapo puslapyje
const keyNotes = p => [p.notes.top[0], p.notes.heart[0], p.notes.base[0]].filter(Boolean).map(noteName);
// Vidutinis įvertinimas iš tikrų atsiliepimų (be įvertinimo - null)
function ratingOf(p) {
  const r = (p.reviews || []).filter(x => x?.rating);
  return r.length ? { avg: r.reduce((s, x) => s + x.rating, 0) / r.length, n: r.length } : null;
}
const familyName = id => L(FAMILY?.get(id), "name") || "";
// v33: duomenų bazės tekstai kalba - natos (žodynas src/i18n/notes.en.json, įdedamas tik į EN puslapius), savybių reikšmės
// (žodyno raktai „val.…“), išsiuntimo laikas (settings.i18n.en.dispatch)
// v73: natų pavadinimai puslapio kalba (src/i18n/notes.<kalba>.json → window.VAIDORE_NOTES_EN / _PL)
const NOTE_EN = window[`VAIDORE_NOTES_${LANG.toUpperCase()}`] || {};
const noteName = n => (LANG === "lt" ? n : NOTE_EN[fold(n).trim()] || n);
// v73: žodyno raktai ir su lietuviškomis raidėmis („val.sojų vaškas“), ir be jų („val.medine“)
const attrVal = v => (LANG === "lt" || typeof v !== "string" ? v : DICT[`val.${fold(v).trim()}`] || DICT[`val.${v.toLowerCase().trim()}`] || v);
const dispatchText = () => L(SET, "dispatch") || t("common.dispatchDefault");
const priceOf = (p, ml) => (ml === SAMPLE_ML ? p.sample : p.sizes.find(s => s.ml === ml)?.price);
// Talpos vienetas (v15): sizes[].unit - "g" (žvakės), "vnt" (elektrinis difuzorius), kitaip ml
const unitOf = (p, ml) => p?.sizes?.find(s => s.ml === ml)?.unit || "ml";
const sizeLabel = (ml, p) => {
  if (ml === SAMPLE_ML && (!p || isPerfume(p))) return nb(t("size.sample"));
  const u = unitOf(p, ml);
  return u === "vnt" ? `1 ${t("unit.pcs")}` : `${ml} ${u}`;
};
// „Įkvėpta Tom Ford - Tobacco Vanille“ - rodoma, jei kvapas turi lauką inspired ir nustatymuose neišjungta
const inspiredOf = p => (SET.inspired?.show !== false && p.inspired) || "";
// v74: originalų nuotraukos - VIENAS jungiklis visai parduotuvei (administravime Vitrina → Originalai, settings.inspired.photo):
// išjungus jų nėra niekur (kortelės, karuselės, prekės ir rinkinio puslapiai, rinkiniai, meniu, paieška, „Apie Vaidore“).
// Originalo nuotrauką rodyti TIK per inspImg(p), ne p.inspiredImage tiesiogiai (check.mjs tai tikrina).
const inspPhotoOn = () => SET.inspired?.show !== false && SET.inspired?.photo !== false;
const inspImg = p => (inspPhotoOn() && p?.inspiredImage) || "";
// v74: originalo pavadinimas visur su priešdėliu - „Įkvėpta X“ / „Inspired by X“ / „Inspiracja X“ (insp.pre žodynuose)
const inspText = s => (s ? t("insp.title", { name: s }) : "");
// Originalo blokelis (v18): kairėje - kvadratinė originalo nuotrauka (nėra - prekės ženklo raidė), dešinėje - prekės ženklas
// ir kvapo pavadinimas. Kortelėje - vietoj natų (size "card"), produkto puslapyje - didesnis, vienoje eilutėje (size "pd"), paieškoje - "sm".
// „Tom Ford - Tobacco Vanille“ skaidoma per pirmą brūkšnį; be brūkšnio - tik pavadinimas.
function splitInspired(s) {
  const m = String(s || "").match(/^(.+?)\s+[\u2013\u2014-]\s+(.+)$/) || String(s || "").match(/^(.+?)\s*[\u2013\u2014]\s*(.+)$/);
  return m ? { brand: m[1].trim(), name: m[2].trim() } : { brand: "", name: String(s || "").trim() };
}
// v54c: originalo buteliukas - vienodo aukščio ir per vidurį, nepriklausomai nuo tuščių nuotraukos kraštų: pagal buteliuko
// ribas (imgBox - images.json, surinkimo metu) langelis tokio pločio kaip buteliukas, nuotrauka padidinama ir pastumiama,
// kad buteliukas užpildytų aukštį (96 %) ir būtų centre - tada pavadinimas visada per buteliuko vidurį ir arti jo.
// Ribų nėra (ką tik įkelta) - kvadratinis langelis, kaip anksčiau.
const INSP_FILL = 0.96;
function inspPhHTML(src, img) {
  const box = imgBox(src);
  if (!box || box.b - box.t <= 0 || box.r - box.l <= 0) return `<span class="inspPh">${img}</span>`;
  const ch = box.b - box.t;
  const cw = (box.r - box.l) * box.a;
  const ar = Math.min(1.3, Math.max(0.2, cw / ch)); // v75d: siauras buteliukas - siauras langelis (tarpas iki teksto vienodas)
  const s = Math.min(1 / ch, ar / cw) * INSP_FILL;
  const pct = v => `${(v * 100).toFixed(2)}%`;
  const cy = (box.t + box.b) / 2;
  const cx = (box.l + box.r) / 2;
  return `<span class="inspPh fit" style="--ar:${ar.toFixed(3)};--ih:${pct(s)};--iw:${pct((s * box.a) / ar)};--it:${pct(0.5 - cy * s)};--il:${pct(0.5 - (cx * s * box.a) / ar)}">${img}</span>`;
}
function inspiredHTML(p, size = "card") {
  const insp = inspiredOf(p);
  if (!insp) return "";
  const { brand, name } = splitInspired(insp);
  const px = { card: 40, pd: 52, sm: 30 }[size] || 40;
  // v54: visur vienodai - originalo buteliukas be fono ir rėmelio; be nuotraukos (ar išjungus nuotraukas, v74) - tik pavadinimas
  // v74b: originalo nuotrauka visur kaip anksčiau - prieš „Įkvėpta …“
  const src = inspImg(p);
  const img = src ? inspPhHTML(src, `<img ${imgAttrs(src, `${px * 2}px`)} alt="" width="${px}" height="${px}" loading="lazy" decoding="async" />`) : "";
  // v74: priešdėlis „Įkvėpta“ / „Inspired by“ / „Inspiracja“ - prieš prekės ženklą (.inspPre)
  return `<span class="insp insp-${size}${src ? "" : " noPh"}" title="${esc(inspText(insp))}">${img}<span class="inspTxt"><span class="inspPre">${esc(t("insp.pre"))}&nbsp;</span>${
    brand ? `<span class="inspBrand">${esc(brand)}</span> ` : ""
  }<span class="inspName">${esc(name)}</span></span></span>`;
}
const cardSub = p => (isPerfume(p) ? `${familyName(p.family)} · ${p.conc}` : TYPE.get(typeOf(p)).one);
// Po pavadinimu produkto puslapyje: trys natos; prekei be natų (elektrinis difuzorius) - šūkis
const productUrl = p => `${typeOf(p)}/${p.id}`;
// Likutis: laukas stock (nėra - neskaičiuojama, 0 - laikinai išparduota). Tą pačią taisyklę tikrina serveris.
const inStock = p => p.stock == null || p.stock > 0;
// Atradimų rinkinys (settings.discovery): bet kurie N mėginukų už fiksuotą kainą. Krepšelio eilutė { id, ml: 0, qty, picks }.
const isDisc = id => !!DISC && id === DISC.id;
const SAMPLEABLE = () => PRODUCTS.filter(p => inStock(p) && hasSample(p));

function matches(p, q) {
  if (!q) return true;
  const ix = SEARCH_IX.get(p.id) || "";
  return fold(q)
    .split(/\s+/)
    .filter(Boolean)
    .every(w => ix.includes(w));
}
setCatalog(window.VAIDORE_CATALOG);
