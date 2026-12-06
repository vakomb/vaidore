// Parduotuvės naršyklės testas (Playwright), be interneto: node tools/test-smoke.mjs [--shots]
// Supabase (katalogas, „Pranešti, kai bus“, apmokėjimas, padėkos puslapis) imituojamas - tools/mock-supabase.mjs;
// Omniva paštomatai - tools/fixtures/omniva-sample.json. Surenkamos dvi kopijos į .verify/:
//   site          - tikras katalogas
//   site-variant  - išparduotas kvapas, nuotraukos ir atsiliepimai (funkcijoms, kurių tikrame kataloge dar nėra)
// Tikrina telefoną (430 × 932) ir kompiuterį (1440 × 900): pradžia, meniu, katalogas, paieška, filtrai, rūšiavimas,
// kvapo puslapis (tūris, mėginukas), mini krepšelis, atradimų rinkinys, „Rask savo kvapą“, krepšelis (kiekis, atšaukimas,
// paštomatas, dovanų pakavimas), apmokėjimas (siunčiami tik id / ml / kiekis), /aciu (kodas, krepšelis išvalytas),
// mėgstami, paskyros forma, informacija, 404, seni #/ adresai; SEO (JSON-LD, sitemap, robots); išparduota + „Pranešti,
// kai bus“, galerija, atsiliepimai; be JS klaidų. --shots - ekrano nuotraukos į .verify/shots/
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { startServer } from "./serve.mjs";
import { mockSupabase } from "./mock-supabase.mjs";
import { normPromo, priceCart } from "../supabase/functions/_shared/promo.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(import.meta.url)("playwright");
const shots = process.argv.includes("--shots");
const verify = path.join(root, ".verify");
const shotDir = path.join(verify, "shots");
if (shots) fs.mkdirSync(shotDir, { recursive: true });

// 1. Surinkimas
const fixture = path.join(root, "tools/fixtures/omniva-sample.json");
// v71: rinkos - visos aktyvios (tools/fixtures/markets-test.json); puslapiai - site/_m/<rinka>/, testai - lietuvių rinka (vaidore.lt)
const marketsFixture = path.join(root, "tools/fixtures/markets-test.json");
const P = (site, rel, mk = "lt") => path.join(site, "_m", mk, rel);
const build = (out, extra = {}) => {
  const r = spawnSync(process.execPath, [path.join(root, "tools/build-site.mjs")], { env: { ...process.env, OUT: out, NO_DB: "1", OMNIVA_FILE: fixture, DPD: "0", DPD_PL_FILE: path.join(root, "tools/fixtures/dpd-pl-sitemap.xml"), LPEXPRESS: "0", MARKETS_FILE: marketsFixture, ...extra }, encoding: "utf8" });
  if (r.status !== 0) throw new Error(r.stderr || r.stdout);
};
const cat = JSON.parse(fs.readFileSync(path.join(root, "src/data/catalog.json"), "utf8"));
const variant = structuredClone(cat);
const vp = id => variant.products.find(p => p.id === id);
vp("arven").stock = 0;
vp("vanor").images = ["img/kvapai/vanor-1.webp", "img/kvapai/safrane-1.webp", "og/home.jpg"]; // galerija iš kelių nuotraukų
// Pradžios puslapis iš nustatymų (administravimo „Pradžia“): 2 skaidrės (viena - su nuotrauka, tamsi), viena paslėpta;
// plytelės - Vyrams su nuotrauka ir kategorija „Vakarui“
variant.settings.slides = [
  { id: "a", on: true, preset: "samples" },
  { id: "b", on: true, preset: "custom", title: "Ruduo", text: "Šilti kvapai", cta: "Žiūrėti", href: "vyrams", image: "og/home.jpg", focus: "30% 40%", dark: true },
  { id: "c", on: false, preset: "gift" }
];
variant.settings.tiles = [
  { key: "vyrams", on: true, image: "og/home.jpg", title: "Jam" },
  { key: "kat-vakarui", on: true },
  { key: "naujienos", on: false }
];
variant.settings.slideSeconds = 0;
vp("safrane").sizes.forEach(s => (s.was = s.price + 20)); // akcija (sena kaina) // akcija (sena kaina)
vp("vanor").reviews = [
  { name: "Ona K.", text: "Gaivus ir švelnus, puikiai tinka darbui.", rating: 5, date: "2026-11-01", verified: true, photos: ["og/home.jpg", "img/kvapai/safrane-1.webp"] },
  { name: "Rūta P.", text: "Išsilaiko visą dieną.", rating: 4, date: "2026-10-20", verified: true }
];
// v28: aliejai (7) ir elektrinis difuzorius - susietos prekės („Aliejai šiam difuzoriui“, „Tinkamas elektrinis difuzorius“)
const OILS = variant.products.slice(0, 7).map((p, i) => ({
  ...structuredClone(p),
  id: `aliejus-${p.id}`,
  name: `Aromatinis aliejus ${p.name.toUpperCase()}`,
  type: "aliejai",
  sizes: [{ ml: 10, price: 4.99 }],
  attrs: { weeks: 4, forDiffuser: true },
  sample: 0,
  rank: 200 + i,
  badge: null,
  reviews: []
}));
const VDEVICE = {
  ...structuredClone(variant.products[0]),
  id: "el-difuzorius",
  name: "Elektrinis difuzorius AURA",
  type: "elektriniai-difuzoriai",
  inspired: "",
  notes: { top: [], heart: [], base: [] },
  sizes: [{ ml: 1, price: 39.9, unit: "vnt" }],
  attrs: { tank: 300, runtime: 10, light: "LED, 7 spalvos" },
  tagline: "Tylus difuzorius su LED apšvietimu",
  desc: "Elektrinis difuzorius AURA - tylus ir elegantiškas. Vanduo ir keli lašai aliejaus virsta švelnia migla visam kambariui.",
  sample: 0,
  rank: 190,
  badge: null,
  reviews: []
};
variant.products.push(...OILS, VDEVICE);
// v29: natų biblioteka (Vanilė, Šafranas), nuotaikos nuotrauka bendram kvapui VANOR, ilgas SAFRANE aprašymas („Skaityti daugiau“)
vp("vanor").scent = "vanor";
variant.scents = [{ id: "vanor", name: "Vanor", moodImage: "og/home.jpg", moodTitle: "Šiltas vakaras namuose", moodLine: "Kvapas, kuris lieka" }];
variant.noteMedia = [
  { name: "Vanilė", image: "img/kvapai/vanor-1.webp" },
  { name: "Šafranas", image: "img/kvapai/safrane-1.webp" }
];
vp("safrane").desc = [
  "Prabangus ir šiltas kvapas tiems, kurie mėgsta išsiskirti. Šafranas ir jazminas atsiveria švytinčiu blizgesiu, o ambra ir kedras suteikia kompozicijai gylio.",
  "Kvapas keičiasi visą dieną: ryte jis gaivus ir skaidrus, vakare - sodrus ir gaubiantis. Jis palieka švelnų pėdsaką ir ilgai išlieka ant drabužių.",
  "Puikiai tinka ypatingoms progoms, vakarienėms ir šventėms, kai norisi jaustis išskirtinai.",
  "Rekomenduojame pirmiausia išbandyti 2 ml mėginuką - taip suprasite, kaip kvapas atsiskleidžia būtent ant jūsų odos."
].join("\n");
// v30: duomenų bazės tekstai su ilgais brūkšniais ir minuso ženklu - parduotuvėje ir statiniuose puslapiuose rodomi su „-“
vp("safrane").desc = vp("safrane").desc.replace("Prabangus ir šiltas kvapas tiems", "Prabangus ir šiltas kvapas \u2013 tiems");
vp("safrane").tagline = "Šafranas \u2014 jazminas \u2212 ambra";
vp("safrane").inspired = "Maison Francis Kurkdjian \u2013 Baccarat Rouge 540";
fs.mkdirSync(verify, { recursive: true });
const variantFile = path.join(verify, "catalog-variant.json");
fs.writeFileSync(variantFile, JSON.stringify(variant));
// Pagrindinis testų katalogas = pradiniai kvepalai + vienas bandomasis difuzorius (tik testams; cat.products - kvepalai)
const DIF = {
  ...structuredClone(cat.products.find(p => p.id === "vanor")),
  id: "difuzorius-test",
  name: "Difuzorius TEST",
  type: "difuzoriai",
  sizes: [{ ml: 100, price: 19.99 }],
  sample: 0,
  rank: 99,
  badge: null
};
// v15: kvapni žvakė (svoris g, savybės) ir elektrinis difuzorius (be kvapo, „1 vnt.“); kvepalams - progos
const CANDLE = {
  ...structuredClone(cat.products.find(p => p.id === "vanor")),
  id: "kvapni-zvake-test",
  name: "Kvapni žvakė TEST",
  type: "zvakes",
  sizes: [{ ml: 180, price: 14.9, unit: "g" }],
  attrs: { burn: 40, wax: "Sojų vaškas" },
  sample: 0,
  rank: 98,
  badge: null
};
const DEVICE = {
  ...structuredClone(cat.products.find(p => p.id === "vanor")),
  id: "elektrinis-difuzorius-test",
  name: "Elektrinis difuzorius TEST",
  type: "elektriniai-difuzoriai",
  tagline: "Tylus aromato difuzorius su apšvietimu",
  notes: { top: [], heart: [], base: [] },
  inspired: "",
  sizes: [{ ml: 1, price: 29.9, unit: "vnt" }],
  attrs: { tank: 300, runtime: 10, power: "USB", light: "LED" },
  images: ["og/home.jpg"],
  sample: 0,
  rank: 97,
  badge: null
};
const shopCat = structuredClone(cat);
shopCat.products.push(DIF, CANDLE, DEVICE);
// Originalo nuotrauka (v18) - vienam kvapui (kitiems - prekės ženklo raidė)
shopCat.products.find(p => p.id === "vanor").inspiredImage = "img/kvapai/safrane-1.webp";
// Tas pats kvapas (scent): kvepalai VANOR, difuzorius ir žvakė - „Šis kvapas taip pat“
for (const p of shopCat.products) if (["vanor", DIF.id, CANDLE.id].includes(p.id)) p.scent = "vanor";
const shopFile = path.join(verify, "catalog-shop.json");
fs.writeFileSync(shopFile, JSON.stringify(shopCat));
const siteA = path.join(verify, "site");
const siteB = path.join(verify, "site-variant");
build(siteA, { CATALOG: shopFile });
build(siteB, { CATALOG: variantFile });
const SB_URL = JSON.parse(fs.readFileSync(path.join(root, "src/data/supabase.json"), "utf8")).url;
const serverA = await startServer(siteA, 4181);
const serverB = await startServer(siteB, 4182);
const A = "http://localhost:4181/";
const B = "http://localhost:4182/";

let failed = 0;
const check = (ok, msg) => {
  console.log(`${ok ? "✓" : "✗"} ${msg}`);
  if (!ok) failed++;
};
const errors = [];
const until = async (fn, ms = 4000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await fn()) return true;
    await new Promise(r => setTimeout(r, 50));
  }
  return false;
};
const fold = s =>
  String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
const money = t => String(t || "").replace(/\s/g, "");
const eur = n => `${n.toFixed(2).replace(".", ",")}€`;
const browser = await chromium.launch();

// 2. SEO failai (be naršyklės)
const rasaHtml = fs.readFileSync(P(siteA, "kvepalai/vanor.html"), "utf8");
check(/"@type":"Product"/.test(rasaHtml) && rasaHtml.includes('<link rel="canonical" href="https://vaidore.lt/kvepalai/vanor"'), "SEO: kvapo puslapis su Product JSON-LD ir kanoniniu adresu");
check(rasaHtml.includes("<title>Vanor - Eau de Parfum | Vaidore</title>"), "SEO: kvapo pavadinimas <title>");
const sitemap = fs.readFileSync(P(siteA, "sitemap.xml"), "utf8");
check(cat.products.every(p => sitemap.includes(`/kvepalai/${p.id}<`)) && !sitemap.includes("/admin"), "sitemap.xml: visi kvapai, be administravimo");
check(
  sitemap.includes(`/difuzoriai/${DIF.id}<`) && sitemap.includes("/difuzoriai<") && !sitemap.includes("/aliejai<") && fs.existsSync(P(siteA, `difuzoriai/${DIF.id}.html`)),
  "SEO: difuzorius - /difuzoriai/<id>, sąrašas /difuzoriai (aliejų be prekių - nėra)"
);
// v38: vienos talpos prekės pavadinime - talpa („Difuzorius TEST - Namų kvapų difuzorius 200 ml | Vaidore“)
check(/<title>Difuzorius TEST - Namų kvapų difuzorius( \d+ ml)? \| Vaidore<\/title>/.test(fs.readFileSync(P(siteA, `difuzoriai/${DIF.id}.html`), "utf8")), "SEO: difuzoriaus <title> - be „Eau de Parfum“");
check(fs.readFileSync(P(siteA, "robots.txt"), "utf8").includes("Disallow: /admin"), "robots.txt: /admin neindeksuojamas");
check(fs.existsSync(path.join(siteA, "assets/admin.js")) && fs.statSync(path.join(siteA, "assets/admin.js")).size > 20000, "administravimo skydelis - atskiras failas");
const appHtml = fs.readFileSync(P(siteA, "index.html"), "utf8");
check(!appHtml.includes("VDAdmin = {") && !appHtml.includes("renderOrders"), "pirkėjams administravimo kodas nesiunčiamas");

// v41: Stripe.js imitacija (apmokėjimas parduotuvėje): elementai - tušti blokai, confirm - įrašo duomenis ir grąžina klaidą
const STRIPE_STUB = `window.Stripe = function (pk, o) {
  const S = (window.__stripe = { pk, o, confirms: [], mounted: [] });
  const el = kind => ({ on(ev, fn) { if (ev === "ready") setTimeout(() => fn({ elementType: kind }), 10); if (ev === "availablepaymentmethodschange" && !window.__stubNoAvail) setTimeout(() => fn({ paymentMethods: { applePay: true } }), 20); }, mount(sel) { S.mounted.push(kind); const n = typeof sel === "string" ? document.querySelector(sel) : sel; n.innerHTML = '<div class="stubEl" style="height:56px;border:1px dashed #bbb;border-radius:12px;display:grid;place-items:center;font:14px sans-serif;color:#777">' + kind + '</div>'; }, destroy() {} });
  return { initCheckoutElementsSdk(c) { S.secret = c.clientSecret; S.appearance = c.elementsOptions && c.elementsOptions.appearance; return {
    createExpressCheckoutElement: () => el("Apple Pay"), createShippingAddressElement: () => el("adresas"), createPaymentElement: o => { const r = o && o.layout && o.layout.radios; if (r !== undefined && !["always", "never", "auto", "if_multiple"].includes(r)) throw new Error("IntegrationError: options.layout.radios"); return el("kortelė"); }, createTaxIdElement: () => el("PVM kodas"), on() {},
    loadActions: async () => ({ type: "success", actions: { getSession: () => ({ total: { total: { minorUnitsAmount: 12345 }, shippingRate: { minorUnitsAmount: 0 } } }),
      updateIndividualName: async n => { S.name = n; return { type: "success" }; },
      confirm: async x => { S.confirms.push(x); return { type: "error", error: { message: "Kortelė atmesta (bandymas)" } }; } } })
  }; } };
};`;
async function newPage(site, viewport, catalog) {
  const ctx = await browser.newContext({ viewport, hasTouch: viewport.width < 800 });
  const page = await ctx.newPage();
  const sb = mockSupabase({ url: SB_URL, catalog });
  page.on("pageerror", e => errors.push(`${viewport.width} ${page.url()}: ${e.message}`));
  await page.route(`${SB_URL}/**`, sb.handle);
  await page.route(/plausible\.io|omniva\.ee/, r => r.abort());
  await page.route(/js\.stripe\.com/, r => r.fulfill({ contentType: "application/javascript", body: STRIPE_STUB }));
  return { page, sb };
}
const shot = async (page, name) => shots && page.screenshot({ path: path.join(shotDir, `${name}.png`), fullPage: false });
// Atidaro ir palaukia, kol programėlė parsisiunčia šviežią katalogą (kad jis nepersipieštų testo viduryje)
const open = async (pg, url) => {
  await pg.goto(url);
  await pg.waitForLoadState("networkidle").catch(() => {});
};
const view = page => page.locator(".view.active").getAttribute("data-view");
const cartBadge = page => page.locator('#cartBtn [data-badge="cart"]').textContent();

