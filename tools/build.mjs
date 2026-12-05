// Vaidore surinkimas (kaip AutoEasier): src/index.html su <!-- @inline … --> žymomis → dist/index.html (vienas failas).
//   <!-- @inline <style id="x"> styles/01-tokens.css -->   - CSS įdedamas į <style>
//   <!-- @partial partials/view-home.html -->               - HTML įdedamas kaip yra
//   <!-- @app scripts/app -->                               - visi scripts/app/*.js eilės tvarka viename IIFE (bendras scope)
//   <!-- @catalog -->                                       - katalogas kaip window.VAIDORE_CATALOG (+ prekių puslapių tekstai
//                                                             window.VAIDORE_PDP iš data/pdp.json, Supabase adresas, surinkimo laikas)
//   <!-- @base -->                                          - <base href> (svetainės šaknis: „/“ arba GitHub Pages „/vaidore/“)
// v63 (greitis): opts.cssSrc(css) → adresas - visi stiliai vienu talpinamu failu (assets/app.<maiša>.css) vietoj ~180 KB
// <style> kiekviename HTML; opts.dataSrc - į talpinamą failą keliauja ir žodynas bei adresų žemėlapis (VAIDORE_I18N,
// VAIDORE_ROUTES, VAIDORE_L10N); išoriniai scenarijai - defer (HTML išanalizuojamas iki galo, tvarka išlieka)
//   {{t:raktas}}                                            - v33: tekstas iš src/i18n/<kalba>.json (ir atributuose); <html lang>
// Naudojimas: node tools/build.mjs [--out kelias] [--pretty] [--lang en]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DICTS, ROUTES, CONFIG, EN_PUBLIC, URL_SRC, t } from "./i18n.mjs";
import { lightMin } from "./minify.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.join(root, "src");
const args = process.argv.slice(2);
const outArg = args.includes("--out") ? args[args.indexOf("--out") + 1] : null;
const pretty = args.includes("--pretty");

const read = rel => fs.readFileSync(path.join(src, rel), "utf8");
// v40: nuolaidų variklis (ESM serveriui) → programėlės bendram scope: „export “ pašalinamas, importų jame nėra
export const PROMO_SRC = fs.readFileSync(path.join(root, "supabase/functions/_shared/promo.js"), "utf8").replace(/^export /gm, "");
if (/^\s*import /m.test(PROMO_SRC)) throw new Error("promo.js: importų būti negali (įdedamas į programėlę)");
// v71: rinkų modulis (kainos, nustatymai rinkai) - tas pats failas kaip serveryje ir surinkime
export const MARKET_SRC = fs.readFileSync(path.join(root, "supabase/functions/_shared/market.js"), "utf8").replace(/^export /gm, "");
if (/^\s*import /m.test(MARKET_SRC)) throw new Error("market.js: importų būti negali (įdedamas į programėlę)");
const guard = (rel, text) => {
  if (/<\/(style|script)/i.test(text)) throw new Error(`${rel}: literalus </style> ar </script> sulaužytų puslapį`);
  return text;
};
const minCss = css =>
  pretty
    ? css
    : css
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/\s+/g, " ")
        .replace(/\s*([{}:;,>])\s*/g, "$1")
        .replace(/;}/g, "}")
        .trim();

