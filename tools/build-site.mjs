// Svetainės surinkimas: node tools/build-site.mjs → aplankas site/ (Vercel: outputDirectory "site", cleanUrls; GitHub Pages - tas pats).
// Kiekvienam adresui - statinis HTML su savo title, description, kanoniniu adresu ir Open Graph (paieškos sistemoms
// ir dalinimuisi), statiniu turiniu #ssr ir schema.org duomenimis (v38, docs/SEO.md); viduje - ta pati programėlė,
// kuri pagal adresą parodo puslapį:
//   index.html, kvepalai/index.html, moterims.html, vyrams.html, unisex.html, meginukai.html,
//   kategorija/<id>.html, kvepalai/<id>.html (+ Product JSON-LD), pagalba.html, apie-mus.html,
//   krepselis.html, megstami.html, paskyra.html, admin.html (noindex), 404.html (nežinomi adresai - programėlė nusprendžia)
//   aciu.html, salygos.html, privatumas.html - statiniai puslapiai (src/pages/)
//   assets/admin.js, assets/admin.css - administravimo skydelis (įkeliamas tik /admin)
//   data/omniva.json, data/dpd.json, data/lpexpress.json - paštomatai; sitemap.xml, robots.txt, catalog.json + src/public/*
// Katalogas: iš Supabase (tools/db-catalog.mjs), nepavykus - src/data/catalog.json.
// Aplinkos kintamieji (nebūtini):
//   BASE_PATH=/vaidore/ - svetainė poaplankyje (GitHub Pages); numatyta „/“
//   SITE_URL     - kanoninių adresų pradžia (numatyta https://<settings.domain>)
//   NOINDEX=1    - peržiūros kopija: paieškos sistemoms neindeksuoti
//   NO_DB=1      - nesikreipti į duomenų bazę; CATALOG=kelias - kitas katalogas (testams); OUT=kelias - kitas aplankas
//   OMNIVA=0     - neparsiųsti paštomatų; OMNIVA_FILE=kelias - vietinis locations.json (testams)
//   DPD=0        - neparsiųsti DPD paštomatų (v42h); DPD_LT_FILE / DPD_LV_FILE / DPD_EE_FILE=kelias - vietinis DPD puslapio
//                  HTML (DPD_FILE - Lietuvos, kaip anksčiau); DPD_SAVE=1 - atnaujinti kopiją src/data/dpd-lockers.json (v59);
//                  DPD_MIN=n - mažiausias paštomatų skaičius šaliai (testams; numatyta 50)
//   LPEXPRESS=0  - neparsiųsti LP Express paštomatų (v42i); LPEXPRESS_FILE=kelias - vietinis Overpass JSON
//   IMG_BUILD=0  - neruošti nuotraukų kopijų (v63, tools/img-build.mjs); IMG_BUILD=1 - ruošti ir be duomenų bazės (testams);
//                  IMG_CACHE=kelias - kopijų talpykla (numatyta node_modules/.cache/vaidore-img)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { buildApp, buildAdmin, appJs } from "./build.mjs";
import { dbCatalog, plain, plainDeep } from "./db-catalog.mjs";
import { EN_PUBLIC, L10N, LANGS, routeFor as routeForFile, t as tr } from "./i18n.mjs";
import { mkNorm, mkCatalog, mkTimeOk } from "../supabase/functions/_shared/market.js";
import { DPD_PAGES, DPD_MIN, parseDpd, sortDpd, DPD_PL_SITEMAPS, DPD_PL_MIN, parseDpdPl } from "./dpd-lockers.mjs";
import { buildImages, pruneImages } from "./img-build.mjs";
import { growthHead, writeFeeds } from "./growth-build.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.join(root, "src");
const site = process.env.OUT ? path.resolve(process.env.OUT) : path.join(root, "site");
// Nelaužomi tarpai (kaip programėlėje - 01-util.js)
const nb = t => plain(t).replace(/(\d) (?=d\.|ml\b|val\.|vnt\.|dni\b|szt\.|godz\.|zł)/g, "$1\u00a0").replace(/d\. d\./g, "d.\u00a0d.").replace(/(\d)-(\d)/g, "$1\u2060-\u2060$2");
const fileCatalog = JSON.parse(fs.readFileSync(process.env.CATALOG ? path.resolve(process.env.CATALOG) : path.join(src, "data", "catalog.json"), "utf8"));
const sb = JSON.parse(fs.readFileSync(path.join(src, "data", "supabase.json"), "utf8"));
const useDb = !process.env.CATALOG && process.env.NO_DB !== "1";
const dbCat = useDb && (await dbCatalog(sb, fileCatalog));
const fromDb = !!dbCat;
// v30: tekstai be ilgų brūkšnių (kaip programėlėje - plainDeep, 01-util.js)
const catalog = plainDeep(dbCat || fileCatalog);
const S = catalog.settings;
// v71b: paštomatų sąrašams - visų pristatymo zonų šalys (bendras countries gali būti vienos rinkos)
const SHIP_CC = [...new Set([...(S.countries || []), ...(Array.isArray(S.zones) ? S.zones.flatMap(z => z.countries || []) : [])].map(c => String(c).toUpperCase()))];
// v50: lengvos nuotraukų kopijos (tools/optimize-images.py → src/public/img/o, src/data/images.json) - kaip 36-img.js
// v63: kopijos ruošiamos surinkimo metu (sharp, tools/img-build.mjs) - IMGS papildomas žemiau, išvalius site/
const IMGS_FILE = fs.existsSync(path.join(src, "data", "images.json")) ? JSON.parse(fs.readFileSync(path.join(src, "data", "images.json"), "utf8")) : {};
let IMGS = IMGS_FILE;
const IMG_PRE = `${sb.url}/storage/v1/object/public/products/`;
function optImg(u) {
  const e = u && IMGS[String(u).startsWith(IMG_PRE) ? `~${String(u).slice(IMG_PRE.length)}` : u];
  if (!e) return null;
  const set = f => {
    const at = w => `img/o/${e.k}-${w}.${f}`;
    return { src: at(e.v.find(w => w >= 640) || e.v[e.v.length - 1]), srcset: e.v.map(w => `${at(w)} ${w}w`).join(", ") };
  };
  return { ...set("webp"), avif: e.a ? set("avif") : null };
}
// v64: 3x ekranams - 2x raiškos kopija; TAS PATS kaip capSizes (src/scripts/app/36-img.js), kad preload sutaptų su <img>
const HI_DPR = "(min-resolution: 2.5dppx)";
function capSizes(sizes) {
  const parts = String(sizes).split(",").map(x => x.trim()).filter(Boolean);
  const hi = parts.map(x => {
    const m = x.match(/^(.*?)\s*(\d+(?:\.\d+)?)(px|vw)$/);
    return m && `${HI_DPR}${m[1] ? ` and ${m[1]}` : ""} ${Math.round((m[2] * 200) / 3) / 100}${m[3]}`;
  });
  return hi.length && hi.every(Boolean) ? [...hi, ...parts].join(", ") : sizes;
}
// <img> šaltinio atributai statiniam turiniui (be JS) - ta pati kopija kaip programėlėje. v63: be srcset - #ssr skirtas
// robotams be JavaScript (lankytojams paslėptas), todėl užtenka vienos 640 px kopijos, o HTML lengvesnis
const imgSrcAttr = u => {
  const o = optImg(u);
  return `src="${esc(o ? o.src : u)}"`;
};
// Prekių puslapių tekstai pagal tipą (v29): numatytieji + administravimo pakeitimai - SEO puslapiuose natos ir naudojimas tekstu.
// v33f: anglų kalba - src/i18n/pdp.en.json + settings.i18n.en.pdp, natos - src/i18n/notes.en.json
const PDP_DEF = JSON.parse(fs.readFileSync(path.join(src, "data", "pdp.json"), "utf8"));
const readI18n = f => (fs.existsSync(path.join(src, "i18n", f)) ? JSON.parse(fs.readFileSync(path.join(src, "i18n", f), "utf8")) : {});
// v73: ir lenkų (pdp.pl.json, notes.pl.json) - visos src/i18n/config.json kalbos
const PDP_I18N = Object.fromEntries(LANGS.filter(l => l !== "lt").map(l => [l, readI18n(`pdp.${l}.json`)]));
const foldKey = v => String(v || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
const NOTES_I18N = Object.fromEntries(LANGS.filter(l => l !== "lt").map(l => [l, Object.fromEntries(Object.entries(readI18n(`notes.${l}.json`)).map(([k, v]) => [foldKey(k), v]))]));
const noteName = (lang, n) => (lang === "lt" ? n : NOTES_I18N[lang]?.[foldKey(n)] || n);
const deepMerge = (a, b) => {
  if (!b || typeof b !== "object" || Array.isArray(b)) return b === undefined ? a : b;
  const out = { ...(a && typeof a === "object" && !Array.isArray(a) ? a : {}) };
  for (const [k, v] of Object.entries(b)) out[k] = Array.isArray(v) ? v : deepMerge(out[k], v);
  return out;
};
const pdpOf = (t, lang = "lt") => {
  const d = lang === "lt" ? PDP_DEF[t] || {} : deepMerge(PDP_DEF[t] || {}, PDP_I18N[lang]?.[t] || {});
  const o = lang === "lt" ? S.pdp?.[t] || {} : S.i18n?.[lang]?.pdp?.[t] || {};
  return deepMerge(d, o);
};
function storyText(p, ty, lang = "lt") {
  const c = pdpOf(ty, lang);
  const out = [];
  const all = [...(p.notes?.top || []), ...(p.notes?.heart || []), ...(p.notes?.base || [])].map(n => noteName(lang, n));
  if (c.notes?.on !== false && all.length) out.push(`<p><b>${esc(c.notes?.title || TX[lang].notes)}:</b> ${esc(all.join(", "))}.</p>`);
  const steps = (c.steps?.items || []).filter(x => x?.title || x?.text);
  if (c.steps?.on !== false && steps.length)
    out.push(`<h2>${esc(c.steps.title || TX[lang].how)}</h2><ol>${steps.map(x => `<li>${x.title ? `<b>${esc(x.title)}.</b> ` : ""}${esc(x.text || "")}</li>`).join("")}</ol>`);
  const where = (c.where?.items || []).filter(x => x?.label);
  if (c.where?.on !== false && where.length) out.push(`<p><b>${esc(c.where.title || TX[lang].where)}:</b> ${esc(where.map(x => x.label).join(", "))}.${c.where.text ? ` ${esc(c.where.text)}` : ""}</p>`);
  if (c.note?.on !== false && c.note?.text) out.push(`<p>${esc(c.note.text)}</p>`);
  return out.join("");
}
// Katalogas kalba (kaip programėlės localizeCatalog, 03-catalog.js): prekės, šeimos, kolekcijos, nustatymai
function localizeCatalog(c, lang) {
  if (lang === "lt") return c;
  c = JSON.parse(JSON.stringify(c));
  const over = o => {
    const tr = o?.i18n?.[lang];
    if (tr) for (const [k, v] of Object.entries(tr)) if (typeof v === "string" ? v.trim() : v != null && typeof v !== "object") o[k] = v;
  };
  for (const k of ["products", "families", "categories"]) (c[k] || []).forEach(over);
  const tr = c.settings?.i18n?.[lang] || {};
  const S2 = c.settings;
  for (const k of ["hero", "story", "inspired", "discovery", "business"]) if (tr[k] && S2[k]) S2[k] = { ...S2[k], ...tr[k] };
  for (const k of ["tagline", "dispatch"]) if (typeof tr[k] === "string" && tr[k].trim()) S2[k] = tr[k];
  if (Array.isArray(S2.shipping)) S2.shipping = S2.shipping.map(o => ({ ...o, ...(tr.shipping?.[o.id] || {}) }));
  return c;
}
const SITE = (process.env.SITE_URL || `https://${S.domain}`).replace(/\/$/, "");
const NOINDEX = process.env.NOINDEX === "1";
const BASE = ("/" + (process.env.BASE_PATH || "/").replace(/^\/+|\/+$/g, "") + "/").replace("//", "/");
const BUILT = Date.now();

const esc = v => plain(v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const ld = obj => `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, "\\u003c")}</script>`;
const money = n => n.toFixed(2).replace(".", ",") + " €";
const inStock = p => p.stock == null || p.stock > 0;
const visible = x => x.visible !== false;

fs.rmSync(site, { recursive: true, force: true });
fs.mkdirSync(path.join(site, "data"), { recursive: true });
// v38 (greitis): programėlė - vienas failas visiems puslapiams, vardas su turinio maiša (assets/app.<maiša>.js). Naršyklė jį
// talpina visam laikui (vercel.json - immutable), todėl kitas puslapis ar apsilankymas jo nebesisiunčia; pasikeitus kodui -
// naujas vardas. Anksčiau ~330 KB kodo buvo įterpta į kiekvieną HTML.
const APP_JS = appJs();
const APP_SRC = `assets/app.${createHash("sha256").update(APP_JS).digest("hex").slice(0, 12)}.js`;
fs.mkdirSync(path.join(site, "assets"), { recursive: true });
fs.writeFileSync(path.join(site, APP_SRC), APP_JS);
// Katalogas ir prekių puslapių tekstai (~170 KB) - taip pat atskiras failas pagal turinį (LT puslapiai - vienas, EN - kitas)
const dataSrc = js => {
  const f = `assets/data.${createHash("sha256").update(js).digest("hex").slice(0, 12)}.js`;
  if (!fs.existsSync(path.join(site, f))) fs.writeFileSync(path.join(site, f), js);
  return f;
};
// v63 (greitis): stiliai - vienas talpinamas failas (anksčiau ~180 KB <style> kiekviename HTML)
const cssSrc = css => {
  const f = `assets/app.${createHash("sha256").update(css).digest("hex").slice(0, 12)}.css`;
  if (!fs.existsSync(path.join(site, f))) fs.writeFileSync(path.join(site, f), css);
  return f;
};
// v63: nuotraukų kopijos - surinkimo metu, visoms katalogo ir nustatymų nuotraukoms (ir ką tik įkeltoms administravime).
// Be sharp / be duomenų bazės (testai) - src/data/images.json, kaip anksčiau
const imgRun =
  process.env.IMG_BUILD === "1" || (process.env.IMG_BUILD !== "0" && fromDb)
    ? await buildImages({
        catalog,
        prefix: IMG_PRE,
        publicDir: path.join(src, "public"),
        outDir: path.join(site, "img", "o"),
        committed: IMGS_FILE,
        cacheDir: process.env.IMG_CACHE ? path.resolve(process.env.IMG_CACHE) : path.join(root, "node_modules", ".cache", "vaidore-img"),
        remote: useDb || process.env.IMG_REMOTE === "1"
      })
    : null;
if (imgRun) {
  IMGS = imgRun.imgs;
  console.log(imgRun.log);
  for (const f of imgRun.fails || []) console.error(`! ${f}`);
}

// 1. Omniva paštomatai: [zip, pavadinimas, adresas, miestas, šalis, platuma, ilguma]
async function omniva() {
  if (process.env.OMNIVA === "0") return 0;
  let raw;
  try {
    if (process.env.OMNIVA_FILE) raw = JSON.parse(fs.readFileSync(process.env.OMNIVA_FILE, "utf8"));
    else {
      const r = await fetch("https://www.omniva.ee/locations.json", { signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      raw = await r.json();
    }
  } catch (err) {
    console.warn(`! Omniva paštomatų parsiųsti nepavyko (${err.message}) - adresą pirkėjas nurodys Stripe lange`);
    return 0;
  }
  const cc = new Set(SHIP_CC);
  const list = raw
    // TYPE 0 - paštomatas (1 - paštas); „1. eelistus“ - Estijos virtualus „pirmasis pasirinkimas“, ne vieta
    .filter(l => String(l.TYPE) === "0" && cc.has(l.A0_NAME) && /^\d{4,6}$/.test(String(l.ZIP)) && !/eelistus/i.test(l.NAME))
    .map(l => [
      String(l.ZIP),
      String(l.NAME || "").trim(),
      [l.A5_NAME, l.A7_NAME].filter(Boolean).join(" ").trim(),
      String(l.A3_NAME || l.A2_NAME || l.A1_NAME || "").trim(),
      l.A0_NAME,
      Math.round(Number(l.Y_COORDINATE) * 1e5) / 1e5,
      Math.round(Number(l.X_COORDINATE) * 1e5) / 1e5
    ])
    .sort((a, b) => a[4].localeCompare(b[4]) || a[3].localeCompare(b[3], "lt") || a[1].localeCompare(b[1], "lt"));
  fs.writeFileSync(path.join(site, "data", "omniva.json"), JSON.stringify({ updated: new Date().toISOString().slice(0, 10), list: plainDeep(list) }));
  return list.length;
}
const lockers = await omniva();

// 1b. DPD Pickup paštomatai (v42h - Lietuva, v59 - Latvija ir Estija) - vieši DPD puslapiai su paštomatų lentelėmis
// (tools/dpd-lockers.mjs; atskiro viešo API nėra). Įrašas: [id, pavadinimas, adresas, miestas, šalis] (Latvijoje id tuščias).
// Šalys parsiunčiamos lygiagrečiai; nepavykus - tos šalies sąrašas iš repozitorijos kopijos src/data/dpd-lockers.json
// (atnaujinti: DPD_SAVE=1 node tools/build-site.mjs), nėra ir jos - DPD paštomatą pirkėjas įrašo ranka (kaip anksčiau).
async function dpd() {
  const want = Object.keys(DPD_PAGES).filter(cc => SHIP_CC.includes(cc));
  if (process.env.DPD === "0" || !want.length) return { n: 0, cc: [] };
  const snapFile = path.join(src, "data", "dpd-lockers.json");
  const snap = fs.existsSync(snapFile) ? JSON.parse(fs.readFileSync(snapFile, "utf8")) : null;
  const live = {};
  const parts = await Promise.all(
    want.map(async cc => {
      try {
        const file = process.env[`DPD_${cc}_FILE`] || (cc === "LT" ? process.env.DPD_FILE : "");
        const html = file
          ? fs.readFileSync(file, "utf8")
          : await fetch(DPD_PAGES[cc], {
              headers: { "user-agent": "Mozilla/5.0 (compatible; VaidoreBuild/1.0)", accept: "text/html" },
              signal: AbortSignal.timeout(20000)
            }).then(r => (r.ok ? r.text() : Promise.reject(new Error(`HTTP ${r.status}`))));
        const list = parseDpd(html, cc);
        if (list.length < (Number(process.env.DPD_MIN) || DPD_MIN[cc])) throw new Error(`tik ${list.length} paštomatų`);
        live[cc] = true;
        return list;
      } catch (err) {
        const old = (snap?.list || []).filter(r => r[4] === cc);
        console.warn(`! DPD paštomatų (${cc}) parsiųsti nepavyko (${err.message}) - ${old.length ? `naudojama kopija (${old.length}, ${snap.updated})` : "pirkėjas įrašys paštomatą ranka"}`);
        return old;
      }
    })
  );
  const list = sortDpd(parts.flat());
  if (!list.length) return { n: 0, cc: [] };
  const updated = new Date().toISOString().slice(0, 10);
  fs.writeFileSync(path.join(site, "data", "dpd.json"), JSON.stringify({ updated, list: plainDeep(list) }));
  // kopija atnaujinama tik kai visos šalys parsiųstos iš DPD
  if (process.env.DPD_SAVE === "1" && want.every(cc => live[cc])) fs.writeFileSync(snapFile, JSON.stringify({ updated, source: "dpd.com", list: plainDeep(list) }) + "\n");
  const cc = want.filter(c => list.some(r => r[4] === c));
  return { n: list.length, cc };
}
const dpdLockers = await dpd();

// 1b-PL. v73b: DPD Pickup automatai Lenkijoje - oficialus DPD Polska puslapių žemėlapis (tools/dpd-lockers.mjs parseDpdPl)
// → atskiras failas data/dpd-pl.json (~12 500 automatų; kitų šalių pirkėjai jo nesiunčia). Nepavyko - automatą pirkėjas
// įrašo ranka (kaip anksčiau). DPD_PL_FILE=kelias - XML iš failo (testai), DPD_PL=0 - nesiųsti.
async function dpdPl() {
  if (!SHIP_CC.includes("PL") || process.env.DPD_PL === "0" || (!process.env.DPD_PL_FILE && process.env.DPD === "0")) return 0;
  try {
    const xml = process.env.DPD_PL_FILE
      ? fs.readFileSync(process.env.DPD_PL_FILE, "utf8")
      : (
          await Promise.all(
            DPD_PL_SITEMAPS.map(u =>
              fetch(u, { headers: { "user-agent": "Mozilla/5.0 (compatible; VaidoreBuild/1.0)", accept: "application/xml" }, signal: AbortSignal.timeout(30000) }).then(r => (r.ok ? r.text() : Promise.reject(new Error(`HTTP ${r.status}`))))
            )
          )
        ).join("\n");
    const cities = JSON.parse(fs.readFileSync(path.join(root, "tools", "pl-cities.json"), "utf8"));
    const list = parseDpdPl(xml, cities);
    if (list.length < (process.env.DPD_PL_FILE ? 1 : DPD_PL_MIN)) throw new Error(`tik ${list.length} automatų`);
    fs.writeFileSync(path.join(site, "data", "dpd-pl.json"), JSON.stringify({ updated: new Date().toISOString().slice(0, 10), source: "blisko.dpd.com.pl", list }));
    return list.length;
  } catch (err) {
    console.warn(`! DPD automatų Lenkijoje parsiųsti nepavyko (${err.message}) - pirkėjas įrašys automatą ranka`);
    return 0;
  }
}
const dpdPlN = await dpdPl();
if (dpdPlN) {
  dpdLockers.n += dpdPlN;
  dpdLockers.cc = [...dpdLockers.cc, "PL"];
}

// 1c. v42k: LP Express / Unisend paštomatai (LT, LV, EE) - iš OpenStreetMap (Overpass API, ODbL licencija - parduotuvėje
// rodoma „© OpenStreetMap“). LP Express savitarnos sąrašas atiduodamas tik jų svetainei (v42i - HTTP 400), oficialus
// Unisend API - su paskyros raktais. OSM sąrašas nepilnas - nerastą paštomatą pirkėjas įrašo tame pačiame lauke.
// Įrašas: [id, pavadinimas, adresas, miestas, šalis, platuma, ilguma]; id tuščias (OSM numeris - ne vežėjo).
function parseOsmLp(raw, countries) {
  const out = new Map();
  for (const e of raw?.elements || []) {
    const t = e.tags || {};
    if (!/lp ?express|unisend|lietuvos pa[sš]tas/i.test([t.brand, t.operator, t.name, t.network].join(" "))) continue;
    const cc = String(t["addr:country"] || e.cc || "").toUpperCase();
    if (cc && !countries.has(cc)) continue;
    const street = [t["addr:street"] || t["addr:place"], t["addr:housenumber"]].filter(Boolean).join(" ").trim();
    const city = String(t["addr:city"] || t["addr:town"] || t["addr:village"] || "").trim();
    let name = String(t.name || "").trim();
    if (!name || /^(lp ?express|unisend|lietuvos pa[sš]tas)( pa[sš]tomatas| terminal)?$/i.test(name)) name = "";
    name = name.replace(/^lp ?express\s+/i, "").trim();
    const lat = Math.round(Number(e.lat ?? e.center?.lat) * 1e5) / 1e5 || null;
    const lng = Math.round(Number(e.lon ?? e.center?.lon) * 1e5) / 1e5 || null;
    if (!street && !name) continue;
    const row = ["", name || street, name ? street : "", city, cc || "LT", lat, lng];
    out.set(`${row[1]}|${row[2]}|${row[3]}`.toLowerCase(), row);
  }
  return [...out.values()];
}
async function lpexpress() {
  if (process.env.LPEXPRESS === "0") return 0;
  const countries = new Set(SHIP_CC.filter(c => c === "LT"));
  if (!countries.size) return 0;
  let list;
  try {
    let raw;
    if (process.env.LPEXPRESS_FILE) raw = JSON.parse(fs.readFileSync(process.env.LPEXPRESS_FILE, "utf8"));
    else {
      // v42l: tik Lietuva (LP Express), lengva užklausa pagal stačiakampį; Overpass serveriai būna perkrauti (502 / 504) -
      // du bandymai po 30 s, kad surinkimas neužtruktų. Nepavyko - naudojama repozitorijos kopija src/data/lpexpress-osm.json
      raw = null;
      const q = `[out:json][timeout:30];nwr["amenity"="parcel_locker"](53.89,20.93,56.46,26.84);out center tags;`;
      let last = "";
      for (const url of ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"]) {
        try {
          raw = await fetch(`${url}?data=${encodeURIComponent(q)}`, { headers: { "user-agent": "VaidoreBuild/1.0" }, signal: AbortSignal.timeout(30000) }).then(r =>
            r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))
          );
          break;
        } catch (err) {
          last = `${new URL(url).host}: ${err.message}`;
        }
      }
      if (raw) for (const e of raw.elements || []) e.cc = "LT";
      else {
        const snap = path.join(root, "src", "data", "lpexpress-osm.json");
        if (!fs.existsSync(snap)) throw new Error(last);
        console.warn(`! LP Express paštomatai - Overpass nepasiekiamas (${last}), naudojama kopija`);
        raw = { elements: JSON.parse(fs.readFileSync(snap, "utf8")).list.map(([name, street, city, lat, lon]) => ({ cc: "LT", lat, lon, tags: { brand: "LP Express", name, "addr:street": street, "addr:city": city } })) };
      }
    }
    list = parseOsmLp(raw, countries);
    if (list.length < 20) throw new Error(`tik ${list.length} paštomatų`);
  } catch (err) {
    console.warn(`! LP Express paštomatų parsiųsti nepavyko (${err.message}) - pirkėjas įrašys paštomatą ranka`);
    return 0;
  }
  list.sort((a, b) => a[4].localeCompare(b[4]) || a[3].localeCompare(b[3], "lt") || a[1].localeCompare(b[1], "lt"));
  fs.writeFileSync(path.join(site, "data", "lpexpress.json"), JSON.stringify({ updated: new Date().toISOString().slice(0, 10), source: "osm", list: plainDeep(list) }));
  return list.length;
}
const lpLockers = await lpexpress();

// ── v71: rinkos (markets) - kiekvienai rinkai atskiras puslapių medis site/_m/<rinka>/ (middleware.js parenka pagal domeną).
// Failų išdėstymas medyje - kaip anksčiau (LT - šaknyje, EN - en/…), viešas adresas - pagal rinkos numatytąją kalbą
// (L10N.pubRel: vaidore.com/candles/x, vaidore.com/lt/zvakes/x, vaidore.lt/en/candles/x). Katalogas, nuotraukos, programėlė -
// bendri; rinkai - nustatymai (content), kainos, prekių matomumas, nuolaidos (supabase/functions/_shared/market.js).
// MARKETS_FILE=kelias - rinkos iš failo (testai; be duomenų bazės), numatyta src/data/markets.json
const MK_FILE = JSON.parse(fs.readFileSync(process.env.MARKETS_FILE ? path.resolve(process.env.MARKETS_FILE) : path.join(src, "data", "markets.json"), "utf8"));
const MK_DB = catalog.markets || null;
const MK_RAW = MK_DB?.list?.length ? MK_DB.list : MK_FILE;
const MARKETS = MK_RAW.map(mkNorm).filter(Boolean).sort((a, b) => a.sort - b.sort);
if (!MARKETS.length) throw new Error("Nėra nė vienos rinkos (markets)");
// Pagrindinė rinka: x-default, šaknies 404.html, nežinomas domenas (Vercel peržiūra) - EU (vaidore.com)
const MAIN = (MARKETS.find(m => m.code === "eu" && m.active) || MARKETS.find(m => m.active) || MARKETS[0]).code;
const mkRawOf = code => MK_RAW.find(r => r.code === code);
const mkDataOf = code => ({
  market: mkRawOf(code),
  products: (MK_DB?.products || []).filter(r => r.market === code),
  low: (MK_DB?.low || []).filter(r => r.market === code).map(({ product_id, ml, low }) => ({ product_id, ml, low }))
});
const RAW_CAT = (() => {
  const c = { ...catalog };
  delete c.markets;
  return c;
})();
const MCAT = Object.fromEntries(MARKETS.map(m => [m.code, plainDeep(mkCatalog(structuredClone(RAW_CAT), mkDataOf(m.code)))]));
const mkSite = m => (m.code === MAIN && process.env.SITE_URL ? process.env.SITE_URL : `https://${m.domain}`).replace(/\/$/, "");
const mkLangs = m => m.locales.filter(l => LANGS.includes(l));
// v73: kalbų lokalės (pinigai, šalių pavadinimai, Open Graph)
const LOC = { lt: "lt-LT", en: "en-GB", pl: "pl-PL" };
const LANG_NAME = { lt: "Lietuvių", en: "English", pl: "Polski" };
const DISPATCH_DEF = { lt: "1-2 d. d.", en: "1-2 business days", pl: "1-2 dni robocze" };
// hreflang: rinka su šalimi (region) - kalba-šalis (lt-LT, en-GB), kelių šalių rinka - tik kalba (en, lt)
const mkHreflang = (m, lang) => (m.region ? `${lang}-${m.region}` : lang);
// Programėlei (window.VAIDORE_MARKET): rinka ir kitų rinkų domenai (pasiūlymo juosta, kalbų / rinkų nuorodos)
const mkPublic = m => ({
  code: m.code,
  name: m.name,
  domain: m.domain,
  locale: m.locale,
  locales: mkLangs(m),
  currency: m.currency,
  countries: m.countries,
  vat: m.vat,
  incl: m.incl,
  active: m.active,
  main: MAIN,
  markets: MARKETS.map(x => ({ code: x.code, name: x.name, domain: x.domain, locale: x.locale, countries: x.countries, active: x.active }))
});
// Ar adresas yra rinkoje (paslėpta prekė, tipas be prekių - ne): hreflang tik į esamus puslapius
const mkRoutes = Object.fromEntries(
  MARKETS.map(m => {
    const vis = MCAT[m.code].products.filter(p => p.visible !== false);
    return [m.code, { ids: new Set(vis.map(p => p.id)), types: new Set(vis.map(p => p.type || "kvepalai")) }];
  })
);
function mkHas(m, route) {
  const r = String(route || "").replace(/[?#].*$/, "");
  const R = mkRoutes[m.code];
  const pm = r.match(/^([a-z-]+)\/([a-z0-9-]+)$/);
  if (pm && TYPE_IDS.has(pm[1])) return R.ids.has(pm[2]);
  if (TYPE_IDS.has(r)) return R.types.has(r);
  return true;
}
const TYPE_IDS = new Set(["kvepalai", "difuzoriai", "zvakes", "aliejai", "elektriniai-difuzoriai", "purskikliai", "automobiliu-kvapai", "vaskai", "aromalempos"]);
// Visų (aktyvių) rinkų ir kalbų variantai tam pačiam puslapiui: [{ hreflang, href }] + x-default (pagrindinė rinka)
function mkAlts(cur, route, { langs = null } = {}) {
  const out = [];
  for (const m of MARKETS) {
    if (!(m.active || m.code === cur.code) || !mkHas(m, route)) continue;
    for (const l of mkLangs(m)) if (!langs || langs.includes(l)) out.push({ hreflang: mkHreflang(m, l), href: `${mkSite(m)}/${L10N.pubRel(route, l, m.locale)}`.replace(/\/$/, "") || mkSite(m) });
  }
  const main = MARKETS.find(m => m.code === MAIN);
  if (out.length > 1 && main && mkHas(main, route)) out.push({ hreflang: "x-default", href: `${mkSite(main)}/${L10N.pubRel(route, main.locale, main.locale)}`.replace(/\/$/, "") });
  return out.length > 1 ? out : [];
}
const MK_DATA_SRC = {};
// MK_FLAT=lt - viena rinka tiesiai į site/ (GitHub Pages: be middleware, adresai kaip anksčiau); kitaip - visos rinkos site/_m/<rinka>/
const MK_FLAT = process.env.MK_FLAT ? (MARKETS.find(m => m.code === process.env.MK_FLAT) || MARKETS.find(m => m.code === MAIN)).code : "";

async function buildMarket(M) {
const catalog = MCAT[M.code];
const S = catalog.settings;
const SITE = mkSite(M);
const mdir = MK_FLAT ? site : path.join(site, "_m", M.code);
const MK_LANGS = mkLangs(M);
const MK_NOINDEX = NOINDEX || !M.active;
const routeFor = (lang, route) => L10N.pubRel(route, lang, M.locale);
const fileFor = (lang, route) => routeForFile(lang, route);
const EMBED = { ...RAW_CAT, market: mkDataOf(M.code) };
const MONEY = Object.fromEntries(LANGS.map(l => [l, new Intl.NumberFormat(LOC[l] || "lt-LT", { style: "currency", currency: M.currency })]));
const fmtMoney = (lang, n) => MONEY[lang].format(Math.round(Number(n || 0) * 100) / 100).replace(/[\u2012-\u2015\u2212]/g, "-");
// 2. Matavimas be slapukų (settings.analytics)
const A = S.analytics || {};
const analyticsHead = [
  A.plausible
    ? `<script defer data-domain="${esc(A.plausible)}" src="https://plausible.io/js/script.js"></script><script>window.plausible=window.plausible||function(){(window.plausible.q=window.plausible.q||[]).push(arguments)}</script>`
    : "",
  A.vercel ? `<script>window.va=window.va||function(){(window.vaq=window.vaq||[]).push(arguments)}</script><script defer src="/_vercel/insights/script.js"></script>` : ""
]
  .filter(Boolean)
  .join("\n    ");
const robotsMeta = MK_NOINDEX ? `<meta name="robots" content="noindex" />` : "";

// 3. Programėlės puslapiai
const CONC = { EDT: "Eau de Toilette", EDP: "Eau de Parfum", Parfum: "Parfum", Extrait: "Extrait de Parfum" };
const FAM = Object.fromEntries(catalog.families.map(f => [f.id, f.name]));
const ogFile = id => (fs.existsSync(path.join(src, "public", "og", `${id}.jpg`)) ? `og/${id}.jpg` : "og/home.jpg");
const products = catalog.products.filter(visible);
const categories = (catalog.categories || []).filter(visible);
const sitemap = [];
// v33: kiekvienas puslapis - dviem kalbomis: LT (kaip iki šiol) ir EN (en/…, angliški adresai - src/i18n/routes.json).
// Kol angliška versija neparengta (src/i18n/config.json „enPublic“: false) - EN puslapiai noindex, be hreflang ir sitemap.
const OG_LOCALE = { lt: "lt_LT", en: "en_GB", pl: "pl_PL" };
const urlOf = route => `${SITE}/${route}`.replace(/\/$/, "");
// Failas medyje (vidinis išdėstymas: LT - šaknyje, EN - en/…) kalbai lang
const langFile = (lang, file, route) => {
  if (lang === "lt") return file;
  const r = fileFor(lang, route);
  return r === route ? null : file.endsWith("index.html") ? `${r}/index.html` : `${r}.html`;
};
// v33f: puslapio duomenys kiekvienai kalbai - mk(kalba, katalogas kalba, tekstai) arba vienas objektas abiem kalboms
// v71: kalbos - rinkos (M.locales); 404.html - viena visoms kalboms (programėlė kalbą pasirenka pagal adresą)
function page(file, mk) {
  const opts = lang => (typeof mk === "function" ? mk(lang, CAT[lang], TX[lang]) : mk);
  let html = "";
  for (const lang of file === "404.html" ? ["lt"] : MK_LANGS) {
    const o = opts(lang);
    const f = o.route == null ? file : langFile(lang, file, o.route);
    if (!f) continue;
    const h = pageLang(f, o, lang);
    html ||= h;
  }
  return html;
}
// v38 (SEO): ssr - puslapio turinys statiniame HTML (antraštė, tekstas, prekės, nuorodos), kad jį matytų ir paieškos
// sistemos bei AI robotai, nevykdantys JavaScript (Bing, ChatGPT, Perplexity, socialiniai tinklai). Programėlė jį paslepia
// iškart (<html class="js">, 02-base.css) ir pašalina paleidimo metu (99-boot.js) - lankytojas mato tą patį turinį, nupieštą
// programėlės. crumbs - [[pavadinimas, maršrutas], …] → naršymo kelias ir BreadcrumbList; images, lastmod - sitemap.xml.
// v71: hreflang - visų aktyvių rinkų ir kalbų variantai (mkAlts: lt-LT → vaidore.lt, en-GB → vaidore.co.uk, en → vaidore.com)
function pageLang(file, { route, title, desc, image = `${SITE}/og/home.jpg`, type = "website", noindex = false, extra = [], ssr = null, crumbs = null, images = [], lastmod = "", preload = [] }, lang) {
  const lr = route != null ? routeFor(lang, route) : null;
  const canonical = lr != null ? urlOf(lr) || SITE : null;
  const hidden = lang === "en" && !EN_PUBLIC;
  const alts = route != null && !noindex && !hidden ? mkAlts(M, route) : [];
  // og:image 1200×630 - tik paruoštos OG nuotraukos (og/*.jpg); prekės nuotraukai matmenų nenurodome (ji ne 1200×630)
  const ogImg = S.seo?.og?.[lang] || S.seo?.og?.all || "";
  if (route === "" && ogImg) image = new URL(ogImg, `${SITE}/`).href;
  const ogSized = image.startsWith(`${SITE}/og/`);
  const head = [
    // v38 (greitis): didžiausias paveikslas (LCP) pradedamas siųsti iškart, nelaukiant programėlės
    // v50: lengvos kopijos - imagesrcset / imagesizes, kaip <img> programėlėje (naršyklė pasirenka tą patį failą)
    // v64: yra AVIF - preload tik jo (type="image/avif": naršyklė be AVIF jo nesiunčia, o su AVIF - nesiunčia ir WebP)
    ...preload.map(([href, media, sizes = "100vw"]) => {
      const o = optImg(href);
      const f = o?.avif || o;
      return `<link rel="preload" as="image"${o?.avif ? ' type="image/avif"' : ""} href="${esc(f ? f.src : href)}"${f ? ` imagesrcset="${esc(f.srcset)}" imagesizes="${capSizes(sizes)}"` : ""} fetchpriority="high"${media ? ` media="${media}"` : ""} />`;
    }),
    lr != null ? `<link rel="canonical" href="${esc(canonical)}" />` : "",
    lr != null ? `<meta property="og:url" content="${esc(canonical)}" />` : "",
    ...alts.map(a => `<link rel="alternate" hreflang="${a.hreflang}" href="${esc(a.href)}" />`),
    `<meta property="og:image" content="${esc(image)}" />`,
    ogSized ? `<meta property="og:image:width" content="1200" />` : "",
    ogSized ? `<meta property="og:image:height" content="630" />` : "",
    title ? `<meta property="og:image:alt" content="${esc(title)}" />` : "",
    `<meta property="og:site_name" content="${esc(S.shop)}" />`,
    `<meta property="og:locale" content="${OG_LOCALE[lang]}" />`,
    ...MK_LANGS.filter(l => l !== lang && alts.length).map(l => `<meta property="og:locale:alternate" content="${OG_LOCALE[l]}" />`),
    `<meta name="twitter:card" content="summary_large_image" />`,
    (noindex || hidden) && !MK_NOINDEX ? `<meta name="robots" content="noindex" />` : robotsMeta,
    analyticsHead,
    growthHead(S, lang, { built: BUILT }),
    crumbs && crumbs.length > 1 ? ld(crumbsLd(lang, crumbs)) : "",
    ...extra
  ]
    .filter(Boolean)
    .join("\n    ");
  let html = buildApp({ lockers, dpd: dpdLockers.n, dpdCc: dpdLockers.cc, lp: lpLockers, catalog: EMBED, market: mkPublic(M), base: BASE, built: BUILT, head, lang, dicts: route == null ? [...new Set(["lt", "en", ...MK_LANGS])] : [lang], appSrc: APP_SRC, dataSrc, cssSrc, imgs: IMGS });
  if (route == null) MK_DATA_SRC[M.code] = html.match(/src="(assets\/data\.[a-f0-9]+\.js)"/)?.[1] || "";
  // v71: SEO pavadinimas ir aprašas rinkai ir kalbai (administravime: Rinkos → SEO)
  if (route === "" && S.seo?.title?.[lang]) title = S.seo.title[lang];
  if (route === "" && S.seo?.desc?.[lang]) desc = S.seo.desc[lang];
  if (title)
    html = html
      .replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`)
      .replace(/<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${esc(title)}" />`);
  if (desc)
    html = html
      .replace(/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${esc(desc)}" />`)
      .replace(/<meta property="og:description" content="[^"]*" \/>/, `<meta property="og:description" content="${esc(desc)}" />`);
  html = html.replace(/<meta property="og:type" content="[^"]*" \/>/, `<meta property="og:type" content="${type}" />`);
  // v73: kalbų perjungiklis statiniame HTML - šios rinkos kalbos (vaidore.pl - PL | EN, vaidore.com - EN | LT), nuoroda - tas pats
  // puslapis kita kalba (programėlė jį perpiešia; robotams ir be JavaScript - ne „LT | EN“ lenkų puslapyje)
  if (MK_LANGS.length > 1)
    html = html.replace(/(<nav class="langSw" id="langSw"[^>]*>)[\s\S]*?(<\/nav>)/, (_, open, close) => {
      const links = MK_LANGS.map(l => {
        const r = route != null ? routeFor(l, route) : null;
        const href = r != null ? r || "./" : l === M.locale ? "./" : l;
        return `<a href="${esc(href)}" data-lang-link="${l}" hreflang="${l}" lang="${l}" title="${esc(tr(lang, `lang.${l}`))}"${l === lang ? ' aria-current="true"' : ""}>${esc(tr(lang, `lang.${l}Short`))}</a>`;
      });
      return `${open}\n        ${links.join("\n        ")}\n      ${close}`;
    });
  if (ssr && route != null) html = html.replace('<main class="main" id="main" tabindex="-1">', m => `${m}\n      ${ssrHTML(lang, route, { ...ssr, crumbs })}`);
  const out = path.join(mdir, file);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html);
  if (!noindex && !hidden && lr != null && !MK_NOINDEX) sitemap.push({ loc: canonical, alts, images, lastmod });
  return html;
}
// SEO tekstai kalba (v36: be kvepalų - HOME_TX perrašo tekstus apie kvepalus ir mėginukus)
const TX = {
  lt: {
    home: shop => `${shop} - kvepalai`,
    fragrances: "kvapai",
    andMore: " ir kiti",
    listTail: () => `Mėginukai 2 ml, nemokamas pristatymas nuo ${fmtMoney("lt", S.freeShippingFrom)}.`,
    perfumes: "Kvepalai",
    gender: { moterims: "Kvepalai moterims", vyrams: "Kvepalai vyrams", unisex: "Unisex kvepalai" },
    samplesTitle: "Kvepalų mėginukai 2 ml",
    samplesDesc: n => `Išbandykite kvapą prieš pirkdami: ${n} kvapų mėginukai po 2 ml.`,
    insp: x => `Įkvėpta ${x}. `,
    from: "nuo",
    sample: x => `, mėginukas 2 ml - ${x}`,
    home1: "Pradžia",
    help: () => [`Pagalba: pristatymas, grąžinimas, DUK`, `Pristatymas per ${S.dispatch || "1-2 d. d."}, nemokamai nuo ${fmtMoney("lt", S.freeShippingFrom)}, grąžinimas per ${S.returnDays || 14} d.`],
    about: "Apie mus",
    all: "Visos prekės - kvepalai ir namų kvapai",
    best: "Bestselleriai - populiariausi kvepalai",
    sale: "Didžiausios nuolaidos",
    saleNone: () => `Kvepalų nuolaidos ${S.shop}. Nuolaidas skelbiame naujienlaiškyje.`,
    reviews: "Atsiliepimai",
    reviewsDesc: () => `Tikri ${S.shop} pirkėjų atsiliepimai ir įvertinimai - skelbiami po peržiūros, nieko neredaguojame.`,
    biz: "Verslui - kvepalai įmonių dovanoms",
    bizDesc: "Kvepalai ir mėginukų rinkiniai įmonių dovanoms, renginiams ir partneriams. Pasiūlymas per 1 d. d.",
    news: "Naujienlaiškis",
    misc: { krepselis: "Krepšelis", megstami: "Mėgstami", paskyra: "Paskyra", admin: "Administravimas", testas: "Rask savo kvapą" },
    discovery: "Atradimų rinkinys",
    nf: "Puslapis nerastas",
    notes: "Natos",
    how: "Kaip naudoti",
    where: "Kur naudoti",
    type: {
      kvepalai: { name: "Kvepalai", one: "Kvepalai", what: "kvapai" },
      difuzoriai: { name: "Namų kvapų difuzoriai", one: "Namų kvapų difuzorius", what: "difuzoriai" },
      zvakes: { name: "Kvapnios žvakės", one: "Kvapni žvakė", what: "žvakės" },
      aliejai: { name: "Aromatiniai aliejai difuzoriams", one: "Aromatinis aliejus", what: "aliejai" },
      "elektriniai-difuzoriai": { name: "Elektriniai difuzoriai", one: "Elektrinis difuzorius", what: "difuzoriai" },
      purskikliai: { name: "Namų kvapų purškikliai", one: "Namų purškiklis", what: "purškikliai" },
      "automobiliu-kvapai": { name: "Automobilių kvapai", one: "Automobilio kvapas", what: "automobilių kvapai" },
      vaskai: { name: "Kaitinami kvapnūs vaškai", one: "Kaitinamas vaškas", what: "vaškai" },
      aromalempos: { name: "Aromalempos", one: "Aromalempa", what: "aromalempos" }
    },
    money: n => fmtMoney("lt", n)
  },
  en: {
    home: shop => `${shop} - perfume`,
    fragrances: "fragrances",
    andMore: " and more",
    listTail: () => `2 ml samples, free delivery over ${fmtMoney("en", S.freeShippingFrom)}.`,
    perfumes: "Perfume",
    gender: { moterims: "Perfume for women", vyrams: "Perfume for men", unisex: "Unisex perfume" },
    samplesTitle: "Perfume samples 2 ml",
    samplesDesc: n => `Try a fragrance before you buy: ${n} fragrances as 2 ml samples.`,
    insp: x => `Inspired by ${x}. `,
    from: "from",
    sample: x => `, 2 ml sample - ${x}`,
    home1: "Home",
    help: () => [`Help: delivery, returns, FAQ`, `Dispatched within ${CAT.en.settings.dispatch || "1-2 business days"}, free delivery over ${fmtMoney("en", S.freeShippingFrom)}, ${S.returnDays || 14}-day returns.`],
    about: "About us",
    all: "All products - perfume and home fragrance",
    best: "Bestsellers - our most popular perfumes",
    sale: "Best offers",
    saleNone: () => `Perfume offers at ${S.shop}. We announce offers in our newsletter.`,
    reviews: "Reviews",
    reviewsDesc: () => `Genuine ${S.shop} customer reviews and ratings - published after moderation, never edited.`,
    biz: "Business - perfume for corporate gifts",
    bizDesc: "Perfume and sample sets for corporate gifts, events and partners. A quote within 1 business day.",
    news: "Newsletter",
    misc: { krepselis: "Bag", megstami: "Favourites", paskyra: "Account", admin: "Administravimas", testas: "Find your fragrance" },
    discovery: "Discovery set",
    nf: "Page not found",
    notes: "Notes",
    how: "How to use",
    where: "Where to use",
    type: {
      kvepalai: { name: "Perfume", one: "Perfume", what: "fragrances" },
      difuzoriai: { name: "Reed diffusers", one: "Reed diffuser", what: "diffusers" },
      zvakes: { name: "Scented candles", one: "Scented candle", what: "candles" },
      aliejai: { name: "Fragrance oils for diffusers", one: "Fragrance oil", what: "oils" },
      "elektriniai-difuzoriai": { name: "Electric diffusers", one: "Electric diffuser", what: "diffusers" },
      purskikliai: { name: "Room sprays", one: "Room spray", what: "room sprays" },
      "automobiliu-kvapai": { name: "Car diffusers", one: "Car diffuser", what: "car diffusers" },
      vaskai: { name: "Scented wax melts", one: "Wax melt", what: "wax melts" },
      aromalempos: { name: "Wax burners", one: "Wax burner", what: "wax burners" }
    },
    money: n => fmtMoney("en", n)
  },
  pl: {
    home: shop => `${shop} - perfumy`,
    fragrances: "zapachów",
    andMore: " i inne",
    listTail: () => `Próbki 2 ml, darmowa dostawa od ${fmtMoney("pl", S.freeShippingFrom)}.`,
    perfumes: "Perfumy",
    gender: { moterims: "Perfumy damskie", vyrams: "Perfumy męskie", unisex: "Perfumy unisex" },
    samplesTitle: "Próbki perfum 2 ml",
    samplesDesc: n => `Wypróbuj zapach przed zakupem: ${n} zapachów w próbkach po 2 ml.`,
    insp: x => `Inspiracja ${x}. `,
    from: "od",
    sample: x => `, próbka 2 ml - ${x}`,
    home1: "Strona główna",
    help: () => [`Pomoc: dostawa, zwroty, FAQ`, `Wysyłka w ciągu ${CAT.pl.settings.dispatch || DISPATCH_DEF.pl}, darmowa dostawa od ${fmtMoney("pl", S.freeShippingFrom)}, ${S.returnDays || 14} dni na zwrot.`],
    about: "O nas",
    all: "Wszystkie produkty - perfumy i zapachy do domu",
    best: "Bestsellery - najpopularniejsze perfumy",
    sale: "Najlepsze oferty",
    saleNone: () => `Promocje na perfumy w ${S.shop}. O promocjach informujemy w newsletterze.`,
    reviews: "Opinie",
    reviewsDesc: () => `Prawdziwe opinie i oceny klientów ${S.shop} - publikowane po weryfikacji, nigdy nieedytowane.`,
    biz: "Dla firm - perfumy na prezenty firmowe",
    bizDesc: "Perfumy i zestawy próbek na prezenty firmowe, wydarzenia i dla partnerów. Oferta w ciągu 1 dnia roboczego.",
    news: "Newsletter",
    misc: { krepselis: "Koszyk", megstami: "Ulubione", paskyra: "Konto", admin: "Administravimas", testas: "Znajdź swój zapach" },
    discovery: "Zestaw odkrywcy",
    nf: "Nie znaleziono strony",
    notes: "Nuty",
    how: "Jak używać",
    where: "Gdzie używać",
    type: {
      kvepalai: { name: "Perfumy", one: "Perfumy", what: "zapachy" },
      difuzoriai: { name: "Dyfuzory zapachowe z patyczkami", one: "Dyfuzor zapachowy", what: "dyfuzory" },
      zvakes: { name: "Świece zapachowe", one: "Świeca zapachowa", what: "świece" },
      aliejai: { name: "Olejki zapachowe do dyfuzorów", one: "Olejek zapachowy", what: "olejki" },
      "elektriniai-difuzoriai": { name: "Dyfuzory elektryczne", one: "Dyfuzor elektryczny", what: "dyfuzory" },
      purskikliai: { name: "Spraye do pomieszczeń", one: "Spray do pomieszczeń", what: "spraye" },
      "automobiliu-kvapai": { name: "Zapachy do samochodu", one: "Zapach do samochodu", what: "zapachy do samochodu" },
      vaskai: { name: "Woski zapachowe", one: "Wosk zapachowy", what: "woski" },
      aromalempos: { name: "Kominki do wosków", one: "Kominek do wosków", what: "kominki" }
    },
    money: n => fmtMoney("pl", n)
  }
};
// v36: kvepalai parduotuvėje - tik jei yra matomų kvepalų (kaip PERF, 03-catalog.js)
const PERF = catalog.products.filter(visible).some(p => !TX.lt.type[p.type] || p.type === "kvepalai");
const HOME_TX = {
  lt: {
    home: shop => `${shop} - prabangių kvepalų įkvėpti namų kvapai`,
    listTail: () => `Nemokamas pristatymas nuo ${fmtMoney("lt", S.freeShippingFrom)}.`,
    gender: { moterims: "Kvapai moterims", vyrams: "Kvapai vyrams", unisex: "Unisex kvapai" },
    all: "Visos prekės - prabangių kvepalų įkvėpti namų kvapai",
    best: "Bestselleriai - populiariausi namų kvapai",
    saleNone: () => `Namų kvapų nuolaidos ${S.shop}. Nuolaidas skelbiame naujienlaiškyje.`,
    biz: "Verslui - namų kvapai įmonių dovanoms",
    bizDesc: "Kvapnios žvakės, difuzoriai ir kvapo rinkiniai įmonių dovanoms, renginiams ir partneriams. Pasiūlymas per 1 d. d.",
    sets: "Aromatų rinkiniai - vienas aromatas visuose namuose",
    setsDesc: n => `${n} aromatų rinkinių: tas pats prabangaus kvepalo įkvėptas aromatas žvakėje, difuzoriuje, aliejuje ir purškiklyje.`,
    set: (name, insp) => `${name} aromato rinkinys${insp ? ` - Įkvėpta ${insp}` : ""}`,
    setDesc: (name, forms) => `${name}: ${forms}. Sudarykite rinkinį - kuo daugiau formų, tuo didesnė nuolaida.`,
    orig: "Pagal mėgstamą kvepalą - originalų kvapai namams",
    origDesc: brands => `Raskite mėgstamo kvepalo kvapą savo namams: ${brands}.`,
    rooms: "Kvapas kiekvienam kambariui - kambarių gidas",
    roomsDesc: "Kokios formos ir kvapai geriausiai tinka svetainei, miegamajam, vonios kambariui, virtuvei, darbo kambariui ir prieškambariui."
  },
  en: {
    home: shop => `${shop} - home fragrance inspired by luxury perfumes`,
    listTail: () => `Free delivery over ${fmtMoney("en", S.freeShippingFrom)}.`,
    gender: { moterims: "Scents for women", vyrams: "Scents for men", unisex: "Unisex scents" },
    all: "All products - home fragrance inspired by luxury perfumes",
    best: "Bestsellers - our most popular home scents",
    saleNone: () => `Home fragrance offers at ${S.shop}. We announce offers in our newsletter.`,
    biz: "Business - home fragrance for corporate gifts",
    bizDesc: "Scented candles, diffusers and scent sets for corporate gifts, events and partners. A quote within 1 business day.",
    sets: "Scent sets - one scent throughout your home",
    setsDesc: n => `${n} scent sets: the same luxury-perfume-inspired scent as a candle, diffuser, oil and room spray.`,
    set: (name, insp) => `${name} scent set${insp ? ` - Inspired by ${insp}` : ""}`,
    setDesc: (name, forms) => `${name}: ${forms}. Build your set - the more formats, the bigger the discount.`,
    orig: "By your favourite perfume - original scents for your home",
    origDesc: brands => `Find your favourite perfume's scent for your home: ${brands}.`,
    rooms: "A scent for every room - room guide",
    roomsDesc: "Which formats and scents work best in the living room, bedroom, bathroom, kitchen, home office and hallway."
  },
  pl: {
    home: shop => `${shop} - zapachy do domu inspirowane luksusowymi perfumami`,
    listTail: () => `Darmowa dostawa od ${fmtMoney("pl", S.freeShippingFrom)}.`,
    gender: { moterims: "Zapachy dla kobiet", vyrams: "Zapachy dla mężczyzn", unisex: "Zapachy unisex" },
    all: "Wszystkie produkty - zapachy do domu inspirowane luksusowymi perfumami",
    best: "Bestsellery - najpopularniejsze zapachy do domu",
    saleNone: () => `Promocje na zapachy do domu w ${S.shop}. O promocjach informujemy w newsletterze.`,
    biz: "Dla firm - zapachy do domu na prezenty firmowe",
    bizDesc: "Świece zapachowe, dyfuzory i zestawy zapachowe na prezenty firmowe, wydarzenia i dla partnerów. Oferta w ciągu 1 dnia roboczego.",
    sets: "Zestawy zapachowe - jeden zapach w całym domu",
    setsDesc: n => `Zestawy zapachowe (${n}): ten sam zapach inspirowany luksusowymi perfumami jako świeca, dyfuzor, olejek i spray do pomieszczeń.`,
    set: (name, insp) => `Zestaw zapachowy ${name}${insp ? ` - Inspiracja ${insp}` : ""}`,
    setDesc: (name, forms) => `${name}: ${forms}. Skomponuj zestaw - im więcej produktów, tym większy rabat.`,
    orig: "Według ulubionych perfum - zapachy oryginałów do domu",
    origDesc: brands => `Znajdź zapach swoich ulubionych perfum do domu: ${brands}.`,
    rooms: "Zapach do każdego pokoju - przewodnik",
    roomsDesc: "Jakie formy i zapachy najlepiej sprawdzą się w salonie, sypialni, łazience, kuchni, gabinecie i przedpokoju."
  }
};
if (!PERF) for (const l of LANGS) Object.assign(TX[l], HOME_TX[l]);
const CAT = Object.fromEntries(LANGS.map(l => [l, localizeCatalog(catalog, l)]));
const famOf = (lang, id) => CAT[lang].families.find(f => f.id === id)?.name || "";
const listOf = (lang, ids) => ids.map(id => CAT[lang].products.find(p => p.id === id)).filter(Boolean);
// v38 (SEO): statinio turinio tekstai, sąrašų pavadinimai ir įžangos (be originalų prekių ženklų - jie tik ten, kur buvo)
const SEO_TX = {
  lt: {
    crumbs: "Naršymo kelias",
    nav: "Parduotuvė",
    price: "Kaina",
    inStock: "Yra sandėlyje",
    outStock: "Šiuo metu išparduota",
    sameScent: n => (n ? `Kiti gaminiai su ${n} aromatu` : "Tas pats kvapas kitomis formomis"),
    more: x => `Daugiau: ${x}`,
    faq: "Dažni klausimai",
    sets: "Aromatų rinkiniai",
    guide: { title: "Kvapų gidas - kvapai ir juos įkvėpę originalai", desc: n => `${n} ir juos įkvėpę originalai vienoje vietoje. Ieškokite pagal mėgstamus kvepalus, prekės ženklą ar natą - žvakės, difuzoriai, aliejai ir kiti namų kvapai.`, notes: "Natos", forms: "Formos" },
    collections: "Kolekcijos",
    freeShip: () => `Nemokamas pristatymas nuo ${fmtMoney("lt", S.freeShippingFrom)}.`,
    links: {
      "visos-prekes": "Visos prekės",
      bestselleriai: "Bestselleriai",
      nuolaidos: "Nuolaidos",
      rinkiniai: "Aromatų rinkiniai",
      originalai: "Pagal mėgstamą kvepalą",
      "kambariu-gidas": "Kambarių gidas",
      "kvapu-gidas": "Kvapų gidas",
      pagalba: "Pagalba: pristatymas ir grąžinimas",
      "apie-mus": "Apie mus",
      atsiliepimai: "Atsiliepimai",
      verslui: "Verslui",
      salygos: "Pirkimo sąlygos",
      privatumas: "Privatumo politika"
    },
    typeTitle: {
      kvepalai: "Kvepalai",
      difuzoriai: "Namų kvapų difuzoriai su lazdelėmis",
      zvakes: "Kvapnios žvakės, įkvėptos prabangių kvepalų",
      aliejai: "Aromatiniai aliejai difuzoriams ir drėkintuvams",
      "elektriniai-difuzoriai": "Elektriniai aromatų difuzoriai",
      purskikliai: "Namų kvapų purškikliai",
      "automobiliu-kvapai": "Automobilių kvapai, įkvėpti prabangių kvepalų",
      vaskai: "Kaitinami kvapnūs vaškai aromalempoms",
      aromalempos: "Aromalempos kvapniems vaškams"
    },
    typeIntro: {
      kvepalai: "Kvepalai, įkvėpti garsiausių pasaulio aromatų.",
      difuzoriai: "Namų kvapų difuzoriai su lazdelėmis - tylus, nuolatinis kvapas be ugnies ir elektros.",
      zvakes: "Kvapnios žvakės su medine dagtimi - prabangių kvepalų įkvėpti aromatai jaukiems namų vakarams.",
      aliejai: "Aromatiniai aliejai elektriniams difuzoriams ir drėkintuvams - užtenka kelių lašų, kad kambarys prisipildytų kvapo.",
      "elektriniai-difuzoriai": "Elektriniai difuzoriai aromatiniams aliejams - švelni kvapni migla be ugnies.",
      purskikliai: "Namų kvapų purškikliai - mėgstamas kvapas kambaryje akimirksniu.",
      "automobiliu-kvapai": "Pakabinami automobilių kvapai 8 ml dūminio stiklo flakonuose - mėgstamas kvapas lydi kiekvienoje kelionėje iki 30-45 dienų.",
      vaskai: "Kvapnūs sojų vaško gabalėliai aromalempoms - ištirpę jie pripildo kambarį kvapo.",
      aromalempos: "Aromalempos kvapniems vaškams ir aromatiniams aliejams."
    }
  },
  en: {
    crumbs: "Breadcrumbs",
    nav: "Shop",
    price: "Price",
    inStock: "In stock",
    outStock: "Currently sold out",
    sameScent: n => (n ? `More in the ${n} scent` : "The same scent in other formats"),
    more: x => `More ${x.toLowerCase()}`,
    faq: "Frequently asked questions",
    sets: "Scent sets",
    guide: { title: "Scent guide - our scents and the originals behind them", desc: n => `${n} and the originals that inspired them, in one place. Search by your favourite perfume, brand or note - candles, diffusers, oils and more home fragrance.`, notes: "Notes", forms: "Available as" },
    collections: "Collections",
    freeShip: () => `Free delivery over ${fmtMoney("en", S.freeShippingFrom)}.`,
    links: {
      "visos-prekes": "All products",
      bestselleriai: "Bestsellers",
      nuolaidos: "Sale",
      rinkiniai: "Scent sets",
      originalai: "By your favourite perfume",
      "kambariu-gidas": "Room guide",
      "kvapu-gidas": "Scent guide",
      pagalba: "Help: delivery and returns",
      "apie-mus": "About us",
      atsiliepimai: "Reviews",
      verslui: "Business",
      salygos: "Terms of sale",
      privatumas: "Privacy policy"
    },
    typeTitle: {
      kvepalai: "Perfume",
      difuzoriai: "Reed diffusers for the home",
      zvakes: "Scented candles inspired by luxury perfumes",
      aliejai: "Fragrance oils for diffusers and humidifiers",
      "elektriniai-difuzoriai": "Electric aroma diffusers",
      purskikliai: "Room sprays",
      "automobiliu-kvapai": "Car diffusers inspired by luxury perfumes",
      vaskai: "Scented wax melts for wax burners",
      aromalempos: "Wax burners for scented wax melts"
    },
    typeIntro: {
      kvepalai: "Perfume inspired by the world's best-known fragrances.",
      difuzoriai: "Reed diffusers - a quiet, constant scent with no flame and no electricity.",
      zvakes: "Scented candles with a wooden wick - luxury-perfume-inspired scents for cosy evenings at home.",
      aliejai: "Fragrance oils for electric diffusers and humidifiers - a few drops are enough to scent a room.",
      "elektriniai-difuzoriai": "Electric diffusers for fragrance oils - a soft scented mist with no flame.",
      purskikliai: "Room sprays - your favourite scent in the room in an instant.",
      "automobiliu-kvapai": "Hanging car diffusers in 8 ml smoked glass bottles - your favourite scent on every journey for up to 30-45 days.",
      vaskai: "Scented soy wax melts for wax burners - as they melt, they fill the room with scent.",
      aromalempos: "Wax burners for scented wax melts and fragrance oils."
    }
  },
  pl: {
    crumbs: "Ścieżka nawigacji",
    nav: "Sklep",
    price: "Cena",
    inStock: "Dostępny",
    outStock: "Obecnie wyprzedany",
    sameScent: n => (n ? `Inne produkty o zapachu ${n}` : "Ten sam zapach w innych formach"),
    more: x => `Więcej: ${x.toLowerCase()}`,
    faq: "Najczęściej zadawane pytania",
    sets: "Zestawy zapachowe",
    guide: { title: "Przewodnik po zapachach - zapachy i inspirujące je oryginały", desc: n => `${n} i oryginały, które je zainspirowały, w jednym miejscu. Szukaj według ulubionych perfum, marki lub nuty - świece, dyfuzory, olejki i inne zapachy do domu.`, notes: "Nuty", forms: "Dostępne jako" },
    collections: "Kolekcje",
    freeShip: () => `Darmowa dostawa od ${fmtMoney("pl", S.freeShippingFrom)}.`,
    links: {
      "visos-prekes": "Wszystkie produkty",
      bestselleriai: "Bestsellery",
      nuolaidos: "Promocje",
      rinkiniai: "Zestawy zapachowe",
      originalai: "Według ulubionych perfum",
      "kambariu-gidas": "Przewodnik po pokojach",
      "kvapu-gidas": "Przewodnik po zapachach",
      pagalba: "Pomoc: dostawa i zwroty",
      "apie-mus": "O nas",
      atsiliepimai: "Opinie",
      verslui: "Dla firm",
      salygos: "Regulamin",
      privatumas: "Polityka prywatności"
    },
    typeTitle: {
      kvepalai: "Perfumy",
      difuzoriai: "Dyfuzory zapachowe z patyczkami do domu",
      zvakes: "Świece zapachowe inspirowane luksusowymi perfumami",
      aliejai: "Olejki zapachowe do dyfuzorów i nawilżaczy",
      "elektriniai-difuzoriai": "Dyfuzory elektryczne do olejków zapachowych",
      purskikliai: "Spraye do pomieszczeń",
      "automobiliu-kvapai": "Zapachy do samochodu inspirowane luksusowymi perfumami",
      vaskai: "Woski zapachowe do kominków",
      aromalempos: "Kominki do wosków zapachowych"
    },
    typeIntro: {
      kvepalai: "Perfumy inspirowane najbardziej znanymi zapachami świata.",
      difuzoriai: "Dyfuzory zapachowe z patyczkami - cichy, stały zapach w domu bez ognia i prądu.",
      zvakes: "Świece zapachowe z drewnianym knotem - zapachy inspirowane luksusowymi perfumami na przytulne wieczory w domu.",
      aliejai: "Olejki zapachowe do dyfuzorów elektrycznych i nawilżaczy powietrza - wystarczy kilka kropli, aby wypełnić pokój zapachem.",
      "elektriniai-difuzoriai": "Dyfuzory elektryczne do olejków zapachowych - delikatna, pachnąca mgiełka bez ognia.",
      purskikliai: "Spraye do pomieszczeń - ulubiony zapach w pokoju w mgnieniu oka.",
      "automobiliu-kvapai": "Zawieszane zapachy do samochodu w flakonach 8 ml z dymionego szkła - ulubiony zapach w każdej podróży nawet przez 30-45 dni.",
      vaskai: "Woski zapachowe z wosku sojowego do kominków - topiąc się, wypełniają pokój zapachem.",
      aromalempos: "Kominki do wosków zapachowych i olejków zapachowych."
    }
  }
};
// Prekių tipai (v13, v15 - 5 tipai; tie patys kaip TYPES, 03-catalog.js) - sąrašo puslapis tik tipui, kuriame yra prekių
const TYPE_PAGE = TX.lt.type;
const typeOf = p => (TYPE_PAGE[p.type] ? p.type : "kvepalai");
const perfumes = products.filter(p => typeOf(p) === "kvepalai");
const ids = list => list.map(p => p.id);
const ranked = [...products].sort((a, b) => a.rank - b.rank);
const onSaleList = ranked.filter(p => p.sizes.some(sz => sz.was > sz.price));
const typesInUse = Object.keys(TYPE_PAGE).filter(tp => products.some(p => typeOf(p) === tp));
const newest = list => list.reduce((m, p) => (p.updated && p.updated > m ? p.updated : m), "");
const sizeTxt = s => (s.unit === "vnt" ? "" : `${s.ml} ${s.unit || "ml"}`);
const priced = p => (p.sizes || []).filter(s => Number(s.price) > 0);
// Meta aprašymas - iki ~160 ženklų (tiek rodo Google), nukerpama ties žodžiu
// v57: atsiliepimo autorius - vardas ir pavardės raidė („Julius Pauliukonis“ → „Julius P.“), kaip parduotuvėje
const shortPerson = n => {
  const w = String(n || "").trim().split(/\s+/).filter(Boolean);
  if (w.length < 2) return w[0] || "";
  const last = w[w.length - 1];
  return /^\p{L}\.?$/u.test(last) ? `${w[0]} ${last.replace(/\.?$/, ".")}` : `${w[0]} ${last[0].toUpperCase()}.`;
};
const clip = (s, n = 160) => {
  s = String(s || "").replace(/\s+/g, " ").trim();
  if (s.length <= n) return s;
  const cut = s.slice(0, n);
  const i = cut.lastIndexOf(" ");
  return `${cut.slice(0, i > n * 0.6 ? i : n).replace(/[\s,.;:-]+$/, "")}…`;
};
const paras = s =>
  String(s || "")
    .split(/\n\s*\n|\n/)
    .map(x => x.trim())
    .filter(Boolean)
    .map(x => `<p>${esc(x)}</p>`)
    .join("");
const hrefOf = (lang, r) => routeFor(lang, r) || "./";
const prodRoute = p => `${typeOf(p)}/${p.id}`;
// v76: kvapų gidas (programėlėje - 44-guide.js): kiekvienas bendras kvapas (p.scent; be jo - pagal originalą) su matomomis
// kvapniomis prekėmis; nuoroda - kvapo rinkinys (bent 2 ne kvepalų formos), kitaip - prekė
const GD_DEVICE = new Set(["elektriniai-difuzoriai", "aromalempos"]);
const GUIDE_LIST = (() => {
  const by = new Map();
  for (const p of ranked) {
    if (GD_DEVICE.has(typeOf(p))) continue;
    const key = p.scent || (p.inspired ? `o-${foldKey(p.inspired).replace(/[^a-z0-9]+/g, "-")}` : "");
    if (key) (by.get(key) || by.set(key, []).get(key)).push(p);
  }
  return [...by].map(([id, items]) => {
    const forms = items.filter(p => typeOf(p) !== "kvepalai");
    const route = p => (p.scent && forms.length > 1 ? `rinkiniai/${p.scent}` : prodRoute(items.find(inStock) || items[0]));
    return { id, items, lead: items.find(p => p.inspired) || items[0], route: route(items[0]) };
  });
})();
const priceLine = (lang, p) => {
  const ps = priced(p).map(s => Number(s.price));
  return ps.length ? `${ps.length > 1 ? `${TX[lang].from} ` : ""}${TX[lang].money(Math.min(...ps))}` : "";
};
// Struktūriniai duomenys (schema.org): parduotuvė, svetainė, naršymo kelias, prekių sąrašas, pristatymas, grąžinimas
const CUR = (S.currency || "eur").toUpperCase();
const CO = S.company || {};
const real = v => v && !/^\[.*\]$/.test(String(v).trim());
const ORG_ID = `${SITE}/#organization`;
const siteId = lang => `${urlOf(routeFor(lang, ""))}#website`;
const RETURN_LD = {
  "@type": "MerchantReturnPolicy",
  applicableCountry: S.countries?.length ? S.countries : ["LT"],
  returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
  merchantReturnDays: Number(S.returnDays) || 14,
  returnMethod: "https://schema.org/ReturnByMail"
};
const orgLd = C => ({
  "@context": "https://schema.org",
  "@type": "OnlineStore",
  "@id": ORG_ID,
  name: S.shop,
  url: `${SITE}/`,
  logo: `${SITE}/icons/icon-512.png`,
  image: `${SITE}/og/home.jpg`,
  description: C.settings.tagline,
  ...(real(CO.name) ? { legalName: CO.name } : {}),
  ...(real(CO.vat) ? { vatID: CO.vat } : {}),
  ...(real(CO.address) ? { address: CO.address } : {}),
  ...(real(CO.phone) ? { telephone: CO.phone } : {}),
  ...(real(CO.email) ? { email: CO.email, contactPoint: { "@type": "ContactPoint", contactType: "customer service", email: CO.email, availableLanguage: MK_LANGS } } : {}),
  areaServed: S.countries || ["LT"],
  currenciesAccepted: CUR,
  hasMerchantReturnPolicy: RETURN_LD
});
const websiteLd = (lang, C) => ({ "@context": "https://schema.org", "@type": "WebSite", "@id": siteId(lang), url: urlOf(routeFor(lang, "")), name: S.shop, description: C.settings.tagline, inLanguage: lang, publisher: { "@id": ORG_ID } });
function crumbsLd(lang, crumbs) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map(([name, r], i) => ({ "@type": "ListItem", position: i + 1, name, item: urlOf(routeFor(lang, r)) }))
  };
}
const itemListLd = (lang, list) => ({
  "@context": "https://schema.org",
  "@type": "ItemList",
  numberOfItems: list.length,
  itemListElement: list.map((p, i) => ({ "@type": "ListItem", position: i + 1, url: urlOf(routeFor(lang, prodRoute(p))), name: p.name }))
});
const pageLd = (lang, route, type, name, description) => ({
  "@context": "https://schema.org",
  "@type": type,
  "@id": `${urlOf(routeFor(lang, route))}#webpage`,
  url: urlOf(routeFor(lang, route)),
  name,
  ...(description ? { description } : {}),
  inLanguage: lang,
  isPartOf: { "@id": siteId(lang) }
});
// Pristatymas pagal zonas (settings.zones): pigiausias būdas zonoje (alkoholio turinčioms prekėms - tik leidžiami),
// nemokamai nuo zonos ribos; paruošimas - settings.dispatch, kelionė - būdo dienos
const dayRange = v => {
  const m = String(v || "").match(/(\d+)(?:\D+(\d+))?/);
  return m ? [Number(m[1]), Number(m[2] || m[1])] : null;
};
const qDays = ([a, b]) => ({ "@type": "QuantitativeValue", minValue: a, maxValue: b, unitCode: "DAY" });
const HANDLING = dayRange(S.dispatch) || [1, 2];
function shippingLd(alcohol, price) {
  return (Array.isArray(S.zones) ? S.zones : [])
    .filter(z => z.on !== false && z.countries?.length)
    .map(z => {
      const ms = (z.methods || []).filter(m => m.on !== false && Number.isFinite(Number(m.price)) && (!alcohol || m.perfume !== false));
      if (!ms.length) return null;
      const m = ms.reduce((a, b) => (Number(b.price) < Number(a.price) ? b : a));
      const free = Number(z.freeFrom ?? S.freeShippingFrom);
      const transit = dayRange(m.days);
      return {
        "@type": "OfferShippingDetails",
        shippingRate: { "@type": "MonetaryAmount", value: free > 0 && price >= free ? 0 : Number(m.price), currency: CUR },
        shippingDestination: z.countries.map(cc => ({ "@type": "DefinedRegion", addressCountry: cc })),
        deliveryTime: { "@type": "ShippingDeliveryTime", handlingTime: qDays(HANDLING), ...(transit ? { transitTime: qDays(transit) } : {}) }
      };
    })
    .filter(Boolean);
}
// Statinis turinys: prekių sąrašas (nuoroda, nuotrauka su alt, kaina) ir visų parduotuvės skyrių nuorodos
const ssrList = (lang, list) =>
  list.length
    ? `<ul>${list
        .map(
          p =>
            `<li><a href="${esc(hrefOf(lang, prodRoute(p)))}">${p.images?.[0] ? `<img ${imgSrcAttr(p.images[0])} alt="${esc(p.name)}" loading="lazy" decoding="async" /> ` : ""}${esc(p.name)}</a>${priceLine(lang, p) ? ` - ${esc(priceLine(lang, p))}` : ""}</li>`
        )
        .join("")}</ul>`
    : "";
function siteNav(lang) {
  const X = TX[lang];
  const Z = SEO_TX[lang];
  const C = CAT[lang];
  const links = [
    ...typesInUse.map(tp => [X.type[tp].name, tp]),
    ...["moterims", "vyrams", "unisex"].map(g => [X.gender[g], g]),
    ...["visos-prekes", "bestselleriai", ...(onSaleList.length ? ["nuolaidos"] : []), ...(PERF ? [] : ["rinkiniai"]), ...(GUIDE_LIST.length >= 3 ? ["kvapu-gidas"] : [])].map(r => [Z.links[r], r]),
    ...categories.map(c => [(C.categories.find(x => x.id === c.id) || c).name, `kategorija/${c.id}`]),
    ...["pagalba", "apie-mus", "atsiliepimai", "verslui", "salygos", "privatumas"].map(r => [Z.links[r], r])
  ];
  return `<nav aria-label="${esc(Z.nav)}"><h2>${esc(Z.nav)}</h2><ul>${links.map(([n, r]) => `<li><a href="${esc(hrefOf(lang, r))}">${esc(n)}</a></li>`).join("")}</ul></nav>`;
}
function ssrHTML(lang, route, { h1, intro = "", body = "", crumbs }) {
  const Z = SEO_TX[lang];
  const trail =
    crumbs && crumbs.length > 1
      ? `<nav aria-label="${esc(Z.crumbs)}"><ol>${crumbs.map(([n, r], i) => `<li>${i < crumbs.length - 1 ? `<a href="${esc(hrefOf(lang, r))}">${esc(n)}</a>` : `<span aria-current="page">${esc(n)}</span>`}</li>`).join("")}</ol></nav>`
      : "";
  // v73: nuorodos į kitas rinkos kalbas (vaidore.pl - English, vaidore.com - Lietuvių)
  const others = MK_LANGS.filter(l => l !== lang && (l === "lt" || fileFor(l, route) !== route));
  const swap = others.length ? `<p>${others.map(o => `<a href="${esc(hrefOf(o, route))}" hreflang="${o}" lang="${o}">${LANG_NAME[o]}</a>`).join(" · ")}</p>` : "";
  return `<div class="ssr" id="ssr">${trail}<h1>${esc(h1)}</h1>${intro ? `<p>${esc(intro)}</p>` : ""}${body}${siteNav(lang)}${swap}</div>`;
}
// Sąrašo puslapis: pavadinimas, aprašas, H1, įžanga, visos prekės, naršymo kelias, CollectionPage + ItemList
function listPage(file, route, list, mk) {
  page(file, (lang, C, X) => {
    const l = listOf(lang, ids(list));
    const o = mk(lang, C, X, l);
    return {
      route,
      title: `${o.h1} | ${S.shop}`,
      desc: clip(o.desc),
      crumbs: [[X.home1, ""], [o.crumb || o.h1, route]],
      lastmod: newest(list),
      noindex: o.noindex,
      extra: [ld(pageLd(lang, route, "CollectionPage", o.h1, clip(o.desc))), ...(l.length ? [ld(itemListLd(lang, l))] : [])],
      ssr: { h1: o.h1, intro: o.intro, body: ssrList(lang, l) }
    };
  });
}

// Pradžios pirmos skaidrės nuotrauka (kaip photoHTML, 25-home-config.js: telefonui - imageM, nuo 700 px - image)
const hero = (Array.isArray(S.slides) ? S.slides : []).find(s => s?.on !== false && s?.image);
const heroPreload = hero ? (hero.imageM ? [[hero.imageM, "(max-width: 699px)"], [hero.image, "(min-width: 700px)"]] : [[hero.image]]) : [];
const app = page("index.html", (lang, C, X) => ({
  route: "",
  title: X.home(S.shop),
  desc: clip(C.settings.tagline),
  extra: [ld(orgLd(C)), ld(websiteLd(lang, C)), ld(pageLd(lang, "", "WebPage", X.home(S.shop), C.settings.tagline))],
  preload: heroPreload,
  lastmod: newest(products),
  ssr: {
    h1: X.home(S.shop),
    intro: C.settings.tagline,
    body: typesInUse
      .map(tp => {
        const l = listOf(lang, ids(ranked.filter(p => typeOf(p) === tp).slice(0, 8)));
        return `<h2><a href="${esc(hrefOf(lang, tp))}">${esc(X.type[tp].name)}</a></h2>${ssrList(lang, l)}`;
      })
      .join("")
  }
}));
// „21 kvapas“, „5 kvapai“, „12 kvapų“ (LT skaitvardžio derinimas)
// v73: lenkiškai - „1 zapach“, „3 zapachy“, „5 zapachów“
const nFragrances = (lang, n) =>
  lang === "lt"
    ? `${n} ${n % 10 === 1 && n % 100 !== 11 ? "kvapas" : n % 10 >= 2 && (n % 100 < 10 || n % 100 > 20) ? "kvapai" : "kvapų"}`
    : lang === "pl"
      ? `${n} ${n === 1 ? "zapach" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? "zapachy" : "zapachów"}`
      : `${n} ${n === 1 ? "fragrance" : TX[lang].fragrances}`;
const listDesc = (lang, list) =>
  `${nFragrances(lang, list.length)}: ${list
    .slice(0, 5)
    .map(p => p.name)
    .join(", ")}${list.length > 5 ? TX[lang].andMore : ""}. ${TX[lang].listTail()}`;
for (const tp of typesInUse) {
  const list = ranked.filter(p => typeOf(p) === tp);
  listPage(`${tp}/index.html`, tp, list, (lang, C, X, l) => {
    const Z = SEO_TX[lang];
    return {
      h1: Z.typeTitle[tp],
      crumb: X.type[tp].name,
      intro: Z.typeIntro[tp],
      desc: tp === "kvepalai" ? listDesc(lang, l) : `${Z.typeIntro[tp]} ${Z.freeShip()}`
    };
  });
}
for (const g of ["moterims", "vyrams", "unisex"]) {
  const list = (PERF ? perfumes : ranked).filter(p => p.gender === g || (p.gender === "unisex" && g !== "unisex"));
  listPage(`${g}.html`, g, list, (lang, C, X, l) => ({ h1: X.gender[g], desc: listDesc(lang, l), intro: listDesc(lang, l) }));
}
if (PERF) page("meginukai.html", (lang, C, X) => ({ route: "meginukai", title: `${X.samplesTitle} | ${S.shop}`, desc: X.samplesDesc(perfumes.filter(p => Number(p.sample) > 0).length), crumbs: [[X.home1, ""], [X.samplesTitle, "meginukai"]], ssr: { h1: X.samplesTitle, intro: X.samplesDesc(perfumes.filter(p => Number(p.sample) > 0).length), body: ssrList(lang, listOf(lang, ids(perfumes.filter(p => Number(p.sample) > 0)))) } }));
for (const c of categories) {
  const list = ranked.filter(p => (p.categories || []).includes(c.id));
  listPage(`kategorija/${c.id}.html`, `kategorija/${c.id}`, list, (lang, C, X, l) => {
    const cl = C.categories.find(x => x.id === c.id) || c;
    return { h1: cl.name, desc: cl.description || listDesc(lang, l), intro: cl.description || "" };
  });
}
for (const p0 of products)
  page(`${typeOf(p0)}/${p0.id}.html`, (lang, C, X) => {
    const Z = SEO_TX[lang];
    const p = C.products.find(x => x.id === p0.id) || p0;
    const ty = typeOf(p);
    const perf = ty === "kvepalai";
    const kind = perf ? CONC[p.conc] || p.conc : X.type[ty].one;
    const route = prodRoute(p);
    const url = urlOf(routeFor(lang, route));
    const sizes = priced(p);
    const low = sizes.length ? Math.min(...sizes.map(s => Number(s.price))) : 0;
    const one = sizes.length === 1 && sizeTxt(sizes[0]);
    // „Kvapni žvakė JADORE“ jau turi rūšį pavadinime - nekartojame („Kvapni žvakė JADORE - Kvapni žvakė“)
    const named = foldKey(p.name).includes(foldKey(kind));
    const h1 = `${p.name}${named ? "" : ` - ${kind}`}`;
    const notes = [...p.notes.top, ...p.notes.heart, ...p.notes.base].slice(0, 3).map(n => noteName(lang, n)).join(", ");
    const insp = S.inspired?.show !== false && p.inspired ? X.insp(p.inspired) : "";
    const scentTxt = notes ? `${X.notes}: ${notes}. ` : "";
    const priceRaw = `${one ? `${one} - ` : ""}${sizes.length > 1 ? `${X.from} ` : ""}${X.money(low)}${perf && Number(p.sample) > 0 ? X.sample(X.money(Number(p.sample))) : ""}.`;
    const priceTxt = priceRaw.charAt(0).toUpperCase() + priceRaw.slice(1);
    const desc = clip(`${insp}${p.tagline ? `${p.tagline.replace(/[.!]+$/, "")}. ` : ""}${scentTxt}${priceTxt}`);
    const image = p.images?.length ? p.images.map(i => new URL(i, `${SITE}/`).href) : [`${SITE}/${ogFile(p.id)}`];
    const reviews = (p.reviews || []).filter(r => r?.name && r?.text);
    const rated = reviews.filter(r => r.rating);
    const alcohol = perf || ty === "purskikliai";
    const avail = inStock(p) ? "https://schema.org/InStock" : "https://schema.org/OutOfStock";
    const money2 = n => Math.round(Number(n) * 100) / 100;
    const offers = sizes.map(s => ({
      "@type": "Offer",
      ...(sizes.length > 1 ? { name: sizeTxt(s) || kind, sku: `${p.id}-${s.ml}` } : { sku: p.id }),
      url,
      price: money2(s.price),
      priceCurrency: CUR,
      availability: avail,
      itemCondition: "https://schema.org/NewCondition",
      ...(s.was > s.price
        ? {
            priceSpecification: [
              { "@type": "UnitPriceSpecification", price: money2(s.price), priceCurrency: CUR },
              { "@type": "UnitPriceSpecification", priceType: "https://schema.org/StrikethroughPrice", price: money2(s.was), priceCurrency: CUR }
            ]
          }
        : {}),
      seller: { "@type": "Organization", "@id": ORG_ID, name: S.shop },
      shippingDetails: shippingLd(alcohol, Number(s.price)),
      hasMerchantReturnPolicy: RETURN_LD
    }));
    const product = {
      "@context": "https://schema.org",
      "@type": "Product",
      "@id": `${url}#product`,
      name: perf ? `${p.name} ${kind}` : p.name,
      description: p.desc,
      image,
      sku: p.id,
      category: X.type[ty].name,
      brand: { "@type": "Brand", name: S.shop },
      ...(one ? { size: one } : {}),
      ...(offers.length ? { offers: offers.length === 1 ? offers[0] : offers } : {})
    };
    if (reviews.length)
      product.review = reviews.slice(0, 10).map(r => ({
        "@type": "Review",
        author: { "@type": "Person", name: shortPerson(r.name) },
        reviewBody: r.text,
        ...(r.date ? { datePublished: r.date } : {}),
        ...(r.rating ? { reviewRating: { "@type": "Rating", ratingValue: r.rating, bestRating: 5 } } : {})
      }));
    if (rated.length)
      product.aggregateRating = {
        "@type": "AggregateRating",
        ratingValue: Math.round((rated.reduce((sum, r) => sum + r.rating, 0) / rated.length) * 10) / 10,
        reviewCount: rated.length
      };
    const title = `${h1}${one ? ` ${one}` : ""} | ${S.shop}`;
    const same = p.scent ? listOf(lang, ids(ranked.filter(x => x.scent === p.scent && x.id !== p.id))) : [];
    const more = listOf(lang, ids(ranked.filter(x => typeOf(x) === ty && x.id !== p.id && !same.some(y => y.id === x.id)).slice(0, 8)));
    const imgs = (p.images || [])
      .slice(0, 4)
      .map((src, i, a) => `<img ${imgSrcAttr(src)} alt="${esc(p.name)}${a.length > 1 ? ` - ${i + 1} / ${a.length}` : ""}" loading="lazy" decoding="async" />`)
      .join("");
    const priceRows = sizes.map(s => `<li>${esc(sizeTxt(s) || kind)} - ${esc(X.money(Number(s.price)))}${s.was > s.price ? ` <s>${esc(X.money(Number(s.was)))}</s>` : ""}</li>`).join("");
    return {
      route,
      title,
      desc,
      image: fs.existsSync(path.join(src, "public", "og", `${p.id}.jpg`)) ? `${SITE}/og/${p.id}.jpg` : image[0],
      type: "product",
      crumbs: [[X.home1, ""], [X.type[ty].name, ty], [p.name, route]],
      images: image,
      lastmod: p0.updated || "",
      preload: p.images?.[0] ? [[p.images[0], "", "(min-width: 1024px) 50vw, 100vw"]] : [],
      extra: [ld(product), ld({ ...pageLd(lang, route, "ItemPage", title.replace(` | ${S.shop}`, ""), desc), mainEntity: { "@id": `${url}#product` } })],
      ssr: {
        h1,
        intro: insp.trim(),
        body: `${imgs}${priceRows ? `<p><b>${esc(Z.price)}:</b></p><ul>${priceRows}</ul>` : ""}<p>${esc(inStock(p) ? Z.inStock : Z.outStock)}</p>${paras(p.desc)}${storyText(p, ty, lang)}${
          same.length ? `<h2>${esc(Z.sameScent(p.scent && ((C.scents || []).find(s => s.id === p.scent)?.name || p.scent.toUpperCase())))}</h2>${ssrList(lang, same)}` : ""
        }${more.length ? `<h2><a href="${esc(hrefOf(lang, ty))}">${esc(Z.more(X.type[ty].name))}</a></h2>${ssrList(lang, more)}` : ""}`
      }
    };
  });
// Informaciniai puslapiai: H1, tekstas ir nuorodos statiniame HTML
const infoPage = (file, route, mk) =>
  page(file, (lang, C, X) => {
    const o = mk(lang, C, X);
    return {
      route,
      title: `${o.title} | ${S.shop}`,
      desc: clip(o.desc),
      noindex: o.noindex,
      crumbs: [[X.home1, ""], [o.crumb || o.title, route]],
      extra: [ld(pageLd(lang, route, o.ldType || "WebPage", o.title, clip(o.desc)))],
      ssr: { h1: o.h1 || o.title, intro: o.intro ?? o.desc, body: o.body || "" }
    };
  });
infoPage("pagalba.html", "pagalba", (lang, C, X) => {
  const [title, desc] = X.help();
  const k = PERF ? "faq" : "faqH";
  const qa = [
    [`${k}.lasts.q`, `${k}.lasts.a`],
    [`${k}.choose.q`, `${k}.choose.a`],
    [`${k}.return.q`, `${k}.return.a`, { n: S.returnDays || 14 }],
    ["faq.ship.q", "faq.ship.a", { d: nb(CAT[lang].settings.dispatch || DISPATCH_DEF[lang]) }],
    ["faq.account.q", "faq.account.a"]
  ];
  return {
    title,
    crumb: SEO_TX[lang].links.pagalba.split(":")[0],
    desc,
    body: `<h2>${esc(SEO_TX[lang].faq)}</h2><dl>${qa.map(([q, a, v]) => `<dt>${esc(tr(lang, q))}</dt><dd>${esc(tr(lang, a, v))}</dd>`).join("")}</dl><p><a href="${esc(hrefOf(lang, "salygos"))}">${esc(SEO_TX[lang].links.salygos)}</a></p>`
  };
});
// v69: „Apie Vaidore“ - tie patys tekstai kaip programėlėje (40-about.js): istorija, trys idėjos, pažadai
infoPage("apie-mus.html", "apie-mus", (lang, C, X) => {
  const story = C.settings.story?.text || C.settings.tagline;
  const ideas = [1, 2, 3].map(i => `<h3>${esc(tr(lang, `ab.i${i}`))}</h3><p>${esc(tr(lang, `ab.i${i}Text`))}</p>`).join("");
  const d = nb(CAT[lang].settings.dispatch || DISPATCH_DEF[lang]);
  const prom = [
    [tr(lang, "ab.p1", { d }), tr(lang, "ab.p1Sub")],
    [tr(lang, "ab.p3", { n: S.returnDays || 14 }), tr(lang, "ab.p3Sub")],
    [tr(lang, "ab.p4"), tr(lang, "ab.p4Sub")],
    [tr(lang, "ab.p5"), tr(lang, "ab.p5Sub")]
  ];
  return {
    title: X.about,
    h1: `${tr(lang, "ab.h1a")} - ${tr(lang, "ab.h1b")}`,
    desc: story,
    ldType: "AboutPage",
    intro: "",
    body: `${paras(story)}<h2>${esc(tr(lang, "ab.ideasTitle"))}</h2>${ideas}<h2>${esc(tr(lang, "ab.promTitle"))}</h2><ul>${prom.map(([a, b]) => `<li><b>${esc(a)}</b> - ${esc(b)}</li>`).join("")}</ul>`
  };
});
listPage("visos-prekes.html", "visos-prekes", ranked, (lang, C, X, l) => ({ h1: X.all, crumb: SEO_TX[lang].links["visos-prekes"], desc: listDesc(lang, l), intro: listDesc(lang, l) }));
listPage("bestselleriai.html", "bestselleriai", ranked.slice(0, 8), (lang, C, X, l) => ({ h1: X.best, crumb: SEO_TX[lang].links.bestselleriai, desc: listDesc(lang, l), intro: "" }));
listPage("nuolaidos.html", "nuolaidos", onSaleList, (lang, C, X, l) => ({ h1: X.sale, desc: l.length ? listDesc(lang, l) : X.saleNone(), intro: l.length ? "" : X.saleNone(), noindex: !l.length }));
infoPage("atsiliepimai.html", "atsiliepimai", (lang, C, X) => {
  // Tik tikri, patvirtinti atsiliepimai (rašo tik pirkę) - kaip programėlėje
  const all = C.products.filter(visible).flatMap(p => (p.reviews || []).filter(r => r?.name && r?.text).map(r => ({ ...r, p })));
  all.sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  return {
    title: X.reviews,
    desc: X.reviewsDesc(),
    body: all.length
      ? `<ul>${all
          .slice(0, 30)
          .map(r => `<li><blockquote>${esc(r.text)}</blockquote><p>${esc(shortPerson(r.name))}${r.rating ? ` - ${r.rating}/5` : ""} · <a href="${esc(hrefOf(lang, prodRoute(r.p)))}">${esc(r.p.name)}</a></p></li>`)
          .join("")}</ul>`
      : ""
  };
});
infoPage("verslui.html", "verslui", (lang, C, X) => ({ title: X.biz, crumb: SEO_TX[lang].links.verslui, desc: C.settings.business?.text || X.bizDesc }));
page("naujienlaiskis.html", (lang, C, X) => ({ route: "naujienlaiskis", title: `${X.news} | ${S.shop}`, noindex: true }));
// v36: „Atrasti“ be kvepalų - kvapo rinkiniai (bendras kvapas, bent 2 formos); v40 - tik rinkiniai
if (!PERF) {
  const by = new Map();
  for (const p of ranked) if (p.scent && typeOf(p) !== "kvepalai") (by.get(p.scent) || by.set(p.scent, []).get(p.scent)).push(p);
  const sets = [...by].filter(([, l]) => l.length > 1);
  const inspOn = S.inspired?.show !== false; // v74: originalų pavadinimai - kaip parduotuvėje (settings.inspired.show)
  const scentName = id => (catalog.scents || []).find(s => s.id === id)?.name || id.toUpperCase();
  const setLinks = (lang, X) =>
    `<ul>${sets.map(([id, list]) => `<li><a href="${esc(hrefOf(lang, `rinkiniai/${id}`))}">${esc(X.set(scentName(id), inspOn ? list[0]?.inspired || "" : ""))}</a></li>`).join("")}</ul>`;
  infoPage("rinkiniai.html", "rinkiniai", (lang, C, X) => ({ title: X.sets, crumb: SEO_TX[lang].sets, desc: X.setsDesc(sets.length), ldType: "CollectionPage", body: setLinks(lang, X) }));
  for (const [id, list] of sets)
    page(`rinkiniai/${id}.html`, (lang, C, X) => {
      const l = listOf(lang, ids(list));
      const name = scentName(id);
      const insp = (inspOn && l[0]?.inspired) || "";
      const route = `rinkiniai/${id}`;
      const desc = clip(X.setDesc(name, l.map(p => p.name).join(", ")));
      return {
        route,
        title: `${X.set(name, insp)} | ${S.shop}`,
        desc,
        crumbs: [[X.home1, ""], [SEO_TX[lang].sets, "rinkiniai"], [name, route]],
        lastmod: newest(list),
        extra: [ld(pageLd(lang, route, "CollectionPage", X.set(name, insp), desc)), ld(itemListLd(lang, l))],
        ssr: { h1: X.set(name, insp), intro: X.setDesc(name, l.map(p => p.name).join(", ")), body: ssrList(lang, l) }
      };
    });
  const brands = [...new Set(products.map(p => String(p.inspired || "").split(" - ")[0].trim()).filter(Boolean))].sort();
  // v40: „Pagal originalą“ ir „Kambarių gidas“ pašalinti - seni adresai lieka (noindex), programėlė nukreipia į rinkinius
  infoPage("originalai.html", "originalai", (lang, C, X) => ({ title: X.orig, crumb: SEO_TX[lang].links.originalai, desc: X.origDesc(brands.slice(0, 12).join(", ")), ldType: "CollectionPage", body: setLinks(lang, X), noindex: true }));
  infoPage("kambariu-gidas.html", "kambariu-gidas", (lang, C, X) => ({
    title: X.rooms,
    crumb: SEO_TX[lang].links["kambariu-gidas"],
    desc: X.roomsDesc,
    noindex: true,
    body: `<ul>${typesInUse.map(tp => `<li><a href="${esc(hrefOf(lang, tp))}">${esc(SEO_TX[lang].typeTitle[tp])}</a> - ${esc(SEO_TX[lang].typeIntro[tp])}</li>`).join("")}</ul>`
  }));
}
// v76: kvapų gidas - statinis turinys paieškos sistemoms (be JS): kiekvienas kvapas - pavadinimas (nuoroda), originalas
// („Įkvėpta …“, jei nustatymuose rodomi), šeima ir lytis, 3 pagrindinės natos, formos; teisinė pastaba. Schemose ir
// title / H1 - be originalų prekių ženklų (v38): ItemList - tik VAIDORE pavadinimai.
if (GUIDE_LIST.length >= 3)
  page("kvapu-gidas.html", (lang, C, X) => {
    const Z = SEO_TX[lang];
    const route = "kvapu-gidas";
    const inspOn = S.inspired?.show !== false;
    const nameOf = g => (C.scents || []).find(x => x.id === g.id)?.i18n?.[lang]?.name || (catalog.scents || []).find(x => x.id === g.id)?.name || (g.lead.scent ? g.lead.scent.toUpperCase() : g.lead.name);
    const rows = GUIDE_LIST.map(g => {
      const p = C.products.find(x => x.id === g.lead.id) || g.lead;
      const n = p.notes || {};
      const notes = [n.top?.[0], n.heart?.[0], n.base?.[0]].filter(Boolean).map(x => noteName(lang, x));
      const forms = [...new Set(g.items.map(x => X.type[typeOf(x)]?.one).filter(Boolean))];
      const meta = [inspOn && p.inspired ? tr(lang, "insp.title", { name: p.inspired }) : "", famOf(lang, p.family), X.gender[p.gender]].filter(Boolean).join(" · ");
      return { name: nameOf(g), route: g.route, html: `<li><h2><a href="${esc(hrefOf(lang, g.route))}">${esc(nameOf(g))}</a></h2>${meta ? `<p>${esc(meta)}</p>` : ""}${notes.length ? `<p>${esc(Z.guide.notes)}: ${esc(notes.join(", "))}</p>` : ""}${forms.length ? `<p>${esc(Z.guide.forms)}: ${esc(forms.join(", "))}</p>` : ""}</li>` };
    });
    const title = Z.guide.title;
    const desc = clip(Z.guide.desc(nFragrances(lang, rows.length)));
    return {
      route,
      title: `${title} | ${S.shop}`,
      desc,
      crumbs: [[X.home1, ""], [Z.links[route], route]],
      lastmod: newest(GUIDE_LIST.flatMap(g => g.items)),
      extra: [
        ld(pageLd(lang, route, "CollectionPage", title, desc)),
        ld({ "@context": "https://schema.org", "@type": "ItemList", numberOfItems: rows.length, itemListElement: rows.map((r, i) => ({ "@type": "ListItem", position: i + 1, url: urlOf(routeFor(lang, r.route)), name: r.name })) })
      ],
      ssr: { h1: tr(lang, "gd.title"), intro: tr(lang, "gd.lead"), body: `<ol>${rows.map(r => r.html).join("")}</ol><p>${esc(tr(lang, "gd.legal"))}</p>` }
    };
  });
for (const f of ["krepselis", "megstami", "paskyra", ...(PERF ? ["testas", "rinkinys"] : [])])
  page(`${f}.html`, (lang, C, X) => ({ route: f, title: `${f === "rinkinys" ? C.settings.discovery?.name || X.discovery : X.misc[f]} | ${S.shop}`, noindex: true }));
page("404.html", { route: null, title: `${TX.lt.nf} | ${S.shop}`, noindex: true });
// 5. Statiniai puslapiai - tas pats dizainas (src/pages/_layout.html + src/styles/01, 02, 08)
const css = ["styles/01-tokens.css", "styles/02-base.css", "styles/08-pages.css", "styles/19-consent.css"]
  .map(f => fs.readFileSync(path.join(src, f), "utf8"))
  .join("\n")
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/\s+/g, " ");
const layout = fs.readFileSync(path.join(src, "pages", "_layout.html"), "utf8");
const c = S.company;
const filled = v => v && !/^\[.*\]$/.test(String(v).trim());
// v33f: statiniai puslapiai abiem kalbomis - src/pages/*.html (LT) ir src/pages/en/*.html (EN, adresai en/terms, en/privacy,
// en/thank-you - src/i18n/routes.json); maketas tas pats, tekstai - PAGE_TX
const PAGE_TX = {
  lt: { code: "įm. k.", vat: "PVM k.", backAria: "Į parduotuvę", backLbl: "Parduotuvė", termsLbl: "Pirkimo sąlygos", privacyLbl: "Privatumas", locale: "lt-LT" },
  en: { code: "Company no.", vat: "VAT no.", backAria: "Back to the shop", backLbl: "Shop", termsLbl: "Terms of sale", privacyLbl: "Privacy", locale: "en-GB" },
  pl: { code: "Nr rej.", vat: "Nr VAT", backAria: "Wróć do sklepu", backLbl: "Sklep", termsLbl: "Regulamin", privacyLbl: "Prywatność", locale: "pl-PL" }
};
const companyLine = lang =>
  `© ${new Date().getFullYear()} ${[
    filled(c.name) ? c.name : S.shop,
    filled(c.code) && `${PAGE_TX[lang].code} ${c.code}`,
    filled(c.vat) && `${PAGE_TX[lang].vat} ${c.vat}`,
    filled(c.address) && c.address,
    filled(c.phone) && c.phone
  ]
    .filter(Boolean)
    .map(esc)
    .join(" · ")}`;
const countryNames = lang => {
  const dn = new Intl.DisplayNames([PAGE_TX[lang].locale], { type: "region" });
  return (S.countries || ["LT"]).map(cc => dn.of(cc) || cc).join(", ");
};
// v33i: pristatymas pagal šalis (settings.zones) - kiekviena zona: šalys, būdai su kaina ir terminu, nemokamai nuo.
// v39c: zonos - išskleidžiami blokai (<details>); naršyklėje pirkėjo šalies zona (slapukas vaidore_country iš IP - middleware.js,
// arba krepšelyje pasirinkta šalis) atidaroma pirma, kitos - po „Kitos šalys“. Be JS - visos zonos suskleistos.
const shippingList = lang => {
  const dn = new Intl.DisplayNames([PAGE_TX[lang].locale], { type: "region" });
  const zones = Array.isArray(S.zones) && S.zones.length ? S.zones : null;
  if (!zones) return `<ul>${(CAT[lang].settings.shipping || []).map(o => `<li>${esc(o.name)} - ${TX[lang].money(Number(o.price))} (${esc(nb(o.days))})</li>`).join("")}</ul>`;
  const items = zones
    .map(z => {
      const ms = (z.methods || []).filter(m => m.on !== false);
      if (!ms.length) return "";
      const rows = ms
        .map(m => {
          const sub = [m.days && nb(tr(lang, "ship.days", { d: m.days })), m.perfume === false && tr(lang, "ship.noPerfume")].filter(Boolean).join(" · ");
          return `<li><span>${esc(tr(lang, `ship.${m.carrier}.${m.kind}`))}</span><b>${TX[lang].money(Number(m.price))}</b>${sub ? `<em>${esc(sub)}</em>` : ""}</li>`;
        })
        .join("");
      const from = Math.min(...ms.map(m => Number(m.price)).filter(n => n >= 0));
      const free = Number(z.freeFrom ?? S.freeShippingFrom);
      const ccs = (z.countries || []).filter(cc => /^[A-Z]{2}$/.test(cc));
      return `<details class="zone" data-cc="${ccs.join(" ")}"><summary><span class="zoneName">${esc(ccs.map(cc => dn.of(cc) || cc).join(", "))}</span><span class="zoneFrom">${esc(tr(lang, "terms.from", { sum: TX[lang].money(from) }))}</span></summary><ul class="zoneRows">${rows}</ul>${free > 0 ? `<p class="zoneFree">${esc(tr(lang, "terms.freeFrom", { sum: TX[lang].money(free) }))}</p>` : ""}</details>`;
    })
    .join("");
  const more = esc(tr(lang, "terms.otherZones"));
  // Mažas scenarijus be priklausomybių: šalis - slapukas (IP) → krepšelio pasirinkimas → puslapio kalba (lt - Lietuva)
  const js = `(function(){try{var box=document.getElementById("shipZones");if(!box)return;var cc=(document.cookie.match(/(?:^|; )vaidore_country=([A-Z]{2})/)||[])[1];if(!cc){try{cc=(JSON.parse(localStorage.getItem("vaidore_ship_v1")||"{}")||{}).country}catch(e){}}if(!cc&&document.documentElement.lang==="lt")cc="LT";var zs=[].slice.call(box.querySelectorAll("details.zone"));var mine=null;zs.forEach(function(z){if(cc&&(" "+z.getAttribute("data-cc")+" ").indexOf(" "+cc+" ")>-1)mine=z});if(!mine)return;mine.open=true;mine.classList.add("mine");var rest=zs.filter(function(z){return z!==mine});if(!rest.length)return;var d=document.createElement("details");d.className="zoneMore";d.innerHTML="<summary>${more} ("+rest.length+")</summary>";var w=document.createElement("div");w.className="zoneList";rest.forEach(function(z){w.appendChild(z)});d.appendChild(w);box.insertBefore(mine,box.firstChild);box.appendChild(d)}catch(e){}})();`;
  return `<div class="shipZones" id="shipZones">${items}</div><script>${js}<\/script>`;
};
const fill = (str, lang) => {
  const C = CAT[lang].settings;
  return str
    .replace(/\{\{company\.(\w+)\}\}/g, (_, k) => esc(c[k] ?? ""))
    .replace(/\{\{companyLine\}\}/g, () => companyLine(lang))
    // v39: PVM kodas - jei įmonė PVM mokėtoja; kitaip - „ne PVM mokėtojas“ (pirkimo sąlygose)
    .replace(/\{\{companyVat\}\}/g, () =>
      filled(c.vat)
        ? esc({ en: `, VAT number ${c.vat}`, pl: `, numer VAT ${c.vat}` }[lang] || `, PVM mokėtojo kodas ${c.vat}`)
        : { en: ", not registered for VAT", pl: ", niezarejestrowana jako podatnik VAT" }[lang] || ", ne PVM mokėtojas"
    )
    .replace(/\{\{freeShippingFrom\}\}/g, String(S.freeShippingFrom))
    .replace(/\{\{returnDays\}\}/g, String(S.returnDays || 14))
    .replace(/\{\{dispatch\}\}/g, esc(nb(C.dispatch || DISPATCH_DEF[lang])))
    .replace(/\{\{countries\}\}/g, () => esc(countryNames(lang)))
    .replace(/\{\{shipping\}\}/g, () => shippingList(lang))
    .replace(/\{\{supabase\}\}/g, () => JSON.stringify(sb))
    .replace(/\{\{year\}\}/g, String(new Date().getFullYear()))
    .replace(/\{\{lang\}\}/g, lang)
    .replace(/\{\{homeHref\}\}/g, routeFor(lang, "") || "./")
    .replace(/\{\{domain\}\}/g, esc(M.domain))
    .replace(/\{\{currency\}\}/g, M.currency)
    .replace(/\{\{currencySign\}\}/g, { GBP: "£", PLN: "zł" }[M.currency] || "€")
    .replace(/\{\{currencyLt\}\}/g, { GBP: "svarais sterlingais", PLN: "zlotais" }[M.currency] || "eurais")
    .replace(/\{\{currencyEn\}\}/g, { GBP: "pounds sterling", PLN: "Polish zloty" }[M.currency] || "euros")
    .replace(/\{\{currencyPl\}\}/g, { GBP: "funtach szterlingach", PLN: "złotych polskich (PLN)" }[M.currency] || "euro")
    .replace(/\{\{market\}\}/g, () => JSON.stringify(mkPublic(M)).replace(/</g, "\\u003c"))
    .replace(/\{\{termsHref\}\}/g, routeFor(lang, "salygos"))
    .replace(/\{\{privacyHref\}\}/g, routeFor(lang, "privatumas"))
    .replace(/\{\{(backAria|backLbl|termsLbl|privacyLbl)\}\}/g, (_, k) => PAGE_TX[lang][k])
    .replace(/\{\{logo\}\}/g, () => fs.readFileSync(path.join(src, "partials", "logo.svg"), "utf8").trim());
};
// v71: teisiniai tekstai rinkai (administravime Rinkos → Teisė): content.legal.<puslapis>.<kalba> - jei įrašyta, keičia
// visą puslapio tekstą (eilutė „## …“ - antraštė, tuščia eilutė - pastraipa; {{shipping}}, {{company.*}} - kaip šablone)
const legalHTML = (title, text) =>
  `<article class="pgCard pgDoc"><h1>${esc(title)}</h1>${String(text)
    .split(/\n\s*\n/)
    .map(b => b.trim())
    .filter(Boolean)
    .map(b => (b === "{{shipping}}" ? b : b.startsWith("## ") ? `<h2>${esc(b.slice(3))}</h2>` : `<p>${esc(b).replace(/\n/g, "<br />")}</p>`))
    .join("")}</article>`;
for (const f of fs.readdirSync(path.join(src, "pages")).filter(f => !f.startsWith("_") && f.endsWith(".html"))) {
  const slug = f.replace(/\.html$/, "");
  const noindex = slug === "aciu";
  // v73: src/pages/<kalba>/*.html - en, pl
  const srcOf = l => (l === "lt" ? path.join(src, "pages", f) : path.join(src, "pages", l, f));
  const langs = MK_LANGS.filter(l => l === "lt" || (fs.existsSync(srcOf(l)) && fileFor(l, slug) !== slug));
  for (const lang of langs) {
    let pg = fs.readFileSync(srcOf(lang), "utf8");
    const title = (pg.match(/<!-- title: (.*?) -->/) || [])[1] || S.shop;
    const own = S.legal?.[slug]?.[lang];
    if (own && String(own).trim()) pg = legalHTML(S.legal?.[slug]?.[`title_${lang}`] || title, own);
    const route = routeFor(lang, slug);
    const hidden = lang === "en" && !EN_PUBLIC;
    const alts = noindex || hidden ? [] : mkAlts(M, slug);
    if (!noindex && !hidden && !MK_NOINDEX) sitemap.push({ loc: urlOf(route), alts, images: [], lastmod: "" });
    const head = [
      `<base href="${BASE}" />`,
      `<link rel="canonical" href="${urlOf(route)}" />`,
      ...alts.map(x => `<link rel="alternate" hreflang="${x.hreflang}" href="${esc(x.href)}" />`),
      (noindex || hidden) && !MK_NOINDEX ? `<meta name="robots" content="noindex" />` : "",
      robotsMeta,
      `<script>window.VAIDORE_MARKET={{market}};</script>`,
      analyticsHead,
      growthHead(S, lang, { built: BUILT })
    ]
      .filter(Boolean)
      .join("\n    ");
    // v73: be kūrėjų komentarų (<script> / <style> turinys neliečiamas)
    const html = fill(layout.replace("{{title}}", esc(title)).replace("{{css}}", css).replace("{{head}}", head).replace("{{body}}", pg), lang).replace(/(<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>)|<!--(?!\[if)[\s\S]*?-->\n?/g, (m, keep) => keep || "");
    const out = path.join(mdir, `${fileFor(lang, slug)}.html`);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, html);
  }
}

// v71: prekių srautas Google Merchant Center / Meta (augimo įrankis „feed“ - tools/growth-build.mjs)
const feeds = writeFeeds({
  S,
  dir: mdir,
  site: SITE,
  langs: MK_LANGS.filter(l => l !== "en" || EN_PUBLIC).map(lang => ({
    lang,
    title: `${S.shop} - ${{ en: "products", pl: "produkty" }[lang] || "prekės"}`,
    products: CAT[lang].products.filter(visible),
    url: p => urlOf(routeFor(lang, prodRoute(p))),
    typeName: ty => TX[lang].type[ty]?.name || ty,
    sizeTxt
  }))
});
if (feeds) console.log(`feed/ - prekių srautas: ${Object.entries(feeds).map(([l, n]) => `${l} ${n}`).join(", ")}`);

// 6. sitemap.xml ir robots.txt (v71 - kiekvienai rinkai savi; middleware.js juos parenka pagal domeną)
// v38: sitemap.xml su kalbų poromis (xhtml:link hreflang) ir prekių nuotraukomis (image:image); lastmod - tik tikra
// prekės pakeitimo data (products.updated_at; sąrašams - naujausios prekės), ne surinkimo diena (tokią Google ignoruoja)
// v71: xhtml:link - visų aktyvių rinkų ir kalbų variantai (tarp domenų), x-default - pagrindinė rinka
const smAlt = alts => (alts || []).map(a => `<xhtml:link rel="alternate" hreflang="${a.hreflang}" href="${esc(a.href)}"/>`).join("");
fs.mkdirSync(mdir, { recursive: true });
fs.writeFileSync(
  path.join(mdir, "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${sitemap
    .map(u => `  <url><loc>${esc(u.loc)}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ""}${smAlt(u.alts)}${(u.images || []).slice(0, 10).map(i => `<image:image><image:loc>${esc(i)}</image:loc></image:image>`).join("")}</url>`)
    .join("\n")}\n</urlset>\n`
);
const noRobots = [...new Set(["admin", ...MK_LANGS.flatMap(l => ["paskyra", "krepselis", "aciu"].map(r => routeFor(l, r)))])];
fs.writeFileSync(
  path.join(mdir, "robots.txt"),
  MK_NOINDEX ? "User-agent: *\nDisallow: /\n" : `User-agent: *\n${noRobots.map(r => `Disallow: /${r}`).join("\n")}\n\nSitemap: ${SITE}/sitemap.xml\n`
);
return { app, products: products.length, categories: categories.length };
}

const BUILT_M = {};
for (const M of MARKETS) if (!MK_FLAT || M.code === MK_FLAT) BUILT_M[M.code] = await buildMarket(M);

// 4. Administravimo skydelis, vieši failai
const admin = buildAdmin();
fs.mkdirSync(path.join(site, "assets"), { recursive: true });
fs.writeFileSync(path.join(site, "assets", "admin.js"), admin.js);
fs.writeFileSync(path.join(site, "assets", "admin.css"), admin.css);
fs.cpSync(path.join(src, "public"), site, { recursive: true });
// v63: senos kopijos (src/public/img/o), kurias pakeitė surinkimo metu paruoštos - nekeliamos į svetainę
if (imgRun) pruneImages(path.join(site, "img", "o"), imgRun.used);
fs.writeFileSync(path.join(site, "catalog.json"), JSON.stringify(RAW_CAT));
// v71: manifestai rinkoms, kurių numatytoji kalba anglų (pradžia „./“) ir lietuvių kalbai jose (pradžia „./lt“)
{
  const en = JSON.parse(fs.readFileSync(path.join(src, "public", "manifest.en.webmanifest"), "utf8"));
  const lt = JSON.parse(fs.readFileSync(path.join(src, "public", "manifest.webmanifest"), "utf8"));
  fs.writeFileSync(path.join(site, "manifest.en.home.webmanifest"), JSON.stringify({ ...en, start_url: "./" }, null, 2));
  fs.writeFileSync(path.join(site, "manifest.lt.sub.webmanifest"), JSON.stringify({ ...lt, start_url: "./lt" }, null, 2));
  // v73: vaidore.pl - lenkų pradžia „./“
  const pl = JSON.parse(fs.readFileSync(path.join(src, "public", "manifest.pl.webmanifest"), "utf8"));
  fs.writeFileSync(path.join(site, "manifest.pl.home.webmanifest"), JSON.stringify({ ...pl, start_url: "./" }, null, 2));
}

// v71: administravimas - vienas visoms rinkoms (adresas /admin bet kuriame domene), be rinkos (bazinės kainos, EUR)
{
  const html = buildApp({ lockers, dpd: dpdLockers.n, dpdCc: dpdLockers.cc, lp: lpLockers, catalog: RAW_CAT, base: BASE, built: BUILT, head: `<meta name="robots" content="noindex" />`, lang: "lt", dicts: ["lt"], appSrc: APP_SRC, dataSrc, cssSrc, imgs: IMGS })
    .replace(/<title>[^<]*<\/title>/, `<title>Administravimas | ${esc(S.shop)}</title>`)
    // v61: atskira programėlė telefone („Į pradžios ekraną“ iš /admin → atsidaro skydelis, savas vardas ir spalva)
    .replace(/href="manifest(\.[a-z.]+)?\.webmanifest"/, 'href="manifest.admin.webmanifest"')
    .replace(/(<meta name="apple-mobile-web-app-title" content=")[^"]*"/, '$1Vaidore Admin"')
    .replace(/(<meta name="theme-color" content=")[^"]*"/, '$1#F2F2F7"');
  fs.writeFileSync(path.join(site, "admin.html"), html);
}
// v71: šaknies 404.html - Vercel ją rodo, kai rinkos medyje failo nėra (pvz. ką tik pridėta prekė, nauja kategorija).
// Pagal domeną (peržiūroje - slapukas vaidore_mk) parenkama rinka ir jos duomenys; kitaip - kaip rinkos 404.html
if (!MK_FLAT) {
  const main = fs.readFileSync(path.join(site, "_m", MAIN, "404.html"), "utf8");
  const byHost = Object.fromEntries(MARKETS.flatMap(m => [m.domain, ...m.aliases].map(h => [h, m.code])));
  const pub = Object.fromEntries(MARKETS.map(m => [m.code, mkPublic(m)]));
  const js = `(function(){var H=${JSON.stringify(byHost)},D=${JSON.stringify(MK_DATA_SRC)},P=${JSON.stringify(pub).replace(/</g, "\\u003c")};var h=location.hostname.replace(/^www\\./,""),q=document.cookie,v=q.match(/(?:^|; )vaidore_mk_pv=([a-z]+)/),c=v&&D[v[1]]?v[1]:H[h];if(!c){var k=q.match(/(?:^|; )vaidore_mk=([a-z]+)/);c=k&&D[k[1]]?k[1]:${JSON.stringify(MAIN)}}window.VAIDORE_MARKET=P[c];document.write('<script src="'+D[c]+'"><\\/script>')})();`;
  const out = main.replace(/<script src="assets\/data\.[a-f0-9]+\.js" defer><\/script>/, () => `<script>${js}</script>`);
  if (out === main) throw new Error("404.html: nerasta duomenų žyma");
  fs.writeFileSync(path.join(site, "404.html"), out);
}
// v71: rinkų sąrašas middleware.js (Vercel Edge) - surenkamas iš duomenų bazės, jei ji pasiekiama (kitaip - repozitorijos kopija)
// seg - pirmieji adreso segmentai (src/i18n/routes.json): seni lietuviški adresai vaidore.com → vaidore.lt / /lt/…
if (process.env.MK_EDGE !== "0" && !process.env.MARKETS_FILE && !MK_FLAT) {
  const RJ = JSON.parse(fs.readFileSync(path.join(src, "i18n", "routes.json"), "utf8"));
  const edge = {
    main: MAIN,
    markets: MARKETS.map(m => ({ code: m.code, domain: m.domain, aliases: m.aliases, locale: m.locale, locales: mkLangs(m), active: m.active, countries: m.countries })),
    seg: { lt: Object.keys(RJ.paths).sort(), en: Object.values(RJ.paths).sort(), ...Object.fromEntries(LANGS.filter(l => l !== "lt" && l !== "en" && RJ[l]?.paths).map(l => [l, Object.values(RJ[l].paths).sort()])) }
  };
  const f = path.join(src, "data", "markets.edge.js");
  const txt = `// Surenkama automatiškai (tools/build-site.mjs) - rinkos middleware.js (domenas → rinka). Neredaguoti ranka.\nexport default ${JSON.stringify(edge, null, 2)};\n`;
  if (!fs.existsSync(f) || fs.readFileSync(f, "utf8") !== txt) fs.writeFileSync(f, txt);
}

const files = fs.readdirSync(site, { recursive: true }).filter(f => fs.statSync(path.join(site, f)).isFile());
const BM = BUILT_M[MK_FLAT || MAIN];
console.log(
  `${path.relative(root, site) || "."}/ - ${files.length} failai, rinkos: ${MARKETS.map(m => `${m.code} (${m.domain}${m.active ? "" : ", neaktyvi"})`).join(", ")}, programėlė ${Math.round(BM.app.length / 1024)} KB, administravimas ${Math.round((admin.js.length + admin.css.length) / 1024)} KB, ${BM.products} prekių ir ${BM.categories} kategorijų puslapiai, katalogas - ${fromDb ? "duomenų bazė" : "catalog.json"}, paštomatų: Omniva ${lockers}, DPD ${dpdLockers.n}${dpdLockers.cc.length ? ` (${dpdLockers.cc.join(", ")})` : ""}, LP Express ${lpLockers}, šaknis ${BASE}${NOINDEX ? " · noindex" : ""}`
);