async function run(viewport) {
  const mobile = viewport.width < 800;
  const tag = mobile ? "tel" : "pc";
  console.log(`\n- ${mobile ? "telefonas" : "kompiuteris"} ${viewport.width}×${viewport.height} -`);
  const { page, sb } = await newPage(siteA, viewport, shopCat);

  // Pradžia
  await open(page, A);
  await page.waitForSelector("#homeTiles a");
  const tileHrefs = await page.locator("#homeTiles .tile").evaluateAll(a => a.map(x => x.getAttribute("href")));
  check(tileHrefs.join() === "kvepalai,difuzoriai,zvakes,elektriniai-difuzoriai", `pradžia: kategorijos - su prekėmis (aliejų dar nėra - nerodoma): ${tileHrefs.join(", ")}`);
  check(
    await page.evaluate(() => {
      const t = [...document.querySelectorAll("#homeTiles .tile")];
      const arts = t.map(x => Math.round(x.querySelector(".tileArt").getBoundingClientRect().top - x.getBoundingClientRect().top));
      return t.every(x => x.querySelector(".tileName").scrollWidth <= x.querySelector(".tileName").clientWidth + 1) && new Set(arts).size === 1;
    }),
    "pradžia: ilgi kategorijų pavadinimai telpa, nuotraukos - vienoje linijoje"
  );
  check((await page.locator("#homeHero h1.heroTitle").textContent()).length > 2 && !(await page.locator("#homeMarquee, .marquee").count()), "pradžia: kolekcijos paveikslas, be bėgančios juostos");
  check(
    (await page.locator("#homeRails .band").allTextContents()).slice(0, 4).join("|").toLowerCase() === "kvapnios naujienos|populiariausi moterims|populiariausi vyrams|unisex kvapai" &&
      !(await page.locator("#homeRails .band").allTextContents()).some(t => /mėginukai/i.test(t)),
    "pradžia: naujienos → moterims → vyrams → unisex, be mėginukų karuselės"
  );
  check(
    await page.evaluate(() => {
      const hero = document.querySelector("#homeHero");
      const tiles = document.querySelector("#homeTiles").closest(".hsec");
      const rails = document.querySelector("#homeRails");
      // v71: tarp nuotraukos ir plytelių - tik vertės eilutė (#homeUsp, augimo įrankis)
      const next = hero.nextElementSibling.id === "homeUsp" ? hero.nextElementSibling.nextElementSibling : hero.nextElementSibling;
      return next === tiles && tiles.nextElementSibling === rails && !tiles.querySelector(".band, .bandSub");
    }),
    "pradžia (v45): kategorijų plytelės - iškart po nuotrauka, virš prekių skyrių, be juostos"
  );
  check(
    await page.evaluate(() => {
      const sec = document.querySelector("#homeTilesSec");
      const first = document.querySelector("#homeRails > .hsec");
      const gap = first.getBoundingClientRect().top - sec.getBoundingClientRect().bottom;
      const name = sec.querySelector(".tile .tileName").getBoundingClientRect();
      const art = sec.querySelector(".tile .tileArt").getBoundingClientRect();
      return name.top >= art.top + art.height * 0.5 && name.bottom <= art.bottom + 1 && Math.abs(gap) < 1;
    }),
    "pradžia (v45/v56): pirmas prekių skyrius iškart po kategorijomis; pavadinimas - ant nuotraukos apačioje"
  );
  if (mobile && viewport.width < 700) {
    const tl = await page.evaluate(() => {
      const t = [...document.querySelectorAll("#homeTiles .tile")].map(x => x.getBoundingClientRect());
      const a = document.querySelector("#homeTiles .tileArt").getBoundingClientRect();
      return { full: t.filter(r => r.left >= 0 && r.right <= innerWidth + 0.5).length, ratio: a.height / a.width };
    });
    check(tl.full === 1 && Math.abs(tl.ratio - 1.25) < 0.02, `pradžia telefone (v32e/v56): didelė kategorijos kortelė (+ kitos dalis), nuotrauka 4:5 (${tl.full}, ${tl.ratio.toFixed(2)})`);
  }
  check((await page.locator("#homeRails .band").count()) >= 4, "pradžia: skyriai juostose (naujienos, moterims, vyrams, unisex)");
  if (viewport.width < 700) {
    const one = await page.evaluate(() =>
      [...document.querySelectorAll("#homeRails .bandLine")].filter(e => e.offsetParent).every(e => e.getBoundingClientRect().height < parseFloat(getComputedStyle(e).lineHeight) * 1.5)
    );
    check(one, "v56: skyrių paantraštės telefone - vienoje eilutėje");
  }
  const noteOk = await page.evaluate(async () => {
    const el = document.querySelector("#topNoteTxt");
    const bar = document.querySelector("#topNote");
    if (getComputedStyle(bar).display === "none") return true;
    const h = bar.getBoundingClientRect().height;
    for (let i = 0; i < 6; i++) {
      if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1 || bar.getBoundingClientRect().height !== h) return false;
      document.querySelector('[data-note-step="1"]').click();
      await new Promise(r => setTimeout(r, 30));
    }
    return true;
  });
  check(noteOk, "informacinė juosta: kiekviena žinutė telpa (iki 2 eilučių), aukštis nesikeičia");
  const note1 = await page.locator("#topNoteTxt").textContent();
  await page.click('[data-note-step="1"]');
  check((await page.locator("#topNoteTxt").textContent()) !== note1, "informacinė juosta: rodyklės keičia žinutę");
  const slideHrefs = await page.locator("#homeHero .slide").evaluateAll(a => a.map(x => x.getAttribute("href")));
  check(slideHrefs.length === 4 && slideHrefs.includes("meginukai") && slideHrefs.includes("rinkinys"), "pradžia: skaidrės (kolekcija, teiginiai, mėginukai, rinkinys)");
  check((await page.locator("#homeHero .heroClaims li").count()) >= 3, "skaidrė su teiginiais ir auksinėmis linijomis");
  check(
    (await page.locator("#homeTiles .tile .tileName").first().evaluate(e => [Number(getComputedStyle(e).fontWeight) >= 600, getComputedStyle(e).textTransform, e.offsetHeight > 0].join())) === "true,uppercase,true",
    "plytelės: vientisa kortelė - pavadinimas virš paveikslo (didžiosiomis, pusjuodis)"
  );
  check((await page.locator("#homeHero h1").count()) === 1, "pradžia: vienas h1");
  // v7: skaidrės ir kategorijos - scenos su Vaidore buteliukais be fono, kiekviena skaidrė - vienas veiksmas
  const heroInfo = await page.evaluate(() =>
    [...document.querySelectorAll("#homeHero .slide")].map(s => ({
      stage: !!s.querySelector(".stage"),
      bottles: [...s.querySelectorAll(".stage img")].map(i => i.getAttribute("src")),
      ctas: s.querySelectorAll(".heroCta").length
    }))
  );
  check(heroInfo.every(x => x.stage && x.bottles.length >= 2 && x.ctas === 1), "skaidrės: kiekviena - scena su buteliukais ir vienu veiksmu");
  check(heroInfo.flatMap(x => x.bottles).every(src => /^img\/(kvapai\/[a-z0-9-]+-1|meginukas)\.webp$/.test(src)), "skaidrės: tik buteliukai be fono (-1.webp) ir mėginukai");
  const firstLoaded = await until(() => page.evaluate(() => [...document.querySelectorAll("#homeHero .slide:first-child .stage img")].every(i => i.complete && i.naturalWidth > 0)));
  check(firstLoaded, "skaidrės: pirmos skaidrės buteliukai įsikėlė");
  check(
    await page.evaluate(() => [...document.querySelectorAll("#homeTiles .tile")].every(t => t.querySelector(".tileArt img"))),
    "kategorijos: kiekviena plytelė - su paveikslu (įkelta nuotrauka arba pirmos prekės nuotrauka)"
  );
  const heroBox = await page.locator("#homeHero").boundingBox();
  await page.locator("#homeHero .heroRail").evaluate(r => r.scrollTo({ left: r.clientWidth }));
  await page.waitForTimeout(400);
  const heroBox2 = await page.locator("#homeHero").boundingBox();
  check(Math.abs(heroBox.height - heroBox2.height) < 1, "skaidrės: aukštis nesikeičia keičiantis skaidrėms");
  const cls = await page.evaluate(
    () =>
      new Promise(res => {
        let v = 0;
        new PerformanceObserver(l => l.getEntries().forEach(e => !e.hadRecentInput && (v += e.value))).observe({ type: "layout-shift", buffered: true });
        setTimeout(() => res(v), 300);
      })
  );
  check(cls < 0.05, `pradžia: CLS ${cls.toFixed(3)} < 0,05`);
  // v7: spalvos - juoda vietoje mėlynos, krepšelio skaičiukas raudonas, VAIDORE - etiketės šriftu (SVG)
  check((await page.locator(".hdr .logo svg.wordmark").count()) === 1, "logotipas: VAIDORE kontūrai (etiketės šriftas)");
  const blue = await page.evaluate(() =>
    [...document.querySelectorAll("body *")].filter(el => {
      const c = getComputedStyle(el);
      return [c.backgroundColor, c.color, c.borderTopColor].some(v => /rgba?\(\s*(40, 76, 162|53, 97, 196|28, 47, 94|59, 103, 204)\b/.test(v));
    }).length
  );
  check(blue === 0, `mėlynos spalvos nebėra (${blue})`);
  check(await page.locator("#homeReviews").isHidden(), "be tikrų atsiliepimų - atsiliepimų sekcijos nėra");
  check((await page.locator("#homeRails .card").count()) > 8, "pradžia: karuselės su kvapais");
  if (!mobile) {
    const nav = page.locator("#homeRails .railNav:not([hidden])").first();
    const wrap = page.locator("#homeRails .railWrap:has(.railNav:not([hidden]))").first();
    const before = await nav.locator(".railPage").textContent();
    // v37c: kompiuteryje rodyklės - tuščiame krašte šalia eilės (1440 px - neuždengia kortelių), kortelių dydžiai
    // nekeisti (matosi kitos kortelės dalis), pradžioje kairė išjungta; apačioje - tik „1/N“
    const eg = await wrap.evaluate(w => {
      const r = w.querySelector(".rail").getBoundingClientRect();
      const [pv, nx] = [w.querySelector(".edgePrev"), w.querySelector(".edgeNext")];
      const peek = [...w.querySelector(".rail").children].filter(c => { const x = c.getBoundingClientRect(); return x.left < r.right - 1 && x.right > r.right + 1; }).length;
      return { prevOff: pv.disabled, next: !nx.disabled && getComputedStyle(nx).display !== "none", outside: pv.getBoundingClientRect().right <= r.left && nx.getBoundingClientRect().left >= r.right && pv.getBoundingClientRect().left >= 0 && nx.getBoundingClientRect().right <= document.documentElement.clientWidth, peek };
    });
    check(eg.prevOff && eg.next && eg.outside && eg.peek === 1 && (await nav.locator(".railBtn").first().isHidden()), `karuselė kompiuteryje: rodyklės krašte šalia eilės, kortelių dydžiai nekeisti, kairė pradžioje išjungta, apačioje - „1/N“ (${JSON.stringify(eg)})`);
    check((await wrap.locator(".edgeNext").getAttribute("aria-label")) === "Pirmyn", "karuselė: rodyklės aria-label");
    await wrap.locator(".edgeNext").focus();
    await page.keyboard.press("Enter");
    check(await until(async () => (await nav.locator(".railPage").textContent()) !== before), `karuselė: rodyklė „pirmyn“ klaviatūra (${before} → kitas puslapis)`);
    check(await until(async () => wrap.locator(".edgePrev").isEnabled()), "karuselė: nuslinkus - rodyklė kairėje veikia");
    await wrap.locator(".rail").evaluate(r => r.scrollTo({ left: 0, behavior: "auto" }));
  } else {
    check((await page.locator("#homeRails .edgeBtn").first().isHidden()) && (await page.locator("#homeRails .edgeBtn").count()) > 0, "telefone: šoninių rodyklių nėra - slenkama pirštu");
  }
  check((await page.locator("#homeRails .card [data-fav]").count()) === 0, "pradžia: karuselių kortelėse širdelių nėra");
  // v31f: pavadinimas - juodoje juostoje, po ja paantraštė ir „Peržiūrėti viską“ (kiekviename skyriuje)
  const heads = await page.locator("#homeRails .hsec").evaluateAll(a =>
    a.map(s => [!!s.querySelector(".bandBox .band"), !!s.querySelector(".bandSub .bandLine"), !!s.querySelector(".bandSub .bandMore[href]"), getComputedStyle(s.querySelector(".bandSub")).backgroundColor !== getComputedStyle(s.querySelector(".band")).backgroundColor])
  );
  check(heads.length && heads.every(h => h.every(Boolean)), "pradžia: kiekviename skyriuje - juosta, paantraštė baltame fone ir „Peržiūrėti viską“");
  check((await page.locator("#homeRails .bandMore span").first().evaluate(el => getComputedStyle(el, "::after").animationName)).startsWith("bandSweep"), "pradžia: „Peržiūrėti viską“ - judantis pabraukimas (transform, v51c; v56 - bandSweep / bandSweepB)");
  // v32c: nuotrauka → pavadinimas → originalas → kaina, vardas nekartojamas
  const top = await page.locator("#homeRails .rail .card").first().evaluate(c => [c.firstElementChild.classList.contains("art"), c.querySelectorAll(".cardName").length, c.querySelector(".cardHead").getBoundingClientRect().top >= c.querySelector(".art").getBoundingClientRect().bottom]);
  check(top[0] && top[1] === 1 && top[2], `pradžia: pavadinimas po nuotrauka (${top.join(", ")})`);
  const ri = await page.locator("#homeRails .rail .inspTxt").first().evaluate(el => [getComputedStyle(el.querySelector(".inspBrand")).display, parseFloat(getComputedStyle(el).fontSize)]);
  check(ri[0] === "inline" && ri[1] >= 16, `pradžia: originalas vienoje eilutėje, stambiau (${ri.join(", ")})`);
  // v32c: originalas - po pavadinimu, po nuotrauka, virš kainos; kaina - ryški; be viršutinės linijos; kortelės lygios
  const v32 = await page.locator("#homeRails .rail").first().evaluate(r => {
    const cards = [...r.children].slice(0, 3);
    const c = cards[0];
    const head = c.querySelector(".cardHead"), insp = head.querySelector(".cardInsp"), art = c.querySelector(".art");
    const price = c.querySelector(".cardPrice .money:not(s)");
    const sub = r.closest(".hsec").querySelector(".bandSub");
    const top = sel => new Set(cards.map(x => Math.round(x.querySelector(sel).getBoundingClientRect().top))).size;
    return {
      insp: !!insp && insp.getBoundingClientRect().top >= art.getBoundingClientRect().bottom && insp.getBoundingClientRect().bottom <= c.querySelector(".cardPrice").getBoundingClientRect().top && !c.querySelector(".cardTxt .cardInsp"),
      price: Number(getComputedStyle(price).fontWeight) >= 600 && parseFloat(getComputedStyle(price).fontSize) >= 20,
      lines: getComputedStyle(sub).borderTopWidth === "0px" && getComputedStyle(sub).borderBottomWidth === "1px",
      fonts: parseFloat(getComputedStyle(c.querySelector(".cardName")).fontSize) >= 23 && parseFloat(getComputedStyle(head.querySelector(".inspTxt")).fontSize) >= 19 && parseFloat(getComputedStyle(price).fontSize) >= 24 && parseFloat(getComputedStyle(sub.querySelector(".bandLine")).fontSize) >= 17 && parseFloat(getComputedStyle(sub.querySelector(".bandMore")).fontSize) >= 18 && parseFloat(getComputedStyle(r.closest(".hsec").querySelector(".band")).fontSize) >= 22,
      gap: Math.round(sub.getBoundingClientRect().top - r.closest(".hsec").querySelector(".band").getBoundingClientRect().bottom),
      even: top(".art") === 1 && top(".cardName") === 1 && top(".cardPrice") === 1
    };
  });
  check(v32.insp && v32.price && v32.lines && v32.fonts && v32.gap === 0 && v32.even, `pradžia (v32c): po nuotrauka - pavadinimas, originalas, kaina; ryški kaina, be viršutinės linijos (apatinė lieka), stambūs šriftai, kortelės lygios (${JSON.stringify(v32)})`);
  if (mobile && viewport.width < 700) {
    // v21b: didelė kortelė (kaip parfumada.lt) ir kitos dalis dešinėje; rodyklės ir „1/N“
    const rail = page.locator("#homeRails .rail").first();
    const g = await rail.evaluate(r => {
      const rs = [...r.children].map(c => c.getBoundingClientRect());
      const full = rs.filter(x => x.left >= -0.5 && x.right <= innerWidth + 0.5).length;
      const part = rs.filter(x => x.left < innerWidth - 1 && x.right > innerWidth + 1).length;
      return { full, part, nav: getComputedStyle(r.closest(".railWrap").querySelector(".railNav")).display };
    });
    const cw = await rail.evaluate(r => r.children[0].getBoundingClientRect().width / innerWidth);
    check(g.full === 1 && g.part === 1 && g.nav !== "none" && cw > 0.7, `pradžios karuselė telefone: didelė kortelė (${Math.round(cw * 100)} %) ir kitos dalis, rodyklės (${g.full}+${g.part})`);
    const tp = await page.evaluate(() => [...document.querySelectorAll("#homeTiles .tile")].filter(t => { const x = t.getBoundingClientRect(); return x.left < innerWidth - 1 && x.right > innerWidth + 1; }).length);
    check(tp === 1 || (await page.locator("#homeTiles .tile").count()) <= 1, "pradžia telefone: matosi kitos kategorijos dalis");
    await rail.evaluate(r => r.scrollTo({ left: 0, behavior: "auto" }));
  }
  await shot(page, `${tag}-pradzia`);

  // Meniu → katalogas
  if (mobile) {
    await page.click("#menuBtn");
    await page.waitForSelector("#drawerWrap:not([hidden]) #drawer a[href='moterims']");
    check(
      (await page.locator("#drawer .mAcct").isVisible()) && (await page.locator("#drawer .mGroup").count()) >= 3 && (await page.locator("#drawer .mHead").allTextContents()).join("|").includes("Pagalba"),
      "☰ meniu - kaip iOS: paskyros kortelė, sugrupuoti sąrašai, „Pagalba“"
    );
    check((await page.locator("#drawer a.mRow[href='visos-prekes']").count()) === 1, "☰ meniu: „Visos prekės“ - pirmoje grupėje");
    await page.click("#drawer a[href='moterims']");
  } else {
    await page.click("#megaBtn");
    await page.click('#mega a[href="moterims"]');
  }
  await page.waitForURL(/\/moterims$/);
  check((await page.locator("#shopTitle").textContent()) === "Kvepalai moterims", "meniu → „Moterims“");
  // v20: unisex kvapai - ir „Moterims“, ir „Vyrams“
  const women = cat.products.filter(p => p.gender === "moterims" || p.gender === "unisex").length;
  check((await page.locator("#shopGrid .card").count()) === women, `moterims: ${women} kvapai (su unisex)`);
  const uni = cat.products.find(p => p.gender === "unisex");
  check((await page.locator(`#shopGrid .card a[href$="/${uni.id}"], #shopGrid .card a[href$="${uni.id}"]`).count()) >= 1, "unisex kvapas - tarp „Moterims“");
  await open(page, `${A}kvepalai`);
  await page.waitForSelector("#shopGrid .card");
  check((await page.locator("#shopCount").textContent()).includes(String(cat.products.length)), `katalogas: ${cat.products.length} kvapų`);
  // Originalas (v18): kortelėje vietoj natų - nuotrauka (arba raidė) ir pavadinimas; kortelių aukštis vienodas
  const insp = await page.evaluate(() => {
    const cards = [...document.querySelectorAll("#shopGrid .card")];
    const v = document.querySelector('#shopGrid .card:has(a[href="kvepalai/vanor"]) .insp');
    const tops = new Map();
    for (const c of cards) {
      const t = Math.round(c.getBoundingClientRect().top);
      tops.set(t, [...(tops.get(t) || []), Math.round(c.getBoundingClientRect().height)]);
    }
    return {
      notes: document.querySelectorAll("#shopGrid .cardNotes").length,
      blocks: document.querySelectorAll("#shopGrid .cardInsp .insp").length,
      img: !!v?.querySelector(".inspPh img[src*='safrane']"),
      brand: v?.querySelector(".inspBrand")?.textContent,
      name: v?.querySelector(".inspName")?.textContent,
      letters: document.querySelectorAll("#shopGrid .inspL").length,
      // v54: originalo buteliukas - be fono, rėmelio ir kampų
      frame: [...document.querySelectorAll("#shopGrid .inspPh")].every(e => {
        const cs = getComputedStyle(e);
        return cs.boxShadow === "none" && cs.backgroundColor === "rgba(0, 0, 0, 0)" && parseFloat(cs.borderTopLeftRadius) === 0;
      }),
      even: [...tops.values()].every(h => Math.max(...h) - Math.min(...h) <= 1),
      h: Math.round(v?.getBoundingClientRect().height || 0),
      over: document.documentElement.scrollWidth - innerWidth
    };
  });
  check(
    insp.notes === 0 && insp.blocks >= 8 && insp.img && insp.brand === "Tom Ford" && insp.name === "Tobacco Vanille" && insp.letters === 0 && insp.frame && insp.even && insp.h <= 46 && insp.over <= 0,
    `kortelės: vietoj natų - originalo blokelis (buteliukas be fono ir rėmelio / be nuotraukos - tik pavadinimas, „Tom Ford“ + „Tobacco Vanille“, ${insp.h} px), kortelės lygios`
  );
  check((await page.locator(`#shopGrid a[href*="${DIF.id}"]`).count()) === 0, "kvepalų puslapyje - tik kvepalai (be difuzoriaus)");
  // Difuzoriai: savas puslapis, be lyties / koncentracijos / mėginukų filtrų; prekės puslapis - be mėginuko ir „Kam skirti“
  await open(page, `${A}difuzoriai`);
  await page.waitForSelector("#shopGrid .card");
  check(
    (await page.locator("#shopTitle").textContent()) === "Difuzoriai" && (await page.locator("#shopGrid .card").count()) === 1 && (await page.locator(`#shopGrid a[href="difuzoriai/${DIF.id}"]`).count()) >= 1,
    "/difuzoriai - tik difuzoriai, nuoroda difuzoriai/<id>"
  );
  check(!(await page.locator("#shopFilters").textContent()).match(/Pagal lytį|Koncentracija|Mėginukai 2 ml/), "difuzorių filtruose - be lyties, koncentracijos ir mėginukų");
  await open(page, `${A}kvepalai/${DIF.id}`);
  await page.waitForSelector("#productRoot .sizeOpt");
  check(page.url().endsWith(`/difuzoriai/${DIF.id}`), "senas adresas kvepalai/<difuzorius> - pataisomas į difuzoriai/<id>");
  check(
    (await page.locator("#productRoot .sizeOpt").allTextContents()).join().replace(/\u00a0/g, " ") === "100 ml" &&
      !(await page.locator("#productRoot .acc summary").allTextContents()).includes("Kam skirti") &&
      (await page.title()).includes("Namų kvapų difuzorius"),
    "difuzoriaus puslapis: tik 100 ml (be mėginuko), be „Kam skirti“, be „Eau de Parfum“"
  );
  // v29: difuzoriaus su lazdelėmis turinys - natos (v30c - visos: viršutinės, širdies, bazinės), žingsniai, pastaba;
  // v48: be paantraštės ir „Kur pastatyti“
  check(
    (await page.locator("#productRoot .pdSub").count()) === 0 &&
      (await page.locator("#productRoot .pbNotes .pbT").textContent()) === "Kvapo natos" &&
      (await page.locator("#productRoot .pbNotes .ntPanel.on .nt").count()) >= 1 &&
      (await page.locator('#productRoot .pbDemo [data-demo][data-kind="difuzoriai"] .demoStep').count()) === 3 &&
      (await page.locator("#productRoot .pbDemo .pbT").textContent()) === "Kaip naudoti" &&
      (await page.locator("#productRoot .pbWhere").count()) === 0 &&
      (await page.locator("#productRoot .pdNotice").count()) === 1 &&
      (await page.locator("#productRoot .pbTraits, #productRoot .pdTry").count()) === 0,
    "difuzoriaus puslapis: natos, „Kaip naudoti“ (3), pastaba; be paantraštės, „Kur pastatyti“ ir kvepalų blokų (v48)"
  );
  // v30b: natos - tikros ingredientų nuotraukos (iškirptos iš Vaidore produktų nuotraukų), visos skirtingos
  const mainSrc = await page.locator("#productRoot .pbNotes .ntArt img").evaluateAll(a => a.map(i => i.getAttribute("src")));
  check(mainSrc.length >= 2 && new Set(mainSrc).size === mainSrc.length && mainSrc.every(x => x.startsWith("img/natos/")), "v30b: natos - su skirtingomis tikromis nuotraukomis");
  // v34e: interaktyvi pamoka - žingsnio paspaudimas keičia sceną ir paaiškinimą, be horizontalaus slinkimo
  await page.locator('#productRoot [data-demo-step="2"]').click();
  check(
    (await page.locator("#productRoot [data-demo]").getAttribute("data-step")) === "2" &&
      ((await page.locator("#productRoot .demoCap").textContent()) || "").length > 10 &&
      (await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)),
    "v34e: difuzoriaus pamoka - žingsnis 2, paaiškinimas, be horizontalaus slinkimo"
  );
  // v15: žvakė - svoris g ir savybės; elektrinis difuzorius - be talpos ir kvapo, savybės atskleistos
  // v27: „Visos prekės“ - visi tipai viename sąraše, filtras „Kategorija“ (?tipas=)
  await open(page, `${A}visos-prekes`);
  await page.waitForSelector("#shopGrid .card");
  const allN = shopCat.products.filter(p => p.visible !== false).length;
  check(
    (await page.locator("#shopTitle").textContent()) === "Visos prekės" && (await page.locator("#shopGrid .card").count()) === Math.min(allN, 24) && /prek/.test(await page.locator("#shopCount").textContent()),
    `„Visos prekės“: ${allN} prekės (kvepalai, difuzoriai, žvakės…)`
  );
  await open(page, `${A}visos-prekes?tipas=zvakes`);
  await page.waitForSelector("#shopGrid .card");
  check((await page.locator("#shopGrid .card").count()) === shopCat.products.filter(p => p.type === "zvakes").length, "„Visos prekės“: filtras „Kategorija“ - tik žvakės");
  await open(page, `${A}zvakes`);
  await page.waitForSelector("#shopGrid .card");
  check((await page.locator("#shopGrid .card .inspPh img").count()) >= 1, "originalo nuotrauka - ir žvakei be savos nuotraukos (iš to paties originalo kvepalų)");
  await open(page, `${A}zvakes/${CANDLE.id}`);
  await page.waitForSelector("#productRoot .sizeOpt");
  const accTitles = async () => (await page.locator("#productRoot .acc summary").allTextContents()).map(t => t.trim());
  check(
    (await page.locator("#productRoot .sizeOpt").allTextContents()).join().replace(/\u00a0/g, " ") === "180 g" &&
      (await page.locator("#productRoot .pdLabel").first().textContent()) === "Svoris" &&
      (await page.locator("#productRoot .pdSpecs, #productRoot .pdFit").count()) === 0 &&
      !(await accTitles()).includes("Savybės"),
    "žvakės puslapis: svoris 180 g, be savybių kortelių po aprašymu (v49)"
  );
  check(
    (await page.locator("#productRoot .pdSub").count()) === 0 &&
      (await page.locator("#productRoot .pdForms .pdLabel").textContent()).startsWith("Kiti gaminiai su ") &&
      (await page.locator("#productRoot .pdForms .setItem").count()) === 2 &&
      (await page.locator('#productRoot .pdForms a.setItemGo[href="kvepalai/vanor"]').count()) === 1 &&
      (await page.locator("#productRoot .pdForms .setThumb img, #productRoot .pdForms .setThumb svg").count()) === 2,
    "žvakės puslapis: be paantraštės (v48); „Kiti gaminiai su X aromatu“ - 2 prekės su nuotraukomis (v25)"
  );
  // v29b: žvakės turinys - pagrindinės natos (pirmiausia su tikromis nuotraukomis), priežiūros žingsniai, saugos pastaba, kvapo linija
  check(
    (await page.locator("#productRoot .pbNotes .nt").count()) >= 3 &&
      (await page.locator("#productRoot .pbNotes .nt .ntArt img").count()) >= 2 &&
      (await page.locator("#productRoot .pbDemo .pbT").textContent()) === "Pirmasis uždegimas ir priežiūra" &&
      (await page.locator('#productRoot .pbDemo [data-kind="zvakes"] .demoStep').count()) === 3 &&
      (await page.locator("#productRoot .pbWhere").count()) === 0 &&
      /be priežiūros/.test(await page.locator("#productRoot .pdNotice").textContent()) &&
      (await page.locator("#productRoot .pdMood, #productRoot .pdActs, #productRoot [data-share]").count()) === 0,
    "žvakės puslapis: natos su tikromis nuotraukomis, „Pirmasis uždegimas ir priežiūra“, saugos pastaba; be juodos kvapo linijos, mėgstamų ir dalinimosi (v48)"
  );
  // „+“ prie kitos formos - iškart į krepšelį (numatyta talpa)
  const cartBefore = await page.evaluate(() => JSON.parse(localStorage.getItem("vaidore_cart_v1") || "[]").length);
  await page.locator('#productRoot [data-form-add="vanor"]').click();
  check(
    await until(async () => (await page.evaluate(() => JSON.parse(localStorage.getItem("vaidore_cart_v1") || "[]").some(l => l.id === "vanor" && l.ml === 33))) && cartBefore >= 0),
    "„+“ prie kitos formos - į krepšelį (VANOR 33 ml)"
  );
  await page.evaluate(() => localStorage.setItem("vaidore_cart_v1", "[]"));
  await page.keyboard.press("Escape");
  await open(page, `${A}elektriniai-difuzoriai/${DEVICE.id}`);
  await page.waitForSelector("#productRoot [data-add]");
  check(
    (await page.locator("#productRoot .sizes").count()) === 0 &&
      !(await accTitles()).includes("Natos") &&
      (await page.locator("#productRoot .pdSpecs").count()) === 0 &&
      (await page.locator("#productRoot .pdText").textContent()).includes("Tylus") && (await page.locator("#productRoot .pdKey, #productRoot .pdText b").count()) === 0,
    "elektrinio difuzoriaus puslapis: be talpos ir natų, be savybių kortelių (v49)"
  );
  check(
    (await page.locator("#productRoot .pdSub, #productRoot .pbWhere").count()) === 0 &&
      (await page.locator("#productRoot .pbNotes, #productRoot .pdMood").count()) === 0 &&
      (await page.locator("#productRoot .pbDemo .pbT").textContent()) === "Kaip veikia" &&
      (await page.locator("#productRoot .pdNotice b").textContent()) === "Priežiūra.",
    "elektrinio difuzoriaus puslapis: „Kaip veikia“, priežiūra; be natų, kvapo linijos ir „Kur naudoti“ (v48)"
  );
  // Nuotrauka su fonu (JPEG) - be šešėlio (kitaip šonuose pilkos juostos), permatoma (WebP) - su šešėliu
  check((await page.locator("#productRoot .gal img").evaluate(el => el.classList.contains("flat") && getComputedStyle(el).filter)) === "none", "JPEG nuotrauka prekės puslapyje - be šešėlio (be juostų šonuose)");
  await open(page, `${A}elektriniai-difuzoriai`);
  await page.waitForSelector("#shopGrid .card");
  check((await page.locator("#shopGrid .art img.photo").first().evaluate(el => el.classList.contains("flat") && getComputedStyle(el).filter)) === "none", "JPEG nuotrauka kortelėje - be šešėlio");
  check(!(await page.locator("#shopFilters").textContent()).match(/Natos|Kvapo pobūdis|Sezonas|Pagal lytį/), "elektrinių difuzorių filtruose - be kvapo filtrų");
  // v19: „Kada tinka“ nebėra - seni ?proga= / ?laikas= / ?sezonas= adresai nieko nefiltruoja
  await open(page, `${A}kvepalai?proga=kasdien&laikas=vakaras&sezonas=vasara`);
  await page.waitForSelector("#shopGrid .card");
  const perfN = cat.products.filter(p => (p.type || "kvepalai") === "kvepalai").length;
  check(
    (await page.locator("#shopGrid .card").count()) === Math.min(perfN, 24) &&
      !/Proga|Paros laikas|Sezonas/.test(await page.locator("#shopFilters").textContent()) &&
      (await page.locator("#shopFilters").textContent()).includes("Įkvėpta"),
    "kvepalų filtrai: be „Proga“, „Paros laikas“, „Sezonas“; seni adresai nefiltruoja; yra „Įkvėpta“ (v74)"
  );
  await open(page, `${A}kvepalai`);
  await page.waitForSelector("#shopGrid .card");
  // Paieška (ir pagal natas, be diakritikų)
  const vanilla = cat.products.filter(p => fold([...p.notes.top, ...p.notes.heart, ...p.notes.base].join(" ")).includes("vanile")).length;
  await page.fill("#shopQ", "vanile");
  check(await until(async () => (await page.locator("#shopGrid .card").count()) === vanilla), `paieška „vanile“ (be diakritikų): ${vanilla}`);
  await page.fill("#shopQ", "");
  await until(async () => (await page.locator("#shopGrid .card").count()) === cat.products.length);
  // Filtrai
  const floral = cat.products.filter(p => p.family === "geliu").length;
  if (mobile) {
    await page.click("#shopFilterBtn");
    await page.locator("#sheetBody .fGroup summary", { hasText: "Kvapo pobūdis" }).click(); // grupės suskleistos (kaip parfumada.lt)
    await page.locator('#sheetBody [data-f="families"][value="geliu"], #sheetBody input[data-f][value="geliu"]').first().check();
    await page.click("[data-f-apply]");
  } else {
    await page.locator("#shopFilters .fGroup summary", { hasText: "Kvapo pobūdis" }).click();
    await page.locator('#shopFilters input[data-f][value="geliu"]').check();
    check(await page.locator("#shopFilters .fGroup", { hasText: "Kvapo pobūdis" }).evaluate(d => d.open), "filtrų grupė lieka atskleista perpiešus");
  }
  check(await until(async () => (await page.locator("#shopGrid .card").count()) === floral), `filtras „Gėlių“: ${floral}`);
  check(await until(() => new URL(page.url()).search.includes("geliu")), "filtras įrašomas į adresą (galima dalintis)");
  await open(page, `${A}kvepalai`);
  await page.waitForSelector("#shopGrid .card");
  const sortVals = await page.locator("#shopSort option").evaluateAll(o => o.map(x => x.value));
  const cheap = sortVals.find(v => /price|kaina|pig/i.test(v) && !/desc|brang/i.test(v));
  if (cheap) {
    if (mobile) {
      await page.click("#shopFilterBtn");
      await page.locator(`#sheetBody input[data-sort="${cheap}"]`).check();
      await page.click("[data-f-apply]");
    } else await page.selectOption("#shopSort", cheap);
    const minAll = Math.min(...cat.products.map(p => Math.min(...p.sizes.map(s => s.price))));
    check(await until(async () => money(await page.locator("#shopGrid .card .cardPrice").first().textContent()).includes(eur(minAll))), "rūšiavimas: pigiausi pirmi");
  }
  await shot(page, `${tag}-katalogas`);

  // Mėgstami
  await page.waitForSelector("#backdrop", { state: "hidden" });
  await page.evaluate(() => window.scrollTo(0, 0));
  check((await page.locator("#shopGrid .card [data-fav]").count()) === 0, "katalogo kortelėse širdelių nėra (v22)");
  const perfArt = await page.locator("#shopGrid .art.isPerf img.photo").first().evaluate(el => [getComputedStyle(el.parentElement).aspectRatio, getComputedStyle(el).transform, getComputedStyle(el).transformOrigin.split(" ")[1]].join("|")).catch(() => "nėra");
  check(perfArt === "nėra" || /^0\.8|^4 \/ 5/.test(perfArt.split("|")[0]) && perfArt.includes("1.06") && perfArt.endsWith("|0px"), `katalogas: kvepalų nuotrauka - to paties dydžio, kamštelis nenukerpamas (${perfArt})`);

  // Kvapo puslapis
  const vanor = cat.products.find(p => p.id === "vanor");
  await open(page, `${A}kvepalai/vanor`);
  await page.waitForSelector("#productRoot h1");
  check((await page.locator("#productRoot h1").textContent()).includes("Vanor"), "kvapo puslapis: pavadinimas");
  // v49: pavadinimas → originalas → nuotrauka → kaina → aprašymas → talpa ir kiekis, „Į krepšelį“ (v72d - .pdPick) → kitos formos
  const ord = await page.evaluate(() =>
    [".pdH1", ".pdInsp", ...(innerWidth < 700 ? [".pdGal"] : []), ".pdPrice", ".pdDesc", ".pdPick", ".pdForms"].map(c => document.querySelector(`#productRoot ${c}`)?.getBoundingClientRect().top ?? NaN)
  );
  check(ord.every((y, i) => !i || y > ord[i - 1]), `prekės puslapis (v49): pavadinimas → originalas → nuotrauka → kaina → aprašymas → talpa ir kiekis → „Į krepšelį“ → kitos formos (${ord.map(Math.round).join(" < ")})`);
  // v72d: talpa kairėje, kiekis dešinėje - vienoje eilutėje (lygiomis dalimis), „Į krepšelį“ - po jais
  const qr = await page.evaluate(() => {
    const r = s => document.querySelector(`#productRoot .pdPick ${s}`)?.getBoundingClientRect();
    const z = r(".pdOptSize .sizes"), q = r(".pdOptQty .qty"), b = r(".pdBuy");
    return !!(z && q && b) && Math.abs(z.top - q.top) < 2 && Math.abs(z.height - q.height) < 2 && q.left > z.right && b.top >= Math.max(z.bottom, q.bottom);
  });
  check(qr, "v72d: talpa kairėje, kiekis dešinėje - vienoje eilutėje, „Į krepšelį“ po jais");
  {
    const pool = shopCat.products.filter(p => p.id !== "vanor" && p.visible !== false && (p.stock == null || p.stock > 0));
    const sim = await page.locator("#productRoot .pdSimilar .rail > .card").evaluateAll(a => a.map(c => c.querySelector("a.cardLink")?.getAttribute("href") || ""));
    check(
      sim.length === Math.min(24, pool.length) && new Set(sim.map(h => h.split("/")[0])).size >= Math.min(2, new Set(pool.map(p => p.type || "kvepalai")).size) && !sim.some(h => h.endsWith("/vanor")),
      `v48: „Jums gali patikti“ - ${sim.length} atsitiktinės įvairių kategorijų prekės`
    );
  }
  check(
    (await page.locator("#productRoot .pdSub, #productRoot .pdActs, #productRoot .pdMood, #productRoot .pbWhere, #productRoot .pdText b").count()) === 0 &&
      (await page.locator("#productRoot .pdH1").evaluate(h => getComputedStyle(h, "::before").content === "none" && getComputedStyle(h, "::after").content === "none")),
    "v48: be linijų prie pavadinimo, paantraštės, mėgstamų / dalintis, juodos kvapo linijos, „Kur …“ ir paryškinimų aprašyme"
  );
  const eta = await page.locator("#productRoot .pdBuy [data-add] .addEta").textContent();
  check(/^Pristatysime per \d+(-\d+)?\s?d\.\s?d\.$/.test(eta.replace(/\u00a0/g, " ").replace(/\u2060/g, "")) && (await page.locator("#productRoot .pdBuy [data-add] .liveDot").count()) === 1 && (await page.locator("#productRoot .pdShip").count()) === 0, `„Įdėti į krepšelį“ - su pristatymo laiku (${eta}), be teksto po mygtuku (v25)`);
  const fl = await page.locator("#productRoot .pdForms .pdLabel").textContent().catch(() => "");
  check(fl === "Šis kvapas jūsų namams", `kvepalų puslapyje - „Šis kvapas jūsų namams“ (${fl})`);
  // Mėgstamų širdelės prekės puslapyje nebėra (v48) - mėgstamų puslapio testui įrašoma tiesiogiai
  await page.evaluate(() => localStorage.setItem("vaidore_fav_v1", JSON.stringify(["vanor"])));
  check(
    await page.evaluate(() => {
      const ins = document.querySelector("#productRoot .pdInsp");
      const r = ins.getBoundingClientRect(), h = document.querySelector("#productRoot .pdH1").getBoundingClientRect(), g = document.querySelector("#productRoot .pdGal").getBoundingClientRect();
      const mid = Math.abs(r.left + r.width / 2 - (h.left + h.width / 2)) < 4;
      return (
        !!ins.querySelector(".insp-pd .inspPh img") &&
        ins.querySelector(".inspBrand").textContent === "Tom Ford" &&
        getComputedStyle(ins.querySelector(".inspBrand")).display === "inline" &&
        r.height <= 56 &&
        r.top - h.bottom >= 4 && r.top - h.bottom <= 20 &&
        (innerWidth >= 700 || (mid && r.bottom <= g.top))
      );
    }),
    "v48: originalas - po pavadinimu (arti), virš nuotraukos, telefone centre, viena eilutė"
  );
  check(
    (await page.locator("#productRoot .sizeOpt").allTextContents()).join().replace(/\u00a0/g, " ") === "33 ml,100 ml,2 ml mėginukas",
    "kvapo puslapis: talpos - tik 33 ml, 100 ml ir 2 ml mėginukas"
  );
  const accs = (await page.locator("#productRoot .acc summary").allTextContents()).map(t => t.trim());
  check(
    !accs.some(t => /Savybės|Panaudojimo/.test(t)) && accs[0] === "Kam skirti" && !accs.includes("Natos") && (await page.locator("#productRoot .pdStory .pdAccs .acc").count()) === accs.length,
    `kvapo puslapis: išskleidžiamos dalys - turinio pabaigoje, natos - bloke, ne dalyje (${accs.join(", ")})`
  );
  const who = await page.locator("#productRoot .acc").first().locator("li").allTextContents();
  check(who.length === 2 && !/Tiks|tinka|dienai|vakarui|kasdien|darbui|pavasar|vasar|rudeni|žiem|metų laik|Proga/i.test(who.join()), `„Kam skirti“ - tik lytis ir šeima, be „kada tinka“ (${who.join(" · ")})`);
  // v48: aprašymas - paprastas tekstas, prasideda pavadinimu (v51b: pavadinimas paryškintas); turinio blokai pagal kategoriją
  check((await page.locator("#productRoot .pdDesc").first().textContent()).startsWith(vanor.name) && (await page.locator("#productRoot .pdDesc strong").allTextContents()).join("|") === vanor.name, "aprašymas: prasideda paryškintu pavadinimu (v51b)");
  check(
    (await page.locator("#productRoot .pbNotes .pbT").textContent()) === "Kvapo natos" &&
      (await page.locator("#productRoot .pbTraits .trBar").first().locator("i.on").count()) === vanor.longevity &&
      (await page.locator("#productRoot .pbWhere").count()) === 0 &&
      (await page.locator("#productRoot .pdNotice").count()) === 1 &&
      (await page.evaluate(() => {
        const y = s => document.querySelector(`#productRoot ${s}`)?.getBoundingClientRect().top ?? -1;
        return y(".pdStory") > document.querySelector("#productRoot .pdBuy").getBoundingClientRect().bottom && y(".pbNotes") < y(".pdLegal") && y(".pdLegal") < y(".pdNotice");
      })),
    "kvapo puslapis: po pirkimu - natos, charakteris, teisinė pastaba, pastaba (v48)"
  );
  const seg = page.locator("#productRoot .ntSeg");
  const onNotes = () => page.locator("#productRoot .ntPanel.on .nt b").allTextContents();
  check((await seg.locator("[role=tab]").allTextContents()).join() === "Viršutinės,Širdies,Bazinės" && (await onNotes()).join() === vanor.notes.top.join(), "natos: segmentai Viršutinės · Širdies · Bazinės, pradžioje - viršutinės");
  const panelsH = () => page.locator("#productRoot .ntPanels").evaluate(el => el.getBoundingClientRect().height);
  const h0 = await panelsH();
  await seg.locator("[role=tab]").nth(1).click();
  check(
    (await until(async () => (await onNotes()).join() === vanor.notes.heart.join())) && (await seg.locator('[aria-selected="true"]').textContent()) === "Širdies" && Math.abs((await panelsH()) - h0) < 1,
    "natos: „Širdies“ - širdies natos, bloko aukštis nesikeičia (niekas nešokinėja)"
  );
  await page.keyboard.press("ArrowRight");
  check((await seg.locator('[aria-selected="true"]').textContent()) === "Bazinės" && (await onNotes()).join() === vanor.notes.base.join(), "natos: klaviatūra (→) - „Bazinės“");
  check(
    (await page.locator("#productRoot .ntPanel.on .nt:has-text('Mediena') .ntArt img").getAttribute("src")) === "img/natos/medienos-natos.webp" &&
      (await page.locator("#productRoot .ntPanel.on .nt:has-text('Džiovinti vaisiai') .ntArt img").getAttribute("src")) === "img/natos/dziovinti-vaisiai.webp" &&
      (await page.locator("#productRoot .ntPanel .nt:has-text('Imbieras') .ntArt img").getAttribute("src")) === "img/natos/imbieras.webp" &&
      (await page.locator("#productRoot .ntPanel .nt:has-text('Tabako žiedai') .ntArt img").getAttribute("src")) === "img/natos/tabako-ziedai.webp",
    "natos: ingredientų nuotraukos iš numatytosios bibliotekos (v30b, v31e)"
  );
  await page.locator("#productRoot [data-try-sample]").click();
  check(
    (await until(async () => (await page.locator(`#productRoot .sizeOpt[data-ml="2"]`).getAttribute("aria-checked")) === "true")) &&
      money(await page.locator("#productRoot .pdPrice [data-buy-price]").textContent()) === eur(vanor.sample),
    "mėginuko kortelė → pasirinktas 2 ml mėginukas, kaina atnaujinta (v29)"
  );
  if (viewport.width >= 1024) {
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(300);
    const geo = await page.evaluate(() => {
      const r = s => document.querySelector(s).getBoundingClientRect();
      return { gal: r("#productRoot .pdGal"), h1: r("#productRoot .pdH1"), buy: r("#productRoot [data-buy-anchor]"), desc: r("#productRoot .pdDesc"), bar: document.querySelector("#buyBar").classList.contains("show") };
    });
    check(geo.h1.left > geo.gal.right && geo.desc.top < geo.buy.top && geo.desc.left > geo.gal.right && !geo.bar, `kompiuteryje - pavadinimas, aprašymas ir „Į krepšelį“ dešinėje šalia nuotraukos (v48; mygtukas ${Math.round(geo.buy.bottom)} px)`);
    await page.evaluate(() => window.scrollTo(0, 1100));
    await page.waitForTimeout(400);
    const bar = await page.evaluate(() => {
      const b = document.querySelector("#buyBar");
      return { show: b.classList.contains("show"), thumb: !!b.querySelector(".bbThumb img, .bbThumb svg"), qty: getComputedStyle(b.querySelector(".bbQty")).display !== "none" };
    });
    check(bar.show && bar.thumb && bar.qty, "kompiuteryje - nuslinkus žemiau „Į krepšelį“ - prilipusi pirkimo juosta su nuotrauka ir kiekiu");
    await page.evaluate(() => window.scrollTo(0, 0));
  }
  const s30 = vanor.sizes[0];
  await page.click(`#productRoot .sizeOpt[data-ml="${s30.ml}"]`);
  check(money(await page.locator("#buyBar [data-buy-price]").textContent()) === eur(s30.price), `tūris ${s30.ml} ml - kaina ${s30.price} €`);
  await page.locator("#productRoot [data-add]").first().click();
  await page.waitForSelector("#miniWrap:not([hidden])");
  check((await cartBadge(page)) === "1", "„Į krepšelį“ → mini krepšelis, skaičiukas 1");
  check(
    (await page.locator('#cartBtn [data-badge="cart"]').evaluate(b => getComputedStyle(b).backgroundColor)) === "rgb(209, 16, 43)",
    "krepšelio skaičiukas - raudonas"
  );
  await shot(page, `${tag}-mini`);
  await page.locator("#mini [data-sheet-close]").first().click();
  await page.waitForTimeout(350);
  await page.click('#productRoot .sizeOpt[data-ml="2"]');
  check(money(await page.locator("#buyBar [data-buy-price]").textContent()) === eur(vanor.sample), "mėginukas 2 ml - kaina");
  await page.click('#productRoot .pdPick [data-qty-step="1"]');
  check((await page.locator("#productRoot .pdPick [data-qty]").textContent()) === "2", "kiekis kvapo puslapyje: 2");
  await page.locator("#productRoot [data-add]").first().click();
  await page.waitForSelector("#miniWrap:not([hidden])");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(350);
  check((await cartBadge(page)) === "3", "2 mėginukai pridėti (3)");
  check((await page.locator("#productRoot .pdPick [data-qty]").textContent()) === "1", "kiekis po įdėjimo - vėl 1");
  check(
    (await page.locator("#productRoot .acc").count()) === (vanor.ingredients ? 3 : 2) && (await page.locator("#productRoot .acc[open]").count()) === 0,
    "kvapo puslapis: išskleidžiamos dalys - Kam skirti, (Ingredientai), Pristatymas"
  );

  // Atradimų rinkinys
  await open(page, `${A}rinkinys`);
  await page.waitForSelector("#sheetBody [data-pick]");
  const D = cat.settings.discovery;
  const picks = page.locator("#sheetBody [data-pick]");
  for (let i = 0; i < D.count; i++) await picks.nth(i).click();
  check(await page.locator("#sheetBody [data-disc-add]").isEnabled(), `rinkinys: pasirinkta ${D.count}`);
  await page.click("#sheetBody [data-disc-add]");
  check(await until(async () => (await cartBadge(page)) === "4"), "rinkinys krepšelyje (4)");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(350);

  // Rask savo kvapą
  await open(page, `${A}testas`);
  await page.waitForSelector("#quizRoot [data-qz]");
  await page.click('#quizRoot [data-qz="any"]');
  await page.click('#quizRoot [data-qz="geliu"]');
  await page.click("#quizRoot [data-qz-next]");
  await page.click('#quizRoot [data-qz="3"]');
  await page.waitForSelector("#quizRoot .qzCard");
  check((await page.locator("#quizRoot .qzCard").count()) === 3, "„Rask savo kvapą“: 3 pasiūlymai su „Kodėl tinka“");
  await shot(page, `${tag}-testas`);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(350);

  // Krepšelis
  await open(page, `${A}krepselis`);
  await page.waitForSelector("#cartRoot [data-line]");
  check((await page.locator("#cartRoot [data-line]").count()) === 3, "krepšelis: 3 eilutės");
  const first = page.locator("#cartRoot [data-line]").first();
  await first.locator('[data-step="1"]').click();
  check(await until(async () => (await first.locator("output").textContent()) === "2"), "kiekis +1");
  await first.locator('[data-step="-1"]').click();
  await until(async () => (await first.locator("output").textContent()) === "1");
  await page.locator("#cartRoot [data-line]").first().locator('[data-step="-1"]').click();
  check(await until(async () => (await page.locator("#cartRoot [data-line]").count()) === 2), "kiekis 0 - eilutė pašalinta");
  await page.locator(".toast button", { hasText: "Atšaukti" }).click();
  check(await until(async () => (await page.locator("#cartRoot [data-line]").count()) === 3), "„Atšaukti“ - eilutė grąžinta");
  // Pristatymas: paštomatas (v42c-v42j: šalis → atsiėmimo punktas → vežėjas → sąrašas krepšelyje)
  if (await page.locator('#cartRoot [data-ship-kind="locker"]').count()) await page.click('#cartRoot [data-ship-kind="locker"]');
  await page.click('#cartRoot [data-ship="omniva"]');
  if (!(await until(() => page.locator("#lkIn").isVisible(), 1200))) await page.click("#cartRoot [data-lk-toggle]");
  await page.waitForSelector("#lkIn", { state: "visible" });
  await page.fill("#lkIn", "Vilni");
  await page.waitForTimeout(300);
  const lk = page.locator("#lkRes [data-lk-pick]").first();
  const lkName = (await lk.locator("b").textContent()).trim();
  await lk.click();
  check(await until(async () => (await page.locator("#cartRoot").textContent()).includes(lkName.split("\n")[0].slice(0, 12))), "paštomatas pasirinktas");
  // v43b: paštomatui - telefonas krepšelyje
  await page.fill("#shipPhone", "861234567");
  check(await page.evaluate(() => JSON.parse(localStorage.getItem("vaidore_ship_v1")).phone === "+37061234567"), "v43b: paštomato telefonas išsaugotas (+370)");
  // Dovanų pakavimas
  await page.click("#cartRoot [data-gift]");
  await page.fill("#giftNote", "Su meile");
  check((await page.locator("#cartRoot [data-gift]").getAttribute("aria-checked")) === "true", "dovanų pakavimas įjungtas");
  await shot(page, `${tag}-krepselis`);
  // v41: apmokėjimas parduotuvėje (Stripe Elements) - visas langas, nuotraukos, čekis, paštomatas, kontaktai
  sb.opt.checkoutUi = "elements";
  await page.click("#payBtn");
  check(await until(() => page.locator("#ckWrap").isVisible(), 4000), "v41: „Apmokėti“ - apmokėjimas parduotuvėje (be Stripe puslapio)");
  check(await until(async () => !(await page.locator("#ckBtn").isDisabled()), 4000), "v41: Stripe laukai įkelti, „Mokėti“ aktyvus");
  const ckIn = sb.calls.filter(c => c.name === "checkout" && !c.body?.express).pop();
  check(ckIn?.body.ui === "elements", "v41: serverio prašoma parduotuvės apmokėjimo (ui: elements)");
  if (mobile) check(await page.locator("#ckThumbs").isHidden(), "v41c: telefone - be prekių nuotraukų viršuje");
  else check((await page.locator("#ckThumbs .ckThumb").count()) === 3, "v41: kompiuteryje - visų prekių nuotraukos (3)");
  check((await page.locator("#ckCount").textContent()).trim() === String(await page.evaluate(() => JSON.parse(localStorage.getItem("vaidore_cart_v1")).reduce((n, l) => n + l.qty, 0))), "v41c: „Peržiūrėti čekį“ - raudonas prekių skaičius");
  check((await page.locator("#ckShipBox .ckShipName").textContent()).length > 3 && (await page.locator("#ckShipBox .ckEta").count()) === 1, "v41c: pristatymas - būdas pavadinime ir laikas šalia");
  check((await page.locator("#ckTotal").textContent()).includes("123,45"), "v41: mokėtina suma - iš Stripe sesijos");
  check((await page.locator("#ckBtn").textContent()).includes("123,45"), "v41: „Mokėti 123,45 €“");
  check((await page.locator(".ckShip").textContent()).includes(lkName.split("\n")[0].slice(0, 12)), "v41: paštomatas - pačiame pristatymo būde");
  check(
    (await page.evaluate(() => window.__stripe.mounted.join(","))) === "Apple Pay,kortelė,PVM kodas" && (await page.locator("#ckAddress").count()) === 0,
    "v41: Apple Pay, mokėjimo būdas; paštomatui - be adreso laukų"
  );
  check((await page.evaluate(() => window.__stripe.appearance?.variables?.colorPrimary)) === "#111111", "v41: Stripe laukai - parduotuvės spalvos");
  if (shots) await page.waitForTimeout(600);
  await shot(page, `${tag}-apmokejimas`);
  if (shots) {
    await page.locator("#ckShipBox").scrollIntoViewIfNeeded();
    await shot(page, `${tag}-apmokejimas-pristatymas`);
    await page.locator("#ckScroll").evaluate(e => (e.scrollTop = 0));
  }
  await page.click(".ckRcBtn");
  await page.waitForSelector(".rcPanel");
  check((await page.locator(".rcRow").count()) === 3 && (await page.locator(".rcSum.isTotal").textContent()).includes("123,45"), "v41: „Peržiūrėti čekį“ - prekės ir suma");
  check((await page.locator(".rcPanel .ckShipSub").textContent()).includes(lkName.split("\n")[0].slice(0, 12)) && (await page.locator(".rcPanel .ckEta").count()) === 1, "v41c: čekyje - pristatymas, laikas ir paštomatas");
  if (shots) await page.waitForTimeout(600);
  await shot(page, `${tag}-cekis`);
  await page.click("[data-rc-close]");
  check(await until(() => page.locator("#ckRc").isHidden()), "v41: čekis uždaromas");
  await page.click("#ckBtn");
  check(await until(async () => (await page.locator("#ckEmail").getAttribute("class"))?.includes("bad")), "v41: be el. pašto - klaida prie lauko");
  await page.fill("#ckEmail", "ona@example.com");
  await page.fill("#ckPhone", "8 612 34567");
  await page.fill("#ckName", "Ona");
  await page.click("#ckBtn");
  check(await until(async () => (await page.locator("#ckName").getAttribute("class"))?.includes("bad")), "v41: paštomatui - vardas ir pavardė privalomi");
  await page.fill("#ckName", "Ona Onaitė");
  await page.click("#ckBtn");
  check(await until(() => page.locator("#ckErr").isVisible(), 3000), "v41: Stripe klaida rodoma virš „Mokėti“");
  const conf = await page.evaluate(() => ({ c: window.__stripe.confirms[0], n: window.__stripe.name }));
  check(conf.c?.email === "ona@example.com" && conf.c?.phoneNumber === "+37061234567" && conf.n === "Ona Onaitė", "v41: el. paštas, telefonas (+370…) ir gavėjas perduoti Stripe");
  await page.click(".ckBack");
  check(await until(() => page.locator("#ckWrap").isHidden()), "v41: „Krepšelis“ - langas uždaromas");
  sb.opt.checkoutUi = null;
  // Apmokėjimas (Stripe puslapis - kai parduotuvės apmokėjimas išjungtas)
  await page.click("#payBtn");
  await page.waitForURL(/__stripe/);
  const co = sb.calls.find(c => c.name === "checkout" && !c.body?.express);
  check(!!co, "„Apmokėti“ → Stripe (serverio funkcija)");
  const items = co?.body.items || [];
  check(items.length === 3 && items.every(i => i.id && i.qty && !("price" in i) && !("unit" in i)), "serveriui siunčiami tik id, ml / picks, kiekis (be kainų)");
  check(items.some(i => i.picks?.length === D.count), "rinkinio kvapai perduoti");
  check(co?.body.shipping?.method === "omniva" && /^\d{4,6}$/.test(co?.body.shipping?.locker?.zip || ""), "paštomatas perduotas");
  check(co?.body.gift?.on && co.body.gift.note === "Su meile", "dovanų pakavimas ir rašteliukas perduoti");
  // Padėkos puslapis
  await open(page, `${A}aciu?s=cs_test_abcdefghij1234567890`);
  await page.waitForSelector("#credit:not([hidden])");
  check((await page.locator("#creditCode").textContent()) === "VD-MOCK1234", "/aciu: mėginukų kainos grąžinimo kodas");
  check((await page.evaluate(() => localStorage.getItem("vaidore_cart_v1"))) === null, "/aciu: krepšelis išvalytas");
  await open(page, A);
  await page.waitForSelector("#homeTiles > *");
  check(await page.locator('#cartBtn [data-badge="cart"]').isHidden(), "grįžus - krepšelis tuščias");

  // Mėgstami, paskyra, informacija, 404, seni adresai
  await open(page, `${A}megstami`);
  check((await page.locator("#favGrid .card").count()) === 1, "mėgstami: 1 kvapas");
  await open(page, `${A}paskyra`);
  check(await page.locator('.authForm input[name="email"]').isVisible(), "paskyra: prisijungimo forma");
  await open(page, `${A}pagalba`);
  check((await view(page)) === "info" && (await page.locator(".infoSec").count()) >= 3, "pagalba: pristatymas, grąžinimas, DUK");
  // Nauji puslapiai (kaip parfumada.lt): bestselleriai, nuolaidos, atsiliepimai, verslui
  await open(page, `${A}bestselleriai`);
  check((await view(page)) === "shop" && (await page.locator("#shopGrid .card").count()) === 8 && (await page.locator("#shopTitle").textContent()) === "Bestselleriai", "/bestselleriai: 8 populiariausi");
  await open(page, `${A}nuolaidos`);
  check((await view(page)) === "shop" && (await page.locator("#shopGrid").textContent()).includes("nuolaidų nėra"), "/nuolaidos: be nuolaidų - aiškus pranešimas");
  await open(page, `${A}atsiliepimai`);
  check((await view(page)) === "info" && (await page.locator("#infoRoot h1").textContent()) === "Atsiliepimai", "/atsiliepimai");
  await open(page, `${A}verslui`);
  check((await view(page)) === "info" && (await page.locator('#infoRoot a[href^="mailto:"]').count()) >= 1, "/verslui: užklausa laišku");
  // v69: „Apie Vaidore“ - pagrindinė mintis, skaičiai, trys idėjos, pažadai, rekvizitai; kvapų vitrina perjungiama kapsule
  await open(page, `${A}apie-mus`);
  check(
    (await view(page)) === "info" &&
      (await page.locator("#abH1").textContent()).includes("Mėgstamas kvapas") &&
      (await page.locator(".abStat").count()) >= 2 &&
      (await page.locator(".abIdea").count()) === 3 &&
      (await page.locator(".abProm .row").count()) === 5 &&
      (await page.locator('.abCo a[href^="mailto:"]').count()) === 1,
    "/apie-mus (v69): mintis, skaičiai, 3 idėjos, 5 pažadai, rekvizitai"
  );
  if ((await page.locator("[data-ab-chip]").count()) > 1) {
    const chip = page.locator('[data-ab-chip="1"]');
    const name = (await chip.textContent()).trim();
    await chip.click();
    await page.waitForTimeout(200);
    check(
      (await page.locator(".abName").textContent()).trim() === name && (await chip.getAttribute("aria-selected")) === "true" && (await page.locator(`.abLayer.on .setStage`).count()) === 1,
      `/apie-mus: kapsulė „${name}“ perjungia vitriną`
    );
  }
  // Kaina nuo-iki ir likutis (adrese)
  await open(page, `${A}kvepalai?kaina=-25`);
  const under25 = cat.products.filter(p => Math.min(...p.sizes.map(s => s.price)) <= 25).length;
  check((await page.locator("#shopGrid .card").count()) === under25 && (await page.locator('#shopActive [data-unset="price"]').count()) === 1, `kaina iki 25 €: ${under25} kvapai, filtras matomas`);
  // Naujienlaiškis poraštėje
  await page.fill('#ftr input[name="email"]', "naujienos@example.com");
  await page.click("#ftr .newsField button");
  check(await until(async () => (await page.locator("#ftr .newsMsg").textContent()).includes("Ačiū")), "naujienlaiškis: prenumerata poraštėje");
  check(await until(() => sb.db.newsletter.some(r => r.email === "naujienos@example.com" && r.welcomed_at)), "naujienlaiškis: įrašyta ir išsiųstas pasisveikinimas");
  const tok = sb.db.newsletter.find(r => r.email === "naujienos@example.com")?.token;
  await open(page, `${A}naujienlaiskis?atsisakyti=${tok}`);
  check(await until(async () => (await page.locator("#newsUnsub").textContent()).includes("atsisakėte")), "naujienlaiškis: atsisakymas pagal nuorodą");
  await open(page, `${A}nera-tokio-puslapio`);
  check((await view(page)) === "404", "nežinomas adresas - „Puslapis nerastas“");
  await open(page, `${A}#/kvepalai/vanor`);
  await page.waitForTimeout(300);
  check(new URL(page.url()).pathname === "/kvepalai/vanor" && (await view(page)) === "product", "senas #/ adresas nukreipiamas");
  for (const [p, h] of [
    ["salygos", "Pirkimo sąlygos"],
    ["privatumas", "Privatumo politika"]
  ]) {
    await open(page, A + p);
    check((await page.locator("h1").first().textContent()).includes(h.split(" ")[0]), `${p}: puslapis`);
  }
  if (!mobile) {
    // Paieška antraštėje
    await open(page, A);
    check(
      (await page.locator("#hdrSearch input").isVisible()) && !(await page.locator("#menuBtn").isVisible()) && !(await page.locator("#searchBtn").isVisible()) && (await page.locator(".hdrTools .iconLbl:visible").count()) === 3,
      "kompiuteryje: paieškos laukas visada matomas, be ☰; Paskyra · Mėgstami · Krepšelis su užrašais"
    );
    // v26: ≥ 1024 px header'is ir meniu juosta neprilipę, balta eilutė - 68 px; mažiau - prilipę
    const hd = await page.evaluate(() => ({ pos: getComputedStyle(document.querySelector("#hdr")).position, h: document.querySelector(".hdrIn").getBoundingClientRect().height, w: innerWidth }));
    check(hd.w >= 1024 ? hd.pos !== "sticky" && hd.h <= 70 : hd.pos === "sticky", `header'is: ${hd.w >= 1024 ? "kompiuteryje neprilipęs, žemesnis" : "planšetėje prilipęs"} (${hd.pos}, ${Math.round(hd.h)} px)`);
    await page.click("#hdrQ");
    await page.fill("#hdrQ", "vanor");
    await page.waitForSelector("#searchPop:not([hidden])");
    check((await page.locator("#searchPop").textContent()).includes("Vanor"), "antraštės paieška: pasiūlymai");
  }
  await page.context().close();

  // Variantas: išparduota, nuotraukos, atsiliepimai
  const v = await newPage(siteB, viewport, variant);
  // v28: elektrinio difuzoriaus puslapyje - „Aliejai šiam difuzoriui“ (5 + „Rodyti dar 2“; v72q - eilutės .setItem kaip „Kiti gaminiai“)
  await open(v.page, `${B}elektriniai-difuzoriai/el-difuzorius`);
  await v.page.waitForSelector("#productRoot .pdForms");
  const oilSec = v.page.locator("#productRoot .pdForms").filter({ hasText: "Aliejai šiam difuzoriui" });
  check(
    (await v.page.locator("#productRoot .pdSpecs").count()) === 0 &&
      (await oilSec.locator(".setItem:visible").count()) === 5 &&
      (await oilSec.locator("[data-more-forms]").textContent()).includes("Rodyti dar 2"),
    "elektrinis difuzorius: be savybių kortelių; „Aliejai šiam difuzoriui“ - 5 ir „Rodyti dar 2“"
  );
  // v29: aprašymas prasideda pavadinimu - pavadinimas nekartojamas (v48 - be paryškinimų)
  const devTxt = (await v.page.locator("#productRoot .pdText").textContent()).replace(/\u00a0|\u2060/g, " ");
  check(
    devTxt.startsWith("Elektrinis difuzorius AURA") && devTxt.split("Elektrinis difuzorius AURA").length === 2 && (await v.page.locator("#productRoot .pdText b").count()) === 0,
    "aprašymas, prasidedantis pavadinimu: pavadinimas nekartojamas, be paryškinimų"
  );
  await oilSec.locator("[data-more-forms]").click();
  check((await oilSec.locator(".setItem:visible").count()) === 7 && (await oilSec.locator("[data-more-forms]").count()) === 0, "„Rodyti dar“ - išskleidžia visus 7 aliejus");
  check(/·\s*10\s*ml/.test(await oilSec.locator(".setItem small").first().textContent()), "aliejaus eilutėje - originalas ir talpa");
  // Aliejaus puslapyje - „Tinkamas elektrinis difuzorius“
  await open(v.page, `${B}aliejai/${OILS[0].id}`);
  await v.page.waitForSelector("#productRoot .pdForms");
  check(
    (await v.page.locator("#productRoot .pdForms .pdLabel").first().textContent()) === "Tinkamas elektrinis difuzorius" &&
      (await v.page.locator('#productRoot .setItem a[href="elektriniai-difuzoriai/el-difuzorius"]').count()) === 1,
    "aliejaus puslapyje - „Tinkamas elektrinis difuzorius“"
  );
  // v49: savybių eilučių ir kortelių po aprašymu nebėra
  check((await v.page.locator("#productRoot .pdFit, #productRoot .pdSpecs").count()) === 0, "aliejus: be savybių eilučių po aprašymu (v49)");
  check(
    (await v.page.locator("#productRoot .pdSub").count()) === 0 &&
      (await v.page.locator('#productRoot .pbDemo [data-kind="aliejai"] .demoStep span').first().textContent()).includes("Įpilkite vandens") &&
      (await v.page.locator("#productRoot .pbNotes .pbT").textContent()) === "Kvapo natos" &&
      /nevartokite viduje/.test(await v.page.locator("#productRoot .pdNotice").textContent()),
    "aliejaus puslapis: natos, „Kaip naudoti“ su difuzoriumi, saugos pastaba (v29b)"
  );
  await open(v.page, `${B}kvepalai/arven`);
  await v.page.waitForSelector("#productRoot [data-notify]");
  check(true, "išparduota - „Pranešti, kai bus“ vietoje „Į krepšelį“");
  await v.page.locator("#productRoot [data-notify]").first().click();
  await v.page.fill('#sheetBody input[name="email"]', "laukiu@example.com");
  await v.page.click("#sheetBody button[type=submit]");
  check(await until(() => v.sb.db.restock_requests.some(r => r.product_id === "arven" && r.email === "laukiu@example.com")), "„Pranešti, kai bus“ - įrašyta į duomenų bazę");
  await v.page.waitForSelector("#backdrop", { state: "hidden" });
  await open(v.page, `${B}kvepalai/vanor`);
  await v.page.waitForSelector("#productRoot .gal img");
  check((await v.page.locator("#productRoot .gal img").count()) === 3, "galerija: 3 nuotraukos");
  // v48: nuotaikos juostos nebėra (ir su įkelta bendro kvapo nuotrauka); natos nuotrauka - iš natų bibliotekos
  check((await v.page.locator("#productRoot .pdMood").count()) === 0, "v48: nuotaikos juostos nėra");
  await v.page.locator("#productRoot .ntSeg [role=tab]").nth(1).click();
  check(
    await until(async () => (await v.page.locator("#productRoot .ntPanel.on .nt:has-text('Vanilė') .ntArt img").getAttribute("src").catch(() => "")) === "img/kvapai/vanor-1.webp"),
    "natos: nuotrauka iš natų bibliotekos (Vanilė)"
  );
  check(await until(async () => (await v.page.locator("[data-pd-reviews]").isVisible()) && (await v.page.locator("[data-pd-reviews]").textContent()).includes("Ona K.")), "kvapo atsiliepimai");
  // v57: atsiliepimai - suvestinė (vidurkis, pasiskirstymas), rašyti gali visi (svečias), laukia peržiūros
  check(
    (await v.page.locator("#pdReviews .revTop .revAvg").count()) === 1 && (await v.page.locator("#pdReviews .revDist li").count()) === 5 && (await v.page.locator("#pdReviews [data-write-review]").count()) === 1,
    "v57: atsiliepimų suvestinė - vidurkis, pasiskirstymas 5-1, „Rašyti atsiliepimą“"
  );
  // v58: pirkėjų nuotraukos (eilė + atsiliepime), prekė kiekviename atsiliepime, peržiūra per visą ekraną, juosta per visą plotį
  check(
    (await v.page.locator("#pdReviews .revStrip .revPic").count()) === 2 &&
      (await v.page.locator("#pdReviews .revItem .revPics .revPic").count()) === 2 &&
      (await v.page.locator("#pdReviews .revItem .revProd").count()) === 2 &&
      (await v.page.locator("#pdReviews .revItem .revProd small").first().textContent()) === "Pirko",
    "v58: atsiliepimai - pirkėjų nuotraukos, nuotraukos atsiliepime, prekė („Pirko“) kiekviename"
  );
  check(
    await v.page.evaluate(() => {
      const b = document.querySelector("#pdReviews > .bandBox").getBoundingClientRect();
      return Math.abs(b.left) <= 1 && Math.abs(b.right - document.documentElement.clientWidth) <= 1 && document.documentElement.scrollWidth <= document.documentElement.clientWidth;
    }),
    "v58: „Atsiliepimai“ juosta - per visą ekrano plotį, be horizontalaus slinkimo"
  );
  await v.page.locator("#pdReviews .revStrip .revPic").first().click();
  await v.page.waitForSelector("#pvWrap:not([hidden])");
  const pvc = () => v.page.locator("#pv .pvCount").textContent();
  check(await until(async () => (await pvc()) === "1 / 2"), "v58: nuotrauka atidaryta per visą ekraną - „1 / 2“");
  await v.page.keyboard.press("ArrowRight");
  check(await until(async () => (await pvc()) === "2 / 2"), "v58: kita nuotrauka - „2 / 2“");
  await v.page.keyboard.press("Escape");
  await v.page.waitForSelector("#pvWrap", { state: "hidden" });
  await v.page.click("#pdReviews [data-write-review]");
  await v.page.waitForSelector("#sheetBody .reviewForm");
  await v.page.click("#sheetBody .reviewForm button[type=submit]");
  check(await until(async () => (await v.page.locator("#sheetBody .formErr").textContent()).length > 3), "v57: be žvaigždučių - klaida, neišsiųsta");
  await v.page.click('#sheetBody [data-rate="4"]');
  await v.page.fill("#sheetBody textarea[name=text]", "Labai malonus ir ilgai išliekantis kvapas.");
  await v.page.fill("#sheetBody input[name=name]", "Testas Testauskas");
  await v.page.setInputFiles("#sheetBody [data-rev-file]", [path.join(root, "src/public/og/home.jpg"), path.join(root, "src/public/img/kvapai/vanor-1.webp")]);
  check(await until(async () => (await v.page.locator("#sheetBody .revThumb:not(.busy) img").count()) === 2), "v58: 2 nuotraukos pasirinktos ir paruoštos");
  await v.page.click("#sheetBody .reviewForm button[type=submit]");
  check(
    (await until(() => v.sb.db.reviews.some(r => r.product_id === "vanor" && r.rating === 4 && r.status === "pending" && r.verified === false))) &&
      (await until(() => v.page.locator("#sheetBody .revDone").isVisible())) &&
      v.sb.db.review_private.some(x => x.email === null) &&
      v.sb.db.reviews.find(r => r.product_id === "vanor" && r.rating === 4 && r.status === "pending")?.photos?.length === 2,
    "v57: svečias parašė atsiliepimą - laukia peržiūros, padėka lange"
  );
  await v.page.click("#sheetBody .revDone [data-sheet-close]");
  await v.page.waitForSelector("#backdrop", { state: "hidden" });
  check((await v.page.locator("#pdReviews .revSent").count()) === 1, "v57: prekės puslapyje - „bus paskelbtas po peržiūros“ vietoj mygtuko");
  check(
    await v.page.evaluate(() => {
      const r = document.querySelector("#productRoot .pdPriceRow .pdRate");
      const row = document.querySelector("#productRoot .pdPriceRow")?.getBoundingClientRect();
      return !!r && /^\(\d+\)$/.test(r.querySelector(".pdRateN").textContent) && Math.abs(r.getBoundingClientRect().right - row.right) < 2 && !document.querySelector("#productRoot .pdHead .pdRate");
    }),
    "v56: įvertinimas - kainos eilutėje dešinėje, „(N)“"
  );
  await open(v.page, `${B}kvepalai`);
  const g = v.page.locator('#shopGrid .card:has(a[href="kvepalai/safrane"])');
  check((await g.locator(".cardPrice s").count()) === 1 && (await g.locator(".cardPrice .sale").count()) === 1 && (await g.locator(".salePill").count()) === 1, "akcija: perbraukta sena kaina, raudona kaina, žymė „Akcija“");
  check((await v.page.locator('#shopGrid .card:has(a[href="kvepalai/vanor"]) .cardRate .stars').count()) === 1, "kortelė: žvaigždutės iš tikrų atsiliepimų");
  await open(v.page, `${B}kvepalai/safrane`);
  check((await v.page.locator("#productRoot .pdPrice s").count()) === 1, "akcija kvapo puslapyje: sena kaina");
  check(
    await v.page.evaluate(() => {
      const was = document.querySelector("#productRoot .pdPriceRow .pdWas")?.getBoundingClientRect();
      const now = document.querySelector("#productRoot .pdPriceRow .pdNow")?.getBoundingClientRect();
      const off = document.querySelector("#productRoot .pdWas .pdOff")?.textContent || "";
      return !!was && !!now && was.bottom <= now.top + 2 && /^-\d+\u00a0%$/.test(off) && !!document.querySelector("#productRoot .pdNow .pdVat");
    }),
    "v57: akcija - sena kaina ir „-N %“ VIRŠ dabartinės, „Su PVM“ šalia kainos"
  );
  check((await v.page.locator("#pdReviews .revNone [data-write-review]").count()) === 1, "v57: be atsiliepimų - „Būkite pirmi“ ir „Rašyti atsiliepimą“");
  const txt = v.page.locator("#productRoot [data-pd-text]");
  const txtH = () => txt.evaluate(el => el.getBoundingClientRect().height);
  const t0 = await txtH();
  check((await txt.evaluate(el => el.classList.contains("clamp"))) && (await v.page.locator("#productRoot [data-pd-more]").textContent()).trim() === "Skaityti daugiau", "ilgas aprašymas suskleistas - „Skaityti daugiau“");
  await v.page.locator("#productRoot [data-pd-more]").click();
  check(await until(async () => !(await txt.evaluate(el => el.classList.contains("clamp"))) && (await txtH()) > t0 + 40 && (await v.page.locator("#productRoot [data-pd-more]").count()) === 0), "„Skaityti daugiau“ - išskleidžia visą aprašymą");
  const LONG_DASH = /[\u2012-\u2015\u2212]/;
  check(
    !LONG_DASH.test(await v.page.evaluate(() => document.body.innerText)) && (await v.page.locator("#productRoot .pdText").textContent()).includes("kvapas - tiems"),
    "v30: kvapo puslapyje - jokių ilgų brūkšnių (ir bazės tekstuose)"
  );
  check(
    (await v.page.locator("#productRoot .insp-pd .inspBrand").textContent()).trim() === "Maison Francis Kurkdjian",
    "v30: originalas su ilgu brūkšniu bazėje - vis tiek atpažįstamas (prekės ženklas ir kvapas)"
  );
  if (!mobile) check(!LONG_DASH.test(fs.readFileSync(P(siteB, "kvepalai/safrane.html"), "utf8")), "v30: statiniame puslapyje (SEO, įdėtas katalogas) - jokių ilgų brūkšnių");
  await open(v.page, `${B}kvepalai`);
  check(!LONG_DASH.test(await v.page.evaluate(() => document.body.innerText)), "v30: kataloge - jokių ilgų brūkšnių");
  await open(v.page, B);
  check(await until(() => v.page.locator("#homeReviews").isVisible()), "pradžia: atsiliepimai (kai yra tikrų)");
  check(!LONG_DASH.test(await v.page.evaluate(() => document.body.innerText)), "v30: pradžioje - jokių ilgų brūkšnių");
  const vs = await v.page.evaluate(() =>
    [...document.querySelectorAll("#homeHero .slide")].map(s => ({ t: s.querySelector(".heroTitle").textContent, href: s.getAttribute("href"), dark: s.classList.contains("onDark"), img: s.querySelector(".scenePic img")?.getAttribute("src") || "" }))
  );
  check(vs.length === 2 && vs[0].t === "Pirma išbandykite" && vs[1].t === "Ruduo" && vs[1].href === "vyrams" && vs[1].dark && vs[1].img === "og/home.jpg", "pradžia iš nustatymų: skaidrių eilė, nuotrauka, tekstai, paslėpta nerodoma");
  const vt = await v.page.locator("#homeTiles .tile").evaluateAll(a => a.map(x => `${x.getAttribute("href")}:${x.querySelector(".tileName").textContent}:${!!x.querySelector(".scenePic")}`));
  check(vt.length === 2 && vt[0] === "vyrams:Jam:true" && vt[1].startsWith("kategorija/vakarui:Vakarui:false"), "pradžia iš nustatymų: plytelės (nuotrauka, pavadinimas, kategorija)");
  await open(v.page, `${B}vyrams`);
  check((await v.page.locator("#shopHead.hasStage .scenePic img").getAttribute("src")) === "og/home.jpg", "grupės puslapyje - ta pati nuotrauka");
  await shot(v.page, `${tag}-variantas`);
  await v.page.context().close();

  // v47: Apple Pay / Google Pay mygtukų prekės puslapyje, mini krepšelyje ir krepšelyje nėra (lieka tik Stripe puslapyje)
  {
    const { page: xp, sb: xsb } = await newPage(siteA, viewport, shopCat);
    xsb.opt.express = true;
    await open(xp, `${A}kvepalai/vanor`);
    await xp.waitForTimeout(700);
    await xp.click("#productRoot .pdBuy [data-add]");
    await xp.waitForTimeout(500);
    const inMini = await xp.locator("#mini .xpSlot").count();
    await open(xp, `${A}krepselis`);
    await xp.waitForTimeout(500);
    check(
      (await xp.locator("#productRoot .xpSlot").count()) + inMini + (await xp.locator("#cartRoot .xpSlot").count()) === 0 && !xsb.calls.some(c => c.body?.express),
      "v47: Apple Pay / Google Pay mygtukų prekėje, mini krepšelyje ir krepšelyje nėra, sesijos nekuriamos"
    );
    await xp.context().close();
  }
}