// opts.lockers - kiek Omniva paštomatų parsiųsta (tools/build-site.mjs); opts.head - papildomos <head> eilutės;
// opts.catalog - katalogo objektas (testams; numatyta - src/data/catalog.json)
// v33: opts.lang - puslapio kalba („lt“ / „en“ / „pl“ - v73); opts.dicts - kurių kalbų žodynus įdėti (numatyta - tik puslapio;
// 404.html - abiejų, nes ji aptarnauja nežinomus abiejų kalbų adresus)
const escAttr = v => String(v).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
// Natos raktas - kaip programėlės fold() (01-util.js): mažosios raidės, be diakritikų
const foldKey = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
// Lietuviškam puslapiui vertimai nereikalingi: i18n laukai pašalinami (katalogas nedidėja)
export function stripI18n(c) {
  for (const k of ["products", "families", "categories", "scents"]) for (const o of c[k] || []) delete o.i18n;
  if (c.settings) delete c.settings.i18n;
  if (c.market?.market?.content) delete c.market.market.content.i18n;
  return c;
}
// v73: kitos kalbos puslapiui - tik jo kalbos vertimai (lenkų puslapyje angliškų nereikia ir atvirkščiai)
export function keepI18n(c, langs) {
  const keep = o => {
    if (!o?.i18n || typeof o.i18n !== "object") return;
    for (const l of Object.keys(o.i18n)) if (!langs.includes(l)) delete o.i18n[l];
  };
  for (const k of ["products", "families", "categories", "scents"]) for (const o of c[k] || []) keep(o);
  keep(c.settings);
  keep(c.market?.market?.content);
  return c;
}
export function buildApp(opts = {}) {
  const lang = opts.lang || "lt";
  const dicts = opts.dicts || [lang];
  let html = read("index.html");
  if (opts.cssSrc) {
    // Visi stiliai - vienas failas ta pačia tvarka (pirmos žymos vietoje - <link>, kitos pašalinamos)
    // Failas - aplanke assets/, todėl santykiniai url() (šriftas fonts/jost-vf.woff2) - nuo svetainės šaknies: ../
    const css = [...html.matchAll(/<!-- @inline <style id="[\w-]+"> ([\w./-]+) -->/g)]
      .map(m => minCss(guard(m[1], read(m[1]))))
      .join("")
      .replace(/url\((["']?)(?!data:|https?:|\/|#|\.\.\/)([^)"']+)\1\)/g, "url($1../$2$1)");
    let first = true;
    html = html.replace(/\n?\s*<!-- @inline <style id="[\w-]+"> [\w./-]+ -->/g, () => {
      if (!first) return "";
      first = false;
      return `\n    <link rel="stylesheet" href="${escAttr(opts.cssSrc(css))}" />`;
    });
  }
  html = html.replace(/<!-- @inline <style id="([\w-]+)"> ([\w./-]+) -->/g, (_, id, rel) => {
    return `<style id="${id}">${minCss(guard(rel, read(rel)))}</style>`;
  });
  // @partial gali būti ir dalies viduje (pvz. partials/header.html → partials/logo.svg)
  const partials = s => s.replace(/<!-- @partial ([\w./-]+) -->/g, (_, rel) => partials(guard(rel, read(rel)).trim()));
  html = partials(html);
  // Puslapis su keliais žodynais (404.html - abiem kalboms): programėlė statinius tekstus išverčia pati (29-lang.js)
  // v33f: anglų kalbos puslapiams - savas manifestas (pavadinimas, aprašymas, pradžia en)
  // v71: rinkos numatytoji kalba be priešdėlio - anglų pradžia „./“ (manifest.en.home), lietuvių kitoje rinkoje - „./lt“
  const def = opts.market?.locale || "lt";
  const mf = lang === "lt" ? (def === "lt" ? "" : ".lt.sub") : def === lang ? `.${lang}.home` : `.${lang}`;
  if (mf) html = html.replace('href="manifest.webmanifest"', `href="manifest${mf}.webmanifest"`);
  html = html.replace(/<html lang="[a-z]+"/, `<html lang="${lang}"${dicts.length > 1 ? ` data-build-lang="${lang}"` : ""}`);
  html = html.replace(/\{\{t:([\w.-]+)\}\}/g, (_, key) => {
    if (DICTS.lt[key] == null) throw new Error(`Žodyne nėra rakto: ${key}`);
    return escAttr(t(lang, key));
  });
  html = html.replace(/<!-- @base -->/, () => `<base href="${opts.base || "/"}" />`);
  html = html.replace(/<!-- @catalog -->/, () => {
    // v33: vertimai (i18n) įdedami tik į puslapius, kuriems reikia kitos kalbos (EN ir 404); lietuviškiems - pašalinami
    const foreign = dicts.some(l => l !== "lt");
    const json = JSON.stringify(foreign ? keepI18n(structuredClone(opts.catalog || JSON.parse(read("data/catalog.json"))), dicts) : stripI18n(structuredClone(opts.catalog || JSON.parse(read("data/catalog.json")))));
    const sb = opts.supabase === undefined ? JSON.parse(read("data/supabase.json")) : opts.supabase;
    // Prekių puslapių turinio blokų numatytieji tekstai pagal tipą (v29; administravime keičiami - settings.pdp)
    const pdp = JSON.stringify(JSON.parse(read("data/pdp.json")));
    // Numatytoji natų biblioteka - ingredientai, iškirpti iš tikrų Vaidore produktų nuotraukų (img/natos/; bazėje - note_media)
    const notes = JSON.stringify(JSON.parse(read("data/notes.json")));
    // v33: kalba - tik reikiamų kalbų žodynai, adresų žemėlapis ir jo vertimas (src/i18n/url.js)
    const i18n = JSON.stringify(Object.fromEntries(dicts.map(l => [l, DICTS[l]])));
    const pub = opts.enPublic ?? EN_PUBLIC;
    const l10n = `window.VAIDORE_ROUTES=${JSON.stringify(ROUTES)};window.VAIDORE_I18N=${i18n.replace(/</g, "\\u003c")};window.VAIDORE_I18N_PUBLIC=${pub ? "true" : "false"};window.VAIDORE_L10N=(function(){${guard("i18n/url.js", URL_SRC)}\nreturn makeL10n(Object.assign({},window.VAIDORE_ROUTES,{enStatic:${CONFIG.enStaticPages ? "true" : "false"}}));})();`;
    // Prekių puslapių tekstai ir natų pavadinimai kitomis kalbomis (src/i18n/pdp.<kalba>.json, notes.<kalba>.json)
    const extra = dicts
      .filter(l => l !== "lt")
      .map(l => {
        const pdpL = fs.existsSync(path.join(src, `i18n/pdp.${l}.json`)) ? read(`i18n/pdp.${l}.json`) : "{}";
        const notesL = fs.existsSync(path.join(src, `i18n/notes.${l}.json`)) ? JSON.parse(read(`i18n/notes.${l}.json`)) : {};
        const folded = Object.fromEntries(Object.entries(notesL).map(([k, v]) => [foldKey(k), v]));
        return `window.VAIDORE_PDP_I18N=Object.assign(window.VAIDORE_PDP_I18N||{},{${l}:${JSON.stringify(JSON.parse(pdpL)).replace(/</g, "\\u003c")}});window.VAIDORE_NOTES_${l.toUpperCase()}=${JSON.stringify(folded).replace(/</g, "\\u003c")};`;
      })
      .join("");
    // v50: lengvų nuotraukų kopijų sąrašas (tools/optimize-images.py; 36-img.js)
    // v63: opts.imgs - surinkimo metu paruoštų kopijų sąrašas (tools/img-build.mjs)
    const imgs = opts.imgs ? JSON.stringify(opts.imgs) : fs.existsSync(path.join(src, "data/images.json")) ? JSON.stringify(JSON.parse(read("data/images.json"))) : "{}";
    // v52: pamokų „Kaip naudoti“ tikrų prekių iškarpos (tools/make-demo.py; 30-demo.js)
    const demo = fs.existsSync(path.join(src, "data/demo.json")) ? JSON.stringify(JSON.parse(read("data/demo.json"))) : "{}";
    const data = `window.VAIDORE_CATALOG=${json.replace(/</g, "\\u003c")};window.VAIDORE_PDP=${pdp.replace(/</g, "\\u003c")};window.VAIDORE_NOTES=${notes.replace(/</g, "\\u003c")};window.VAIDORE_IMGS=${imgs.replace(/</g, "\\u003c")};window.VAIDORE_DEMO=${demo.replace(/</g, "\\u003c")};${extra}`;
    // v38: opts.dataSrc(js) → adresas: katalogas ir tekstai atskirame talpinamame faile (vienas visiems tos kalbos puslapiams)
    // v71: rinka (domenas, kalbos, valiuta) - vienoda visiems tos rinkos puslapiams; be jos (administravimas, dist) - bazinė
    const mk = opts.market ? `window.VAIDORE_MARKET=${JSON.stringify(opts.market).replace(/</g, "\\u003c")};` : "";
    const rest = `window.VAIDORE_SB=${JSON.stringify(sb)};window.VAIDORE_BUILT=${opts.built || Date.now()};${mk}`;
    // v63: žodynas ir adresai (~45 KB) - talpinamame faile kartu su katalogu (vienodi visiems tos kalbos puslapiams)
    return opts.dataSrc ? `<script>${rest}</script><script src="${escAttr(opts.dataSrc(data + l10n))}" defer></script>` : `<script>${data}${rest}${l10n}</script>`;
  });
  html = html.replace(/<!-- @lockers -->/, () => `<script>window.VAIDORE_LOCKERS=${Number(opts.lockers) || 0};window.VAIDORE_DPD=${Number(opts.dpd) || 0};window.VAIDORE_DPD_CC=${JSON.stringify((opts.dpdCc || []).filter(c => /^[A-Z]{2}$/.test(c)).join(","))};window.VAIDORE_LP=${Number(opts.lp) || 0};</script>`);
  // v38: opts.appSrc - programėlė atskirame faile (svetainė: assets/app.<maiša>.js, naršyklė ją talpina visam laikui);
  // be jo - įterpta į puslapį (dist/index.html, testai)
  html = html.replace(/<!-- @app ([\w./-]+) -->/, (_, dir) => (opts.appSrc ? `<script src="${escAttr(opts.appSrc)}" defer></script>` : `<script>\n${appJs(dir)}</script>`));
  if (opts.head) html = html.replace("</head>", `${opts.head}\n  </head>`);
  const left = html.match(/<!-- @[\w]+[^>]*-->/);
  if (left) throw new Error(`Neišspręsta žyma: ${left[0]}`);
  // v73: kūrėjų komentarai (lietuviškai) į parduotuvės HTML nepatenka - <script> / <style> turinys neliečiamas
  html = html.replace(/(<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>)|<!--(?!\[if)[\s\S]*?-->\n?/g, (m, keep) => keep || "");
  return html;
}

// Programėlė: visi scripts/app/*.js eilės tvarka viename IIFE (bendras scope)
export function appJs(dir = "scripts/app") {
  const files = fs
    .readdirSync(path.join(src, dir))
    .filter(f => f.endsWith(".js"))
    .sort();
  // v40: nuolaidų variklis - tas pats failas kaip serveryje (supabase/functions/_shared/promo.js), be „export“
  const promo = `// ── promo.js (supabase/functions/_shared)\n${guard("promo.js", PROMO_SRC)}\n// ── market.js (supabase/functions/_shared)\n${guard("market.js", MARKET_SRC)}\n`;
  const body = promo + files.map(f => `// ── ${f}\n${guard(`${dir}/${f}`, read(`${dir}/${f}`))}`).join("\n");
  // v50: be komentarų ir įtraukų (tools/minify.mjs); --pretty - kaip šaltinyje
  const js = `(() => {\n"use strict";\n${body}\n})();\n`;
  return pretty ? js : lightMin(js);
}

// Administravimo skydelis - atskiras failas (įkeliamas tik /admin): src/scripts/admin/*.js + src/styles/admin.css
export function buildAdmin() {
  const dir = "scripts/admin";
  const files = fs
    .readdirSync(path.join(src, dir))
    .filter(f => f.endsWith(".js"))
    .sort();
  // v33d: natų žodynas EN (automatiniam EN užpildymui, 16-i18n.js)
  // v73: ir PL (automatiniam PL užpildymui)
  const notesOf = l => (fs.existsSync(path.join(src, `i18n/notes.${l}.json`)) ? JSON.stringify(JSON.parse(read(`i18n/notes.${l}.json`))) : "{}");
  const js = `(() => {\n"use strict";\nconst NOTES_EN = ${notesOf("en")};\nconst NOTES_PL = ${notesOf("pl")};\n${files.map(f => `// ── ${f}\n${read(`${dir}/${f}`)}`).join("\n")}\n})();\n`;
  return { js, css: minCss(read("styles/admin.css")) };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const html = buildApp({ lang: args.includes("--lang") ? args[args.indexOf("--lang") + 1] : "lt" });
  const out = outArg ? path.resolve(outArg) : path.join(root, "dist", "index.html");
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html);
  console.log(`Built ${path.relative(root, out)} - ${Math.round(html.length / 1024)} KB`);
}