await run({ width: 430, height: 932 });
await run({ width: 360, height: 780 });
await run({ width: 1440, height: 900 });

// v33: dvi kalbos - angliška versija (en/…), perjungiklis, adresai, kalbos įsiminimas; LT nepakitusi
{
  console.log("\n- kalbos (v33) -");
  // v63: žodynas - talpinamame assets/data.<maiša>.js (kartu su katalogu), todėl tikrinamas puslapis + jo duomenų failas
  const withData = h => {
    const m = h.match(/<script src="(assets\/data\.\w+\.js)"[^>]*><\/script>/);
    return m ? h + fs.readFileSync(path.join(siteA, m[1]), "utf8") : h;
  };
  const rd = f => withData(fs.readFileSync(P(siteA, f), "utf8"));
  const enP = rd("en/perfumes/vanor.html");
  const ltP = rd("kvepalai/vanor.html");
  check(
    enP.includes('<html lang="en"') && enP.includes('<link rel="canonical" href="https://vaidore.lt/en/perfumes/vanor"') && enP.includes('content="en_GB"') && /window\.VAIDORE_I18N=\{"en":\{/.test(enP) && !/"lt":\{"meta/.test(enP),
    "EN: en/perfumes/vanor.html - lang, kanoninis adresas, og:locale, tik anglų žodynas"
  );
  check(ltP.includes('<html lang="lt"') && /window\.VAIDORE_I18N=\{"lt":\{/.test(ltP) && !/"en":\{"meta/.test(ltP), "LT: kvepalai/vanor.html - lang lt, tik lietuvių žodynas");
  check(/"lt":\{"meta/.test(rd("404.html")) && /"en":\{"meta/.test(rd("404.html")), "404.html - abiejų kalbų žodynai (nežinomi abiejų kalbų adresai)");
  check(
    ["en/index.html", "en/perfumes/index.html", `en/reed-diffusers/${DIF.id}.html`, "en/cart.html", "en/help.html", "en/account.html", "en/all-products.html"].every(f => fs.existsSync(P(siteA, f))) && !fs.existsSync(P(siteA, "en/admin.html")),
    "EN puslapiai surinkti angliškais adresais; administravimas - tik LT"
  );
  // enPublic: false - noindex, be hreflang, ne sitemap'e; true (v33f2 - paskelbta) - indeksuojama, hreflang, sitemap su EN
  const { EN_PUBLIC: PUB } = await import("./i18n.mjs");
  const smA = fs.readFileSync(P(siteA, "sitemap.xml"), "utf8");
  if (PUB) check(!enP.includes('content="noindex"') && ltP.includes('rel="alternate" hreflang="en-LT"') && smA.includes("/en/"), "EN paskelbta: indeksuojama, hreflang, sitemap.xml su EN");
  else check(enP.includes('<meta name="robots" content="noindex" />') && !ltP.includes('rel="alternate" hreflang') && !smA.includes("/en/"), "EN kol neparengta: noindex, be hreflang, ne sitemap.xml");
  // Paskelbus (I18N_EN_PUBLIC=1): hreflang lt / en / x-default abiejose versijose, sitemap su EN
  const siteP = path.join(verify, "site-en-public");
  build(siteP, { CATALOG: shopFile, I18N_EN_PUBLIC: "1" });
  const pl = fs.readFileSync(P(siteP, "kvepalai/vanor.html"), "utf8");
  const pe = fs.readFileSync(P(siteP, "en/perfumes/vanor.html"), "utf8");
  // v71: hreflang tarp domenų - lt-LT → vaidore.lt, en-GB → vaidore.co.uk, en → vaidore.com, x-default → vaidore.com
  const alts = h =>
    [
      'hreflang="lt-LT" href="https://vaidore.lt/kvepalai/vanor"',
      'hreflang="en-LT" href="https://vaidore.lt/en/perfumes/vanor"',
      'hreflang="en" href="https://vaidore.com/perfumes/vanor"',
      'hreflang="lt" href="https://vaidore.com/lt/kvepalai/vanor"',
      'hreflang="en-GB" href="https://vaidore.co.uk/perfumes/vanor"',
      'hreflang="x-default" href="https://vaidore.com/perfumes/vanor"'
    ].every(x => h.includes(x));
  // v38: katalogas - atskirame faile assets/data.<maiša>.js
  const dataOf = h => {
    const m = h.match(/<script src="(assets\/data\.\w+\.js)"[^>]*><\/script>/);
    return m ? fs.readFileSync(path.join(siteP, m[1]), "utf8") : h;
  };
  check(!dataOf(pl).includes('"i18n":') && dataOf(pe).includes('"i18n":'), "vertimai (i18n) - tik angliškuose puslapiuose, lietuviški nepadidėja");
  // v63 (greitis): stiliai ir žodynas - talpinamuose failuose (ne kiekviename HTML), scenarijai - defer, #ssr - be srcset
  {
    const h = fs.readFileSync(P(siteP, "index.html"), "utf8");
    const css = h.match(/<link rel="stylesheet" href="(assets\/app\.\w+\.css)" \/>/);
    const ssr = h.split('id="ssr"')[1] || "";
    check(
      !/<style[\s>]/.test(h) &&
        !!css &&
        fs.readFileSync(path.join(siteP, css[1]), "utf8").includes(".topNote") &&
        // šriftas - nuo svetainės šaknies (CSS failas aplanke assets/), failas yra
        /url\("?\.\.\/fonts\/jost-vf\.woff2"?\)/.test(fs.readFileSync(path.join(siteP, css[1]), "utf8")) &&
        fs.existsSync(path.join(siteP, "fonts/jost-vf.woff2")) &&
        /<script src="assets\/app\.\w+\.js" defer><\/script>/.test(h) &&
        /<script src="assets\/data\.\w+\.js" defer><\/script>/.test(h) &&
        !h.includes("VAIDORE_I18N=") &&
        dataOf(h).includes("VAIDORE_I18N=") &&
        !/<img[^>]+srcset/.test(ssr) &&
        h.length < 60 * 1024,
      `v63: HTML ${Math.round(h.length / 1024)} KB - stiliai (assets/app.*.css) ir žodynas (data.*.js) atskirai, scenarijai defer, #ssr be srcset, šriftas ../fonts`
    );
  }
  // v33f: SEO ir statiniai puslapiai angliškai
  const terms = fs.readFileSync(P(siteP, "en/terms.html"), "utf8");
  const thanks = fs.readFileSync(P(siteP, "en/thank-you.html"), "utf8");
  const sm = fs.readFileSync(P(siteP, "sitemap.xml"), "utf8");
  check(
    terms.includes('<html lang="en"') && /Terms of sale/.test(terms) && !/[ąčęėįšųūž]/i.test(terms.split(cat.settings.company.address || "\u0000").join("").replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->|\[[^\]]*\]/g, "")) && /hreflang="lt" href="[^"]*\/salygos"/.test(terms) && sm.includes("/en/terms<"),
    "EN: pirkimo sąlygos (en/terms) - angliškai, hreflang, sitemap"
  );
  check(/href="en\/account\/orders"/.test(thanks) && /Thank you for your order/.test(thanks) && /noindex/.test(thanks), "EN: padėkos puslapis (en/thank-you) - angliškai, noindex");
  check(
    /<title>Vanor - Eau de Parfum \| /.test(pe) && /<meta name="description" content="Inspired by Tom Ford/.test(pe) && /<div class="ssr" id="ssr">[\s\S]*?<h1>[^<]*<\/h1><p>Inspired by/.test(pe) && /"inLanguage":"en"/.test(pe) && /manifest\.en\.webmanifest/.test(pe),
    "EN prekės SEO puslapis: aprašas, statinis turinys (#ssr), JSON-LD inLanguage, manifestas - angliškai"
  );
  check(alts(pl) && alts(pe) && !pe.includes('content="noindex"') && fs.readFileSync(P(siteP, "sitemap.xml"), "utf8").includes("/en/perfumes/vanor<"), "EN paskelbus: hreflang (lt, en, x-default), indeksuojama, sitemap");
  const serverP = await startServer(siteP, 4183);

  for (const viewport of [{ width: 430, height: 932 }, { width: 1440, height: 900 }]) {
    const mobile = viewport.width < 800;
    const tag = mobile ? "telefonas" : "kompiuteris";
    const { page } = await newPage(siteA, viewport, shopCat);
    await open(page, `${A}en`);
    const st = await page.evaluate(() => ({
      lang: document.documentElement.lang,
      view: document.querySelector(".view.active")?.dataset.view,
      sw: !document.querySelector("#langSw").hidden && getComputedStyle(document.querySelector("#langSw")).display !== "none",
      bad: [...document.querySelectorAll("a[href]")]
        .map(a => a.getAttribute("href"))
        .filter(h => !/^(https?:|mailto:|tel:|#)/.test(h) && !/^en(\/|$|\?)/.test(h) && !/^(admin|salygos|privatumas)(\/|$)/.test(h))
    }));
    check(st.lang === "en" && st.view === "home" && st.sw === !mobile && !st.bad.length, `EN ${tag}: /en - pradžia, lang en, perjungiklis ${mobile ? "☰ meniu" : "header'yje"}, visos vidinės nuorodos angliškos${st.bad.length ? ` (${st.bad.slice(0, 4).join(", ")})` : ""}`);
    await page.locator('#homeRails a.cardLink[href^="en/perfumes/"]').first().evaluate(a => a.click());
    await until(async () => (await view(page)) === "product");
    check(/\/en\/perfumes\/[a-z0-9-]+$/.test(page.url()) && (await view(page)) === "product", `EN ${tag}: kortelė → en/perfumes/<id> (be perkrovimo)`);
    await open(page, `${A}en/all-products?type=reed-diffusers`);
    const dif = await page.evaluate(() => [document.querySelector(".view.active")?.dataset.view, document.querySelectorAll("#shopGrid .card").length, location.search]);
    check(dif[0] === "shop" && dif[1] === 1 && dif[2] === "?type=reed-diffusers", `EN ${tag}: filtras ?type=reed-diffusers (vidinis „tipas=difuzoriai“) - ${dif[1]} prekė`);
    await open(page, `${A}en/account/orders`);
    check((await view(page)) === "account", `EN ${tag}: en/account/orders → paskyra`);
    await open(page, `${A}en/perfumes/vanor?ml=2`);
    await page.locator("#productRoot [data-add]").first().click();
    await until(async () => (await cartBadge(page)) === "1");
    await page.keyboard.press("Escape").catch(() => {});
    if (mobile) {
      await page.locator("#menuBtn").click();
      await page.waitForSelector(".mLang a[data-lang-link='lt']");
      await page.locator(".mLang a[data-lang-link='lt']").click();
    } else await page.locator("#langSw a[data-lang-link='lt']").click();
    await page.waitForURL(/\/kvepalai\/vanor\?ml=2$/);
    await page.waitForLoadState("networkidle").catch(() => {});
    const sw = await page.evaluate(() => [document.documentElement.lang, localStorage.getItem("vaidore_lang_v1"), document.cookie.includes("vaidore_lang=lt"), document.querySelector('#cartBtn [data-badge="cart"]').textContent, document.querySelector("#langSw").hidden]);
    check(sw[0] === "lt" && sw[1] === '"lt"' && sw[2] && sw[3] === "1" && sw[4] === !PUB, `LT ↔ EN ${tag}: tas pats produktas ir parametrai, kalba įsiminta (localStorage + slapukas), krepšelis bendras, perjungiklis LT - ${PUB ? "yra" : "nėra (neparengta)"}`);
    await open(page, `${A}en/perfumes/nera-tokio`);
    check((await view(page)) === "404" && (await page.evaluate(() => document.documentElement.lang)) === "en", `EN ${tag}: nežinomas adresas - 404 angliškai`);
    // v33b: sąsaja angliškai - jokių lietuviškų raidžių sąsajos elementuose (turinys iš duomenų bazės - 3 etapas)
    const UI = "#nfTitle, .iconLbl, .ftrLegal, .ftrGrp summary, .newsTitle, .newsLead, .filterBtn, .sortLab";
    const leaks = async sel =>
      page.evaluate(
        s => [...document.querySelectorAll(s)].flatMap(e => [e.textContent, e.getAttribute("aria-label"), e.getAttribute("placeholder")]).filter(v => v && /[ąčęėįšųūžĄČĘĖĮŠŲŪŽ]/.test(v)),
        sel
      );
    const nf = await page.evaluate(() => [document.querySelector("#nfTitle").textContent, document.querySelector("#hdrQ").placeholder, document.querySelector("#cartBtn").getAttribute("aria-label")]);
    const l404 = await leaks(`${UI}, #hdr [aria-label]:not(#hdrNav), #hdrQ`);
    check(nf[0] === "Page not found" && nf[1] === "Search fragrances or notes" && /^Bag/.test(nf[2]) && !l404.length, `EN ${tag}: 404 (vienas failas abiem kalboms) - visa sąsaja angliškai${l404.length ? ` (${l404.slice(0, 4).join(", ")})` : ""}`);
    const pages = [
      ["en/cart", ".pageHead, .sumRow span, .sumNote, .payBox, .groupTitle, [data-gift] .rowTxt"],
      ["en/help", ".pageHead, .infoToc, .infoSec h2, .faq summary, .steps .rowTxt"],
      ["en/account", ".pageHead, .authForm label > span, .authForm button, .authLinks, .authGuest"],
      ["en/perfumes", ".fGroup summary, #shopCount, .pageHead h1"],
      ["en/perfumes/vanor", ".addMain, .addEta, .pdLabel, .acc summary, .pdBlock h2, .pdText, h1"],
      ["en/all-products", ".card, .fGroup summary, #shopCount"],
      ["en", "#homeRails, #homeTiles, .hero"],
      ["en/fragrance-quiz", ".qzQ"]
    ];
    for (const [u, sel] of pages) {
      await open(page, `${A}${u}`);
      const bad = await leaks(`${UI}, ${sel}`);
      check(!bad.length, `EN ${tag}: ${u} - sąsaja be lietuviškų tekstų${bad.length ? ` (${bad.slice(0, 4).join(" | ")})` : ""}`);
    }
    await open(page, `${A}en/perfumes/vanor`);
    const pdEn = await page.evaluate(() => [document.querySelector(".pdText")?.textContent || "", document.querySelector(".pdNotes, .ntGrid")?.textContent || ""]);
    check(/Tobacco leaf and spices open into creamy vanilla/.test(pdEn[0]) && /Vanilla|Tobacco/.test(pdEn[1]), `EN ${tag}: prekės aprašymas ir natos - angliškai (vertimai iš i18n)`);
    // v33g: pristatymas pagal šalis - krepšelyje šalis, jos būdai ir kainos; kvepalų įspėjimas apie alkoholį
    await page.evaluate(() => {
      localStorage.setItem("vaidore_cart_v1", JSON.stringify([{ id: "vanor", ml: 33, qty: 1 }]));
      localStorage.setItem("vaidore_ship_v1", JSON.stringify({ country: null, method: null, locker: null }));
    });
    await open(page, `${A}en/cart`);
    await page.click("[data-ship-country]");
    await page.waitForSelector('#sheetBody [data-cc="DE"]');
    await page.fill("#ccQ", "germ");
    const ccVisible = await page.locator("#sheetBody [data-cc]:visible").count();
    // v57: paieškos langas - pastovaus aukščio, rasta šalis iškart po paieška (nuo viršaus, ne lango apačioje)
    check(
      await page.evaluate(() => {
        const q = document.querySelector("#sheetBody .sheetSearch")?.getBoundingClientRect();
        const row = [...document.querySelectorAll("#sheetBody [data-cc]")].find(b => !b.hidden)?.getBoundingClientRect();
        return document.querySelector("#sheet").classList.contains("tall") && !!q && !!row && row.top - q.bottom >= 0 && row.top - q.bottom < 40;
      }),
      `EN ${tag}: šalies paieška - rezultatas iškart po paieškos lauku (nuo viršaus)`
    );
    await page.click('#sheetBody [data-cc="DE"]');
    await page.waitForTimeout(250);
    // v42c: būdas nepasirenkamas pats - pirmiausia „Kurjeris“, tada vežėjai
    if (await page.locator('#cartRoot [data-ship-kind="courier"]').count()) {
      await page.click('#cartRoot [data-ship-kind="courier"]');
      await page.waitForTimeout(200);
    }
    const de = await page.evaluate(() => [...document.querySelectorAll("#cartRoot [data-ship]")].map(b => b.textContent.replace(/\s+/g, " ").trim()));
    check(ccVisible === 1 && de.length === 1 && /DPD courier to your door/.test(de[0]) && /€18\.99/.test(de[0]) && /3-4 business days/.test(de[0].replace(/\u2060/g, "")), `EN ${tag}: šalis Vokietija (paieška „germ“) - DPD kurjeris €18.99, 3-4 d. d. (LP Express - be kvepalų) (${de.join(" | ")})`);
    await open(page, `${A}en/perfumes/vanor`);
    check(/Contains alcohol: flammable/.test(await page.locator(".pdNotice").textContent()), `EN ${tag}: kvepalų puslapyje - įspėjimas apie alkoholį`);
    await page.evaluate(() => localStorage.setItem("vaidore_cart_v1", "[]"));
    const cartH = await page.evaluate(() => [document.querySelector("#cartBtn .iconLbl")?.textContent, document.querySelector(".ftrLegal a")?.textContent]);
    check(cartH[0] === "Bag" && cartH[1] === "Terms of sale", `EN ${tag}: header'is ir poraštė angliškai (${cartH.join(", ")})`);
    await page.context().close();
    // Paskelbus - perjungiklis matomas ir lietuviškoje versijoje
    const { page: pp } = await newPage(siteP, viewport, shopCat);
    await open(pp, "http://localhost:4183/kvepalai");
    if (mobile) {
      await pp.locator("#menuBtn").click();
      check(await pp.locator(".mLang a[data-lang-link='en']").isVisible(), `LT ${tag} (paskelbus): ☰ meniu - eilutė „Kalba“ LT | EN`);
    } else check(await pp.locator("#langSw").isVisible(), `LT ${tag} (paskelbus): perjungiklis header'yje`);
    check((await pp.locator(".ftrLang a").count()) === 2, `LT ${tag} (paskelbus): kalbos poraštėje`);
    await pp.context().close();
  }
  serverP.close();
}
// ── v34: namų purškiklis, kaitinamas vaškas, aromalempa - poros ir interaktyvus „Kaip tai veikia“ ──
{
  const base = cat.products.find(p => p.id === "vanor");
  const mk = (o) => ({ ...structuredClone(base), inspired: "", images: [], sample: 0, badge: null, reviews: [], scent: null, ...o });
  const homeCat = structuredClone(cat);
  homeCat.products.push(
    mk({ id: "namu-purskiklis-test", name: "Namų purškiklis TEST", type: "purskikliai", sizes: [{ ml: 250, price: 12.99 }], attrs: { forTextile: true }, rank: 300, images: ["img/purskikliai/goodore.jpg"] }),
    mk({ id: "kaitinamas-vaskas-test", name: "Kaitinamas vaškas TEST", type: "vaskai", sizes: [{ ml: 56, price: 4.99, unit: "g" }], attrs: { forBurner: true, wax: "Sojų vaškas" }, rank: 301 }),
    mk({ id: "aromalempa-test", name: "Aromalempa TEST", type: "aromalempos", notes: { top: [], heart: [], base: [] }, sizes: [{ ml: 1, price: 14.99, unit: "vnt" }], attrs: { material: "Keramika", dims: "10 × 12", heat: "Arbatinė žvakutė" }, rank: 302 })
  );
  const homeFile = path.join(verify, "catalog-home.json");
  fs.writeFileSync(homeFile, JSON.stringify(homeCat));
  const siteH = path.join(verify, "site-home");
  build(siteH, { CATALOG: homeFile });
  const serverH = await startServer(siteH, 4184);
  const { page: hp } = await newPage(siteH, { width: 430, height: 932 }, homeCat);
  await open(hp, "http://localhost:4184/aromalempos/aromalempa-test");
  await hp.waitForSelector("#productRoot [data-demo]");
  check(
    (await hp.locator("#productRoot .sizes").count()) === 0 &&
      (await hp.locator("#productRoot .pdGal svg.burner").count()) === 1 &&
      (await hp.locator("#productRoot .pdForms .pdLabel").first().textContent()) === "Kaitinami vaškai šiai aromalempai" &&
      (await hp.locator("#productRoot .pbDemo .pbT").textContent()) === "Kaip tai veikia",
    "v34 aromalempa: be talpos, piešinys, vaškai šiai aromalempai, „Kaip tai veikia“"
  );
  await hp.click('#productRoot [data-demo-step="3"]');
  const d3 = await hp.evaluate(() => [document.querySelector("[data-demo]").dataset.step, document.querySelector(".demoCap").textContent]);
  await hp.click('#productRoot [data-demo-mode="oil"]');
  await hp.click('#productRoot [data-demo-step="1"]');
  const o1 = await hp.evaluate(() => [document.querySelector("[data-demo]").dataset.mode, document.querySelector(".demoCap").textContent]);
  check(d3[0] === "3" && /ištirpsta/.test(d3[1]) && o1[0] === "oil" && /vandens/.test(o1[1]), "v34 aromalempa: žingsniai ir „Vaškas / Aliejus“ keičia sceną ir paaiškinimą");
  await open(hp, "http://localhost:4184/vaskai/kaitinamas-vaskas-test");
  await hp.waitForSelector("#productRoot [data-demo]");
  check(
    (await hp.locator("#productRoot .pdGal svg.wax").count()) === 1 &&
      (await hp.locator("#productRoot [data-demo-mode]").count()) === 0 &&
      (await hp.locator("#productRoot .pdForms .pdLabel").first().textContent()) === "Tinkama aromalempa" &&
      (await hp.locator("#productRoot .sizeOpt").allTextContents()).join().replace(/\u00a0/g, " ") === "56 g",
    "v34 vaškas: plokštelės piešinys, tinkama aromalempa, 56 g"
  );
  await open(hp, "http://localhost:4184/purskikliai/namu-purskiklis-test");
  await hp.waitForSelector("#productRoot [data-add]");
  check(
      (await hp.locator('#productRoot .pbDemo [data-kind="purskikliai"] .demoStep').count()) === 3 &&
      /antžeminiu/.test(await hp.locator("#productRoot .accs").textContent()),
    "v34 purškiklis: 3 žingsniai, siunčiamas tik antžeminiu transportu"
  );
  await hp.context().close();
  serverH.close();
}
// ── v46: automobilių kvapai - kategorija, piešinys, savybės, 4 žingsnių „Kaip naudoti“, tas pats kvapas kitomis formomis ──
{
  const base = cat.products.find(p => p.id === "vanor");
  const mk = o => ({ ...structuredClone(base), inspired: "", images: [], sample: 0, badge: null, reviews: [], ...o });
  const carCat = structuredClone(cat);
  carCat.products.push(
    mk({ id: "automobilio-kvapas-test", name: "Automobilio kvapas VANOR", type: "automobiliu-kvapai", scent: "vanor", sizes: [{ ml: 8, price: 9.99 }], attrs: { days: "30-45", glass: "Dūminis stiklas", cap: "Juodas medis" }, rank: 310 }),
    mk({ id: "kvapni-zvake-test", name: "Kvapni žvakė VANOR", type: "zvakes", scent: "vanor", sizes: [{ ml: 180, price: 14.99, unit: "g" }], rank: 311 })
  );
  const carFile = path.join(verify, "catalog-car.json");
  fs.writeFileSync(carFile, JSON.stringify(carCat));
  const siteC = path.join(verify, "site-car");
  build(siteC, { CATALOG: carFile });
  const serverC = await startServer(siteC, 4187);
  const { page: cp } = await newPage(siteC, { width: 430, height: 932 }, carCat);
  await open(cp, "http://localhost:4187/automobiliu-kvapai/automobilio-kvapas-test");
  await cp.waitForSelector("#productRoot [data-demo]");
  const v46 = [
    await cp.locator("#productRoot .pdGal svg.car").count(),
    await cp.locator('#productRoot .pbDemo [data-kind="automobiliu-kvapai"] .demoStep').count(),
    /antžeminiu/.test(await cp.locator("#productRoot .accs").textContent().catch(() => ""))
  ];
  console.log("v46 debug", JSON.stringify(v46));
  check(
    (await cp.locator("#productRoot .pdGal svg.car").count()) === 1 &&
      (await cp.locator("#productRoot .pdSpecs").count()) === 0 &&
      (await cp.locator('#productRoot .pbDemo [data-kind="automobiliu-kvapai"] .demoStep').count()) === 4 &&
      !/antžeminiu/.test(await cp.locator("#productRoot .accs").textContent()),
    "v46 automobilio kvapas: piešinys, be savybių kortelių, 4 žingsniai, ne tik antžeminiu transportu"
  );
  await cp.click('#productRoot [data-demo-step="3"]');
  check((await cp.evaluate(() => document.querySelector("[data-demo]").dataset.step)) === "3" && /veidrodėlio/.test(await cp.locator(".demoCap").textContent()), "v46: 3 žingsnis - pakabinti ant veidrodėlio");
  await cp.locator("#productRoot .pbDemo").scrollIntoViewIfNeeded();
  await cp.screenshot({ path: path.join(verify, "v46-car-demo.png") });
  await open(cp, "http://localhost:4187/zvakes/kvapni-zvake-test");
  await cp.waitForSelector("#productRoot [data-add]");
  check(/Automobilio kvapas VANOR/.test(await cp.locator("#productRoot").textContent()), "v46: žvakės puslapyje - tas pats kvapas automobiliui");
  await open(cp, "http://localhost:4187/automobiliu-kvapai");
  await cp.waitForSelector("#shopGrid .card, .grid .card");
  await cp.screenshot({ path: path.join(verify, "v46-car-list.png") });
  check((await cp.locator("h1").first().textContent()).includes("Automobilių kvapai"), "v46: kategorijos puslapis „Automobilių kvapai“");
  await open(cp, "http://localhost:4187/en/car-diffusers/automobilio-kvapas-test");
  await cp.waitForSelector("#productRoot [data-demo]");
  check((await cp.locator("#productRoot .pbDemo .demoStep").count()) === 4, "v46 EN: /en/car-diffusers - 4 žingsniai");
  await cp.context().close();
  serverC.close();
}
// ── v36 + v40: parduotuvė be kvepalų (visi kvepalai paslėpti) - „Kvapai“ pagal lytį, be mėginukų / rinkinio / testo;
// v40: „Atrasti“ - tik kvapo rinkiniai (bendra nuotrauka, varnelės, pakopų nuolaida), nuolaidos krepšelyje, dovana, kodas ──
{
  const fam = cat.families[0].id;
  const base = cat.products.find(p => p.id === "vanor");
  const mk = o => ({ ...structuredClone(base), images: [], sample: 0, badge: null, reviews: [], family: fam, ...o });
  const noCat = structuredClone(cat);
  noCat.products.forEach(p => (p.visible = false));
  noCat.scents = [
    { id: "testore", name: "TESTORE" },
    { id: "unore", name: "UNORE" }
  ];
  const her = { scent: "testore", inspired: "Chanel - Coco Test", gender: "moterims" };
  const him = { scent: "unore", inspired: "Dior - Homme Test", gender: "vyrams" };
  noCat.products.push(
    mk({ id: "zvake-testore", name: "TESTORE", type: "zvakes", sizes: [{ ml: 180, price: 14.99, unit: "g" }], rank: 400, ...her }),
    mk({ id: "difuzorius-testore", name: "Difuzorius TESTORE", type: "difuzoriai", sizes: [{ ml: 100, price: 16.99 }], rank: 401, ...her }),
    mk({ id: "purskiklis-testore", name: "Namų purškiklis TESTORE", type: "purskikliai", sizes: [{ ml: 250, price: 12.99 }], rank: 402, ...her }),
    mk({ id: "purskiklis-unore", name: "Namų purškiklis UNORE", type: "purskikliai", sizes: [{ ml: 250, price: 12.99 }], rank: 403, ...him }),
    mk({ id: "aliejus-unore", name: "Aromatinis aliejus UNORE", type: "aliejai", sizes: [{ ml: 10, price: 6.99 }], rank: 404, ...him })
  );
  // v40: nuolaidos (lentelė promotions): kvapo rinkinys, dovana prie pirkinio, nuolaidos kodas (viešai nematomas)
  const SET_PROMO = { id: "kvapo-rinkinys", kind: "tiers", name: "Kvapo rinkinys", label: "Kvapo rinkinys", rule: { group: "scent", distinct: "product", tiers: [{ n: 2, pct: 5 }, { n: 3, pct: 10 }, { n: 4, pct: 15 }, { n: 5, pct: 20 }] }, i18n: { en: { label: "Scent set" } } };
  const GIFT_PROMO = { id: "dovana-test", kind: "gift", name: "Aliejus dovanų", label: "Aliejus dovanų", rule: { needs: ["zvakes", "purskikliai"], choices: { types: ["aliejai"] }, qty: 1 } };
  const CODE_PROMO = { id: "kodas-test", kind: "percent", name: "Kodas", label: "Nuolaidos kodas", code: "TEST10", stack: true, rule: { pct: 10 } };
  noCat.promos = [SET_PROMO, GIFT_PROMO];
  const noFile = path.join(verify, "catalog-noperf.json");
  fs.writeFileSync(noFile, JSON.stringify(noCat));
  const siteN = path.join(verify, "site-noperf");
  build(siteN, { CATALOG: noFile });
  const serverN = await startServer(siteN, 4185);
  const { page: np, sb: nsb } = await newPage(siteN, { width: 430, height: 932 }, { ...noCat, promos: [SET_PROMO, GIFT_PROMO, CODE_PROMO] });
  const N = "http://localhost:4185/";
  const noHScroll = () => np.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  const unit = (id, price, type) => ({ key: id, id, qty: 1, price, type, scent: "testore", cats: [] });
  const expect = (...ls) => priceCart(ls, [normPromo(SET_PROMO)]);
  await open(np, N);
  await np.waitForSelector("#homeDiscover .setCard .setShot");
  check(
    (await np.locator("#homeDiscover .setCard").count()) === 2 &&
      (await np.locator("#homeDiscover .setCard").first().locator(".setShot").count()) === 3 &&
      (await np.locator('#hdrNav a[href="meginukai"], #hdrNav [data-quiz], footer a[href="meginukai"], a[href="originalai"], a[href="kambariu-gidas"]').count()) === 0,
    "v40 pradžia: „Atrasti“ - tik kvapo rinkiniai (bendra nuotrauka); be originalų, kambarių gido, mėginukų"
  );
  await np.click("#menuBtn");
  await np.waitForSelector("#drawer .navTiles");
  check(
    (await np.locator("#drawer .navTiles a").evaluateAll(a => a.map(x => x.getAttribute("href")))).join() === "rinkiniai,bestselleriai,visos-prekes?rikiuoti=new" &&
      (await np.locator("#drawer [data-quiz], #drawer [data-disc], #drawer a[href='meginukai']").count()) === 0 &&
      (await np.locator("#drawer .mHead").allTextContents()).includes("Kvapai"),
    "v40 meniu: „Kvapai“ (lytis), plytelės - kvapo rinkiniai, populiariausi, naujienos"
  );
  await open(np, N + "kvepalai?q=test");
  await np.waitForSelector("#shopGrid");
  check(new URL(np.url()).pathname === "/visos-prekes" && new URL(np.url()).searchParams.get("q") === "test", "v36: /kvepalai nukreipiama į „Visos prekės“ (paieška išlieka)");
  await open(np, N + "moterims");
  await np.waitForSelector("#shopGrid .card");
  check(
    (await np.locator("#shopTitle").textContent()) === "Kvapai moterims" &&
      (await np.locator("#shopGrid .card").count()) === 3 &&
      (await np.locator('#shopGrid a[href^="kvepalai/"]').count()) === 0,
    "v36 „Kvapai moterims“: namų kvapai pagal originalo lytį, be kvepalų"
  );
  for (const old of ["originalai", "kambariu-gidas"]) {
    await open(np, N + old);
    await np.waitForSelector("#dcSets .setCard");
  }
  check(new URL(np.url()).pathname === "/rinkiniai", "v40: seni „Pagal originalą“ ir „Kambarių gidas“ nukreipiami į kvapo rinkinius");
  await open(np, N + "rinkiniai");
  await np.waitForSelector("#dcSets .setCard");
  const allSets = await np.locator("#dcSets .setCard").count();
  const upTo = await np.locator('#dcSets .setCard[href="rinkiniai/testore"] .setCardSave').textContent();
  await np.click('[data-dc-gender="vyrams"]');
  check(
    allSets === 2 && (await np.locator("#dcSets .setCard:not([hidden])").count()) === 1 && (await np.locator("#dcSets .setCard:not([hidden]) .setCardName").textContent()) === "UNORE" && upTo.includes("-10") && (await noHScroll()),
    `v40 kvapo rinkiniai: du rinkiniai, „iki -10 %“ (${upTo}), „Vyrams“ - tik UNORE, be horizontalaus slinkimo`
  );
  await open(np, N + "rinkiniai/testore");
  await np.waitForSelector(".setPage [data-set-add]");
  // v54: „Aromato rinkinys“ (v72m - virš pavadinimo), pavadinimas ir originalas - virš nuotraukos; natos - prekės puslapio blokas (segmentai)
  check(
    await np.evaluate(() => {
      const y = s => document.querySelector(`.setPage ${s}`)?.getBoundingClientRect().top ?? -1;
      return (
        y(".setHead .setEyebrow") >= 0 &&
        y(".setHead .setEyebrow") < y(".setHead .pdH1") &&
        y(".setHead .pdH1") < y(".setHero") &&
        !document.querySelector(".setPage .setLead, .setPage .setIngr") &&
        (!document.querySelector(".setPage .setNotes") || !!document.querySelector(".setPage .setNotes .pbNotes"))
      );
    }),
    "v54 rinkinys: „Aromato rinkinys“ → pavadinimas → originalas virš nuotraukos; natos - kaip prekės puslapyje, be natų žodžiais"
  );
  const money = sel => np.locator(sel).textContent().then(x => x.replace(/\s/g, ""));
  const e3 = expect(unit("z", 1499, "zvakes"), unit("d", 1699, "difuzoriai"), unit("p", 1299, "purskikliai"));
  const picks = await np.locator("[data-set-pick]:checked").count();
  const shots3 = await np.locator(".setHero .setShot:not(.off)").count();
  const on3 = await np.locator(".setLadder li.on").getAttribute("data-tier");
  const tot3 = await money("[data-set-total]");
  await np.locator('.setItem[data-set-item="difuzorius-testore"] .setCheck').click();
  await np.waitForTimeout(100);
  const e2 = expect(unit("z", 1499, "zvakes"), unit("p", 1299, "purskikliai"));
  const tot2 = await money("[data-set-total]");
  check(
    picks === 3 && shots3 === 3 && on3 === "3" && tot3 === eur(e3.total / 100) && e3.discount > 0,
    `v40 rinkinys: 3 formos pažymėtos, bendroje nuotraukoje 3 prekės, pakopa -10 %, suma ${tot3}`
  );
  check(
    (await np.locator("[data-set-count]").textContent()) === "Pasirinkti 2 gaminiai" &&
      (await np.locator(".setHero .setShot.off").count()) === 1 &&
      (await np.locator(".setLadder li.on").getAttribute("data-tier")) === "2" &&
      tot2 === eur(e2.total / 100) &&
      (await np.locator("[data-set-msg]").textContent()).includes("Pridėkite dar 1 gaminį - gausite -10 %"),
    `v40 rinkinys: atžymėjus - nuotraukoje be tos prekės, pakopa -5 %, suma ${tot2}, „Pridėkite dar…“`
  );
  await np.locator('.setItem[data-set-item="zvake-testore"] .setItemGo').click();
  await np.waitForSelector("#productRoot .setBack");
  const backHref = await np.locator(".setBackLink").getAttribute("href");
  const inSet = await np.locator("[data-set-toggle]").isChecked();
  await np.locator(".setBackPick").click();
  await np.locator(".setBackLink").click();
  await np.waitForSelector(".setPage [data-set-add]");
  check(
    backHref === "rinkiniai/testore" && inSet && (await np.locator("[data-set-pick]:checked").count()) === 1 && (await np.locator('[data-set-pick="zvake-testore"]').isChecked()) === false,
    "v40 rinkinys → prekė: „Atgal į rinkinį“, varnelė „Rinkinyje“ - nuėmus, rinkinyje prekė nepažymėta"
  );
  await np.locator('.setItem[data-set-item="zvake-testore"] .setCheck').click();
  await np.click("[data-set-add]");
  await np.waitForTimeout(300);
  const cart = await np.evaluate(() => JSON.parse(localStorage.getItem("vaidore_cart_v1") || "[]").map(l => l.id).sort().join());
  check(cart === "purskiklis-testore,zvake-testore" && (await noHScroll()), "v40 rinkinys: „Į krepšelį“ įdeda pasirinktas formas");
  await open(np, N + "krepselis");
  await np.waitForSelector("#cartRoot .sumDisc");
  check(
    (await np.locator("#cartRoot .sumDisc span").first().textContent()) === "Kvapo rinkinys" &&
      (await money("#cartRoot .sumDisc b")) === `-${eur(e2.discount / 100)}` &&
      (await np.locator("#cartRoot .line .lineTag").count()) >= 2,
    `v40 krepšelis: „Kvapo rinkinys“ -${eur(e2.discount / 100)}, eilutėse - nuolaidos žymos`
  );
  await np.click("#cartRoot [data-gift-pick]");
  await np.waitForSelector('#sheetBody [data-gift-add="aliejus-unore"]');
  await np.click('#sheetBody [data-gift-add="aliejus-unore"]');
  await np.waitForSelector("#cartRoot .line.isGift");
  const giftLine = await np.evaluate(() => JSON.parse(localStorage.getItem("vaidore_cart_v1") || "[]").find(l => l.gift));
  check(giftLine?.id === "aliejus-unore" && giftLine.gift === "dovana-test" && (await np.locator("#cartRoot .line.isGift").textContent()).includes("Nemokamai"), "v40 dovana: žvakė + purškiklis - aliejus dovanų (pasirenkama, 0 €)");
  await np.fill("#cartRoot [data-code-form] input", "test10");
  await np.click("#cartRoot [data-code-form] button");
  await np.waitForSelector("#cartRoot .codeBox.on");
  const disc = await np.locator("#cartRoot .sumDisc").allTextContents();
  check(
    (await np.locator("#cartRoot .codeChip").textContent()).includes("TEST10") && disc.length === 2 && disc[1].includes("Nuolaidos kodas") && nsb.calls.some(c => c.name === "promo"),
    "v40 nuolaidos kodas: „test10“ → TEST10, -10 % papildomai (tikrina serveris)"
  );
  await np.click("#cartRoot [data-step='-1'] >> nth=0");
  await np.waitForTimeout(300);
  const left = await np.evaluate(() => JSON.parse(localStorage.getItem("vaidore_cart_v1") || "[]").map(l => l.id).sort().join());
  check(!left.includes("aliejus-unore"), `v40 dovana: sąlyga nebeįvykdyta - dovana pašalinama (${left})`);
  await open(np, N + "zvakes/zvake-testore");
  await np.waitForSelector("#productRoot .dcSetLink");
  {
    // v68d: po „Į krepšelį“ - be kvapo rinkinio nuolaidos blokelio (nuoroda į rinkinį), kitos nuolaidos (dovana, kodas) lieka
    const v = [await np.locator("#productRoot .dcSetLink").getAttribute("href"), await np.locator('#productRoot .promoNotes a[href^="rinkiniai"]').count(), await np.locator("#productRoot .setBack").count()];
    check(v[0] === "rinkiniai/testore" && !v[1] && !v[2], `v40 prekės puslapyje - nuoroda į viso kvapo rinkinį, be rinkinio nuolaidos blokelio ir „Atgal į rinkinį“ (${v.join(", ")})`);
  }
  // v60: viso kvapo rinkinio pasiūlymas - atskiras blokas po straipsniu (ne formų sąraše; v72l - be satino ir rėmelio), „Aromato rinkinys“ ir
  // nuolaida (rinkinio + įvesto kodo), pavadinimas, kas įeina, „Visi N gaminiai“, kaina su nuolaida; susietų prekių
  // antraštė - kaip „Kvapo natos“
  {
    await np.locator("#productRoot .pdKit").scrollIntoViewIfNeeded();
    const kit = await np.evaluate(() => {
      const k = document.querySelector("#productRoot .pdKit");
      const art = document.querySelector("#productRoot article.pd");
      const font = el => el && ["fontSize", "fontWeight", "fontFamily", "letterSpacing"].map(x => getComputedStyle(el)[x]).join();
      const tx = el => (el?.textContent || "").replace(/\s+/g, " ").trim();
      return {
        outside: !!k && !art.contains(k) && !!(art.compareDocumentPosition(k) & Node.DOCUMENT_POSITION_FOLLOWING),
        eye: tx(k.querySelector(".pdKitEye")),
        name: tx(k.querySelector(".pdKitName")),
        li: [...k.querySelectorAll(".pdKitLi > span")].map(tx).join(),
        count: tx(k.querySelector(".pdKitPrice small")),
        total: tx(k.querySelector(".pdKitSum b")).replace(/\s/g, ""),
        was: tx(k.querySelector(".pdKitSum s")).replace(/\s/g, ""),
        cta: tx(k.querySelector(".pdKitCta")),
        shots: k.querySelectorAll(".setShot:not(.off)").length,
        same: font(document.querySelector("#productRoot .pdForms .pdLabel")) === font(document.querySelector("#productRoot .pdStory .pbT"))
      };
    });
    check(
      kit.outside && /^Aromato rinkinys-\d+ %$/.test(kit.eye) && kit.name === "TESTORE" && kit.li === "Namų kvapų difuzorius,Kvapni žvakė,Namų purškiklis" &&
        kit.count === "Visi 3 gaminiai" && kit.was === eur(44.97) && Number(kit.eye.match(/(\d+) %/)[1]) === Math.round(100 - (parseFloat(kit.total.replace(",", ".")) / 44.97) * 100) &&
        kit.cta === "Peržiūrėti rinkinį" && kit.shots === 3 && kit.same && (await noHScroll()),
      `v60: rinkinio pasiūlymas po straipsniu - ${kit.eye} · ${kit.name} · ${kit.li} · ${kit.count} · ${kit.was} → ${kit.total}; antraštė kaip „Kvapo natos“ (${kit.same})`
    );
  }
  await open(np, N + "en/scent-sets");
  await np.waitForSelector("#dcSets .setCard");
  check((await np.locator(".setsHead h1").textContent()) === "Scent sets" && fs.existsSync(P(siteN, "rinkiniai/testore.html")) && !fs.existsSync(P(siteN, "meginukai.html")), "v36 EN „Scent sets“; statiniai puslapiai - rinkiniai, be mėginukų");
  await np.context().close();
  serverN.close();
}
// ── v59: DPD paštomatai Latvijai ir Estijai - krepšelyje sąrašas kaip Lietuvoje (fixtures - tikrų dpd.com puslapių ištraukos) ──
{
  const fx = cc => path.join(root, `tools/fixtures/dpd-${cc}.html`);
  const siteD = path.join(verify, "site-dpd");
  build(siteD, { CATALOG: shopFile, DPD: "1", DPD_MIN: "1", DPD_LT_FILE: fx("lt"), DPD_LV_FILE: fx("lv"), DPD_EE_FILE: fx("ee") });
  const dj = JSON.parse(fs.readFileSync(path.join(siteD, "data", "dpd.json"), "utf8")).list;
  const nOf = cc => dj.filter(r => r[4] === cc).length;
  check(nOf("LT") === 6 && nOf("LV") === 10 && nOf("EE") === 8 && /VAIDORE_DPD_CC="LT,LV,EE,PL"/.test(fs.readFileSync(P(siteD, "index.html"), "utf8")), `v59 surinkimas: DPD paštomatai LT ${nOf("LT")}, LV ${nOf("LV")}, EE ${nOf("EE")} viename sąraše`);
  const serverD = await startServer(siteD, 4188);
  const D = "http://localhost:4188/";
  const { page: dp } = await newPage(siteD, { width: 430, height: 932 }, shopCat);
  const lockerRows = () => dp.locator("#lkRes [data-lk-pick]").evaluateAll(bs => bs.map(b => b.textContent.replace(/\s+/g, " ").trim()));
  const pickDpd = async cc => {
    await dp.evaluate(c => {
      localStorage.setItem("vaidore_cart_v1", JSON.stringify([{ id: "vanor", ml: 33, qty: 1 }]));
      localStorage.setItem("vaidore_ship_v1", JSON.stringify({ country: c, method: null, locker: null }));
    }, cc);
    await open(dp, D + "krepselis");
    await dp.waitForSelector("#cartRoot [data-line]");
    if (await dp.locator('#cartRoot [data-ship-kind="locker"]').count()) await dp.click('#cartRoot [data-ship-kind="locker"]');
    await dp.click('#cartRoot [data-ship="dpd-locker"]');
    if (!(await until(() => dp.locator("#lkIn").isVisible(), 1200))) await dp.click("#cartRoot [data-lk-toggle]");
    await dp.waitForSelector("#lkRes [data-lk-pick]");
  };
  const typeFind = async (q, n) => {
    await dp.fill("#lkIn", q);
    await until(async () => (await dp.locator("#lkRes [data-lk-pick]").count()) === n, 1500);
    return lockerRows();
  };
  const ship = () => dp.evaluate(() => JSON.parse(localStorage.getItem("vaidore_ship_v1")));

  await open(dp, D);
  await pickDpd("LV");
  let rows = await lockerRows();
  check(
    rows.length === 10 && rows.every(r => !/Vilnius|Tallinn/.test(r)) && rows.some(r => /Paku Skapis Akropole/.test(r)) && (await dp.getAttribute("#lkIn", "placeholder")) === "Miestas, gatvė ar parduotuvė",
    `v59 LV: DPD paštomatai - visas Latvijos sąrašas (${rows.length}), paieška, ne įrašymas ranka`
  );
  rows = await typeFind("riga", 4);
  check(rows.length === 4 && rows.every(r => /Rīga/.test(r)), `v59 LV: paieška „riga“ randa „Rīga“ (be diakritikų, ${rows.length})`);
  await typeFind("akropole", 1);
  await dp.click("#lkRes [data-lk-pick] >> nth=0");
  await until(async () => (await dp.locator("#cartRoot .dPicked").count()) === 1);
  let s = await ship();
  check(
    s.method === "dpd-locker" && s.locker?.carrier === "dpd" && s.locker.cc === "LV" && s.locker.name === "Paku Skapis Akropole" && s.locker.addr === "Latgales iela 257" && s.locker.city === "Rīga" && /Paku Skapis Akropole/.test(await dp.locator("#cartRoot .dPicked").textContent()),
    "v59 LV: pasirinktas paštomatas - kortelė su DPD ženklu, išsaugotas (pavadinimas, adresas, miestas)"
  );
  await dp.screenshot({ path: path.join(verify, "v59-dpd-lv.png") });

  await pickDpd("EE");
  rows = await lockerRows();
  check(rows.length === 8 && rows.every(r => !/Rīga|Vilnius/.test(r)), `v59 EE: DPD paštomatai - visas Estijos sąrašas (${rows.length})`);
  rows = await typeFind("tallinn", 2);
  check(rows.length === 2 && rows.every(r => /Tallinn/.test(r)), `v59 EE: paieška „tallinn“ (${rows.length})`);
  await typeFind("kristiine", 1);
  await dp.click("#lkRes [data-lk-pick] >> nth=0");
  await until(async () => (await dp.locator("#cartRoot .dPicked").count()) === 1);
  s = await ship();
  check(s.locker?.cc === "EE" && s.locker.zip === "EE90002" && s.locker.addr === "Endla 45" && s.locker.city === "Tallinn", "v59 EE: pasirinktas paštomatas su DPD numeriu (EE90002)");

  await pickDpd("LT");
  rows = await lockerRows();
  check(rows.length === 6 && rows.some(r => /Vilnius/.test(r)) && rows.every(r => !/Rīga|Tallinn/.test(r)), `v59 LT: Lietuvos DPD paštomatai - kaip anksčiau (${rows.length})`);
  await dp.context().close();
  serverD.close();
}

// v71: augimo įrankiai (administravime Rinkodara → Augimo įrankiai; 42-growth.js, src/public/growth.js) - vertės eilutė,
// slapukų sutikimas (be iššokančio lango, be sutikimo - jokių Google / Meta užklausų), pasiūlymas mini krepšelyje, prilipusi
// pirkimo juosta telefone, socialiniai tinklai ir slapukų nuoroda poraštėje, talpa kortelėse, sveikinimo nuolaida, prekių srautas
{
  console.log("\n- augimo įrankiai (v71) -");
  const gCat = structuredClone(shopCat);
  // v71b: testų serveris - lietuvių rinka (vaidore.lt, markets-test.json), todėl nustatymai - rinkai „lt“
  gCat.settings.growth = {
    markets: {
      lt: {
        tools: {
          usp: { on: true, lt: ["", "Išsiunčiame greitai", ""] },
          social: { on: true, instagram: "https://instagram.com/vaidore", facebook: "javascript:alert(1)", tiktok: "https://tiktok.com/@vaidore" },
          cardSize: { on: true },
          tags: { on: true, consent: "basic" },
          feed: { on: true },
          welcome: { on: true, promo: "w1", pct: 10 }
        },
        ids: { ga4: "G-TEST1234", metaPixel: "1234567" }
      }
    }
  };
  const gFile = path.join(verify, "catalog-growth.json");
  fs.writeFileSync(gFile, JSON.stringify(gCat));
  const siteG = path.join(verify, "site-growth");
  build(siteG, { CATALOG: gFile });
  const serverG = await startServer(siteG, 4191);
  const G = "http://localhost:4191/";
  const idx = fs.readFileSync(P(siteG, "index.html"), "utf8");
  const feed = fs.existsSync(P(siteG, "feed/google.xml")) ? fs.readFileSync(P(siteG, "feed/google.xml"), "utf8") : "";
  check(/window\.VD_GROWTH=\{[^<]*"ga4":"G-TEST1234"/.test(idx) && /<script defer src="growth\.js\?v=\d+"><\/script>/.test(idx) && fs.existsSync(path.join(siteG, "growth.js")) && !/src="growth\.js/.test(fs.readFileSync(P(siteA, "index.html"), "utf8")), "v71: matavimas - tik įjungus (growth.js ir nustatymai puslapio <head>)");
  check(/<g:id>/.test(feed) && /<g:price>\d+\.\d\d EUR<\/g:price>/.test(feed) && !fs.existsSync(P(siteA, "feed/google.xml")), "v71: prekių srautas feed/google.xml - tik įjungus");
  check(/growth\.js/.test(fs.readFileSync(P(siteG, "aciu.html"), "utf8")) && /vdTags\.event\("purchase"/.test(fs.readFileSync(P(siteG, "aciu.html"), "utf8")), "v71: padėkos puslapis - pirkimo įvykis (GA4, Google Ads, Meta)");
  for (const viewport of [{ width: 430, height: 932 }, { width: 1440, height: 900 }]) {
    const mobile = viewport.width < 800;
    const { page: gp } = await newPage(siteG, viewport, gCat);
    const ext = [];
    gp.on("request", r => /googletagmanager|connect\.facebook|facebook\.com\/tr/.test(r.url()) && ext.push(r.url()));
    await gp.route(/googletagmanager|facebook/, r => r.fulfill({ contentType: "application/javascript", body: "" }));
    await open(gp, G);
    await gp.waitForSelector("#homeUsp .grUsp li");
    const usp = await gp.locator("#homeUsp .grUsp li").allTextContents();
    check(usp.length === 3 && usp[1] === "Išsiunčiame greitai" && /nuo/.test(usp[2]), `v71 ${mobile ? "tel" : "pc"}: vertės eilutė po nuotrauka - 3 teiginiai (savas + numatyti): ${usp.join(" | ")}`);
    const uspBox = await gp.locator("#homeUsp .grUsp").boundingBox();
    check(uspBox && uspBox.height < (mobile ? 110 : 70), `v71 ${mobile ? "tel" : "pc"}: vertės eilutė kompaktiška (${Math.round(uspBox?.height || 0)} px)`);
    await gp.waitForSelector(".ckBar.in");
    check(!ext.length && (await gp.locator(".ckBar .ckBtn").count()) >= 3, `v71 ${mobile ? "tel" : "pc"}: slapukų juosta apačioje (3 mygtukai), kol nesutikta - Google / Meta neįkeliami`);
    await gp.locator(".ckBar .ckBtn", { hasText: /būtini/i }).click();
    await until(async () => !(await gp.locator(".ckBar.in").count()));
    const cons = await gp.evaluate(() => JSON.parse(localStorage.getItem("vaidore_consent_v1") || "null"));
    check(cons && cons.a === false && cons.m === false && !ext.length, `v71 ${mobile ? "tel" : "pc"}: „Tik būtini“ - įsiminta, matavimas neįkeltas`);
    const soc = await gp.locator("footer .grSocial a").evaluateAll(a => a.map(x => x.getAttribute("href")));
    check(soc.length === 2 && soc.every(h => h.startsWith("https://")) && (await gp.locator("footer [data-cookie-settings]").count()) === 1, "v71: poraštėje - socialiniai tinklai (tik https) ir „Slapukai“");
    await gp.locator("footer [data-cookie-settings]").click();
    await gp.waitForSelector(".ckBar.in");
    await gp.locator(".ckBar .ckBtn.ckPrimary").first().click();
    await until(async () => ext.length > 0);
    check(ext.some(u => /googletagmanager/.test(u)) && ext.some(u => /facebook/.test(u)), "v71: „Slapukai“ → „Priimti visus“ - įkeliami Google ir Meta");
    check((await gp.locator("#homeRails .cardPrice .cardSize").count()) > 0, "v71: kortelėse prie kainos - talpa");
    check(/10\s?% nuolaidą/.test((await gp.locator(".grNews").first().textContent().catch(() => "")) || ""), "v71: naujienlaiškis - sveikinimo nuolaida po įžanga");
    // Pasiūlymas mini krepšelyje
    await open(gp, G + `zvakes/${CANDLE.id}`);
    await gp.waitForSelector("#productRoot [data-add]");
    if (mobile) check(await until(async () => (await gp.locator("#buyBar.show").count()) === 1), "v71 tel: prilipusi „Į krepšelį“ juosta - nuo pat pradžių");
    await gp.click("#productRoot [data-add]");
    await gp.waitForSelector(".mini .grUp [data-gr-add]");
    const before = await gp.evaluate(() => JSON.parse(localStorage.getItem("vaidore_cart_v1") || "[]").length);
    await gp.click(".mini .grUp [data-gr-add]");
    await until(async () => (await gp.evaluate(() => JSON.parse(localStorage.getItem("vaidore_cart_v1") || "[]").length)) === before + 1);
    check((await gp.evaluate(() => JSON.parse(localStorage.getItem("vaidore_cart_v1") || "[]").length)) === before + 1, "v71: mini krepšelyje - pasiūlymas su „+“ įdeda prekę");
    await gp.context().close();
  }
  serverG.close();
}
// v73: Lenkijos rinka (vaidore.pl, markets-test.json) - lenkų kalba be priešdėlio, kainos zł (EUR × 4,449, ,99),
// pristatymas Lenkijoje (DPD), teisiniai puslapiai lenkiškai, apmokėjimas - lang pl, rinka pl
{
  console.log("\n- Lenkijos rinka (v73) -");
  const plIdx = fs.readFileSync(P(siteA, "pl/index.html", "pl"), "utf8");
  check(
    /<html lang="pl"/.test(plIdx) && /hreflang="pl-PL" href="https:\/\/vaidore\.pl"/.test(plIdx) && /hreflang="en-PL" href="https:\/\/vaidore\.pl\/en"/.test(plIdx) && /\d,99\szł/.test(plIdx),
    "v73: vaidore.pl pradžia - lang=pl, hreflang pl-PL / en-PL, kainos zł"
  );
  const reg = fs.existsSync(P(siteA, "pl/regulamin.html", "pl")) ? fs.readFileSync(P(siteA, "pl/regulamin.html", "pl"), "utf8") : "";
  check(/Regulamin/.test(reg) && /odstąpienia/i.test(reg) && /BLIK/.test(reg) && !/\{\{/.test(reg), "v73: regulamin lenkiškai (odstąpienie, BLIK, be neužpildytų {{…}})");
  check(
    ["pl/polityka-prywatnosci.html", "pl/dziekujemy.html", "pl/koszyk.html", `pl/swiece/${CANDLE.id}.html`, "en/index.html"].every(f => fs.existsSync(P(siteA, f, "pl"))),
    "v73: polityka prywatności, dziękujemy, koszyk, świeca ir /en - rinkos medyje"
  );
  const { page: pp, sb: psb } = await newPage(siteA, { width: 430, height: 932 }, shopCat);
  await open(pp, A + "?market=pl");
  await pp.waitForSelector("#homeRails .cardPrice");
  check(
    (await pp.evaluate(() => document.documentElement.lang)) === "pl" && /zł/.test(await pp.locator("#homeRails .cardPrice").first().textContent()),
    "v73 tel: programėlė lenkiškai, kainos zł"
  );
  await open(pp, A + `swiece/${CANDLE.id}`);
  await pp.waitForSelector("#productRoot [data-add]");
  const plPrice = (await pp.locator("#productRoot .pdPriceRow").first().textContent()) || "";
  check(/65,99\s?zł/.test(plPrice) && /Dodaj do koszyka/.test(await pp.locator("#productRoot [data-add]").first().textContent()), `v73 tel: świeca 14,90 € → 65,99 zł, „Dodaj do koszyka“ (${plPrice.replace(/\s+/g, " ").trim()})`);
  await pp.click("#productRoot [data-add]");
  await open(pp, A + "koszyk");
  await pp.waitForSelector("#cartRoot [data-line]");
  const cartTxt = await pp.locator("#cartRoot").textContent();
  check(/Polska/.test(cartTxt) && (await pp.locator("#cartRoot [data-ship-kind]").count()) === 2, "v73 tel: krepšelis - šalis Polska, Atsiėmimo punktas / Kurjeris");
  // v73b: vienos šalies rinka - šalis parinkta ir nekeičiama
  check((await pp.locator("#cartRoot [data-ship-country]").count()) === 0 && /Polska/.test(await pp.locator("#cartRoot .dFixed").textContent()), "v73b tel: krepšelis - šalis Polska fiksuota (be pasirinkimo)");
  // v73b: DPD Pickup Lenkijoje - automatas pasirenkamas iš oficialaus DPD sąrašo (data/dpd-pl.json)
  await pp.click('#cartRoot [data-ship-kind="locker"]');
  await pp.waitForSelector('#cartRoot [data-ship="dpd-locker"]');
  if ((await pp.locator('#cartRoot [data-ship="dpd-locker"]').getAttribute("aria-checked")) !== "true") await pp.click('#cartRoot [data-ship="dpd-locker"]');
  await pp.waitForSelector("#lkIn");
  if (!(await pp.locator("#lkIn").isVisible())) await pp.click("#cartRoot [data-lk-toggle]");
  await pp.fill("#lkIn", "warszawa reymonta");
  await pp.waitForSelector("#lkRes [data-lk-pick]");
  check((await pp.locator("#lkRes [data-lk-pick]").count()) === 1 && /PL85681/.test(await pp.locator("#lkRes").textContent()), "v73b tel: DPD automatai Lenkijoje - paieška sąraše (Warszawa, PL85681)");
  await pp.click("#lkRes [data-lk-pick]");
  await pp.waitForSelector("#cartRoot .dPicked");
  check(/Reymonta/.test(await pp.locator("#cartRoot .dPicked").textContent()) && /Warszawa/.test(await pp.locator("#cartRoot .dPicked").textContent()), "v73b tel: DPD automatas Lenkijoje pasirinktas");
  await pp.click('#cartRoot [data-ship-kind="courier"]');
  await pp.waitForSelector('#cartRoot [data-ship="dpd"]');
  check(/53,99\s?zł/.test(await pp.locator('#cartRoot [data-ship="dpd"]').textContent()), "v73 tel: DPD kurjeris - 53,99 zł");
  // vienintelis kurjeris pasirenkamas pats (v42c); paspaudus dar kartą - atžymima (v56)
  if ((await pp.locator('#cartRoot [data-ship="dpd"]').getAttribute("aria-checked")) !== "true") await pp.click('#cartRoot [data-ship="dpd"]');
  await pp.click("#payBtn");
  check(await until(() => psb.calls.some(c => c.name === "checkout")), "v73 tel: apmokėjimas - serveriui siunčiama");
  const plCk = psb.calls.filter(c => c.name === "checkout").pop();
  check(plCk?.body.lang === "pl" && plCk?.body.market === "pl" && plCk?.body.shipping?.country === "PL" && plCk?.body.shipping?.method === "dpd", `v73 tel: apmokėjimas - lang pl, rinka pl, šalis PL, DPD (${JSON.stringify({ lang: plCk?.body.lang, market: plCk?.body.market, cc: plCk?.body.shipping?.country })})`);
  await pp.context().close();
}
// v76: Kvapų gidas (kvapu-gidas / scent-guide / przewodnik-zapachow) - paieška, filtrai, būsena adrese, SEO puslapis
{
  console.log("\n- Kvapų gidas (v76) -");
  const gHtml = fs.readFileSync(P(siteA, "kvapu-gidas.html"), "utf8");
  check(
    /<div class="ssr" id="ssr">[\s\S]*VANOR/.test(gHtml) && /"@type":"ItemList"/.test(gHtml) && /hreflang="en"[^>]*scent-guide/.test(gHtml) && !/Tom Ford/.test(gHtml.match(/<title>[^<]*/)[0]),
    "v76: statinis gido puslapis - turinys be JS, ItemList, hreflang, title be originalų ženklų"
  );
  check(sitemap.includes("kvapu-gidas"), "v76: gidas - sitemap.xml");
  const { page: gp } = await newPage(siteA, { width: 390, height: 844 }, shopCat);
  await open(gp, A + "kvapu-gidas");
  await gp.waitForSelector("#gdList .gdItem");
  const all = await gp.locator("#gdList .gdItem:not([hidden])").count();
  check(all >= 10 && /Įkvėpta/.test(await gp.locator("#gdList .gdItem").first().textContent()), `v76 tel: gide visi kvapai su „Įkvėpta …“ (${all})`);
  await gp.fill("#gdQ", "aventus");
  await gp.waitForFunction(() => document.querySelectorAll("#gdList .gdItem:not([hidden])").length === 1);
  check(/VENTOR/i.test(await gp.locator("#gdList .gdItem:not([hidden])").first().textContent()) && /q=aventus/.test(await gp.evaluate(() => new Promise(r => setTimeout(() => r(location.search), 400)))), "v76 tel: paieška pagal originalą (Aventus → VENTOR), būsena adrese ?q=");
  await gp.fill("#gdQ", "vanile");
  await gp.waitForFunction(() => document.querySelectorAll("#gdList .gdItem:not([hidden])").length >= 1 && !document.querySelector("#gdEmpty:not([hidden])"));
  const vanN = await gp.locator("#gdList .gdItem:not([hidden])").count();
  await gp.click('[data-gd-f="men"]');
  const menN = await gp.locator("#gdList .gdItem:not([hidden])").count();
  check(vanN >= 1 && menN <= vanN && (await gp.locator('[data-gd-f="men"]').getAttribute("aria-pressed")) === "true", `v76 tel: natos be diakritikų (vanile ${vanN}) + filtras „Jam“ kartu (${menN})`);
  await gp.fill("#gdQ", "aventuss");
  await gp.click('[data-gd-f="all"]');
  await gp.waitForSelector("#gdEmpty:not([hidden])");
  check(/Aventus/.test(await gp.locator("#gdEmpty .gdEmptyS").textContent()), "v76 tel: nieko nerasta - pasiūlymas „Gal turėjote omenyje Aventus?“");
  await open(gp, A + "kvapu-gidas?q=dior&f=men");
  await gp.waitForSelector("#gdList .gdItem");
  check((await gp.inputValue("#gdQ")) === "dior" && (await gp.locator('[data-gd-f="men"]').getAttribute("aria-pressed")) === "true" && /ARVEN/i.test(await gp.locator("#gdList .gdItem:not([hidden])").first().textContent()), "v76 tel: būsena iš adreso (?q=dior&f=men)");
  await gp.locator("#gdList .gdItem:not([hidden]) a.gdCard").first().click();
  await gp.waitForSelector("#productRoot .pdH1, #setRoot, .view.active[data-view=product]");
  check((await view(gp)) !== "info", "v76 tel: „Atrasti kolekciją“ - kvapo puslapis");
  await open(gp, A);
  await gp.waitForSelector("#homeGuide:not([hidden]) [data-gd-home]");
  await gp.fill("#homeGuide input", "sauvage");
  await gp.press("#homeGuide input", "Enter");
  await gp.waitForSelector("#gdList .gdItem");
  check((await gp.inputValue("#gdQ")) === "sauvage" && /ARVEN/i.test(await gp.locator("#gdList .gdItem:not([hidden])").first().textContent()), "v76 tel: pradžios blokas „Raskite savo kvapą“ → gidas su paieška");
  await open(gp, A + `zvakes/${CANDLE.id}`);
  await gp.waitForSelector("#productRoot .gdPdLink a");
  check((await gp.locator("#productRoot .gdPdLink a").getAttribute("href")) === "kvapu-gidas", "v76 tel: prekės puslapyje - nuoroda į kvapų gidą");
  await gp.context().close();
  const { page: gd } = await newPage(siteA, { width: 1440, height: 900 }, shopCat);
  await open(gd, A);
  await gd.waitForSelector("#homeRails .card");
  check((await gd.locator('.hdr a[href="kvapu-gidas"]').count()) >= 1 && (await gd.locator('footer a[href="kvapu-gidas"], .ftr a[href="kvapu-gidas"]').count()) >= 1, "v76 pc: gidas - meniu ir poraštėje");
  await open(gd, A + "en/scent-guide?q=sauvage");
  await gd.waitForSelector("#gdList .gdItem");
  check((await gd.evaluate(() => document.documentElement.lang)) === "en" && /Inspired by/.test(await gd.locator("#gdList .gdItem:not([hidden])").first().textContent()), "v76 pc: EN /scent-guide - „Inspired by“");
  await gd.context().close();
}
await browser.close();
serverA.close();
serverB.close();
check(!errors.length, `be JS klaidų${errors.length ? `: ${errors.slice(0, 5).join(" | ")}` : ""}`);
console.log(failed ? `\n${failed} patikrinimai nepavyko` : "\nNaršyklės testai praėjo");
process.exit(failed ? 1 : 0);
