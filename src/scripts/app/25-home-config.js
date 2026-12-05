// 25 - Pradžios puslapio turinys iš nustatymų (keičiamas administravimo skydelyje „Pradžia“, admin/pradzia):
//   settings.slides  - skaidrės (eilė = rodymo tvarka): { id, on, preset, image, imageM, focus, focusM, scene, product,
//                      eyebrow, title, text, cta, href, dark }. Nėra lauko - rodomos numatytosios trys (DEFAULT_SLIDES).
//                      Tušti tekstai imami iš šablono (preset): kainos ir pavadinimai visada tikri. Tekstas iš kelių
//                      eilučių - teiginiai su auksinėmis linijomis (kaip parfumada.lt), preset "claims".
//                      preset "photo" - „Tik nuotrauka“: tik image (kompiuteriui) ir / ar imageM (telefonui), nebūtina
//                      nuoroda href ir aprašymas title (tik skaitytuvams) - svetainė ant nuotraukos nieko neuždeda.
//   settings.tiles   - plytelės po skaidrėmis: { key, on, title, image, focus, dark }; key - kvepalai / difuzoriai /
//                      aliejai (prekių tipai) / moterims / vyrams / unisex / meginukai / rinkinys / naujienos /
//                      kat-<kategorijos id>. Nėra lauko - trys tipai. Plytelė be prekių nerodoma.
//   settings.slideSeconds - kas kiek sekundžių keičiasi skaidrės (0 - nesikeičia pačios).
//   settings.rails   - skyriai su produktais (karuselės, v15): { id, on, title, line, mode, rule, ids, limit, href }.
//                      mode "auto" - pagal taisyklę rule { type, gender, family, category, scent, sale,
//                      sort } (v19: seni time / season / occasion ignoruojami); "manual" - ids (pasirinkti produktai, ta tvarka). href: "" - automatiškai,
//                      "none" - be nuorodos, kitaip - adresas. Nėra lauko - DEFAULT_RAILS. Skyrius be produktų nerodomas.
// Fonas: įkelta nuotrauka (kompiuteriui ir, nebūtinai, telefonui; „focus“ - kuri vieta lieka matoma) arba Vaidore
// scena (24-stage.js) su pasirinkto kvapo buteliukais. dark - tamsi nuotrauka, tekstas ant jos baltas.
// Peržiūra: administravimo skydelis įkelia parduotuvę į <iframe> (?vdPreview=1) ir siunčia juodraštį postMessage.

const byRankAll = () => [...PRODUCTS].sort((a, b) => a.rank - b.rank);
const DEFAULT_SLIDES = [
  { id: "kolekcija", on: true, preset: "collection" },
  { id: "meginukai", on: true, preset: "samples" },
  { id: "dovana", on: true, preset: "gift" },
  { id: "teiginiai", on: true, preset: "claims" }
];
const DEFAULT_TILES = ["kvepalai", "difuzoriai", "zvakes", "aliejai", "purskikliai", "vaskai", "aromalempos", "automobiliu-kvapai", "elektriniai-difuzoriai"].map(key => ({ key, on: true }));
// Numatytieji skyriai - tokie pat kaip iki v15 (naujienos, moterims, vyrams, unisex, nuolaidos)
const DEFAULT_RAILS = [
  { id: "naujienos", on: true, title: t("rail.new"), line: "", mode: "auto", rule: { type: "kvepalai", sort: "new" }, limit: 8 },
  { id: "moterims", on: true, title: t("rail.women"), line: t("rail.womenLine"), mode: "auto", rule: { type: "kvepalai", gender: "moterims", sort: "rank" }, limit: 12 },
  { id: "vyrams", on: true, title: t("rail.men"), line: t("rail.menLine"), mode: "auto", rule: { type: "kvepalai", gender: "vyrams", sort: "rank" }, limit: 12 },
  { id: "unisex", on: true, title: t("rail.unisex"), line: t("rail.unisexLine"), mode: "auto", rule: { type: "kvepalai", gender: "unisex", sort: "rank" }, limit: 12 },
  { id: "nuolaidos", on: true, title: t("shop.sale.title"), line: t("rail.saleLine"), mode: "auto", rule: { sale: true, sort: "sale" }, limit: 12 }
];
const RAIL_SORTS = [
  ["rank", "Populiariausi"],
  ["new", "Naujausi"],
  ["price-asc", "Pigiausi"],
  ["price-desc", "Brangiausi"],
  ["sale", "Didžiausia nuolaida"]
];
const homeRails = () => (Array.isArray(SET.rails) ? SET.rails : DEFAULT_RAILS);
// Skyriaus produktai: pasirinkti ranka (ta tvarka, tik matomi) arba pagal taisyklę. Kiek rodyti - 1-RAIL_MAX
// (numatyta 12); railMatches - visi taisyklę atitinkantys (be ribos, administravimo santraukai).
const RAIL_MAX = 48;
function railLimit(r) {
  return Math.max(1, Math.min(RAIL_MAX, Math.round(Number(r.limit) || 12)));
}
function railProducts(r) {
  return r.mode === "manual" ? railMatches(r) : railMatches(r).slice(0, railLimit(r));
}
function railMatches(r) {
  if (r.mode === "manual") return (r.ids || []).map(id => BY_ID.get(id)).filter(p => p && p.visible !== false);
  const q = r.rule || {};
  const list = PRODUCTS.filter(
    p =>
      (!q.type || typeOf(p) === q.type) &&
      forGender(p, q.gender) &&
      (!q.family || p.family === q.family) &&
      (!q.category || (p.categories || []).includes(q.category)) &&
      (!q.scent || p.scent === q.scent) &&
      (!q.sale || (onSale(p) && inStock(p)))
  );
  const by = {
    rank: (a, b) => a.rank - b.rank,
    new: (a, b) => String(b.added).localeCompare(String(a.added)) || a.rank - b.rank,
    "price-asc": (a, b) => minPrice(a) - minPrice(b),
    "price-desc": (a, b) => minPrice(b) - minPrice(a),
    sale: (a, b) => salePct(b) - salePct(a) || a.rank - b.rank
  };
  return list.sort(by[q.sort] || by.rank);
}
// Paantraštė, kai administratorius jos neįrašė (v22) - pagal taisyklę; pakeičiama Vitrina → Skyriai → „Paantraštė“
const RAIL_LINES = {
  zvakes: t("railLine.zvakes"),
  difuzoriai: t("railLine.difuzoriai"),
  aliejai: t("railLine.aliejai"),
  "elektriniai-difuzoriai": t("railLine.elektriniai-difuzoriai"),
  purskikliai: t("railLine.purskikliai"),
  vaskai: t("railLine.vaskai"),
  aromalempos: t("railLine.aromalempos"),
  "automobiliu-kvapai": t("railLine.automobiliu-kvapai"),
  moterims: t("railLine.moterims"),
  vyrams: t("railLine.vyrams"),
  unisex: t("railLine.unisex"),
  kvepalai: t("railLine.kvepalai")
};
function railLine(r) {
  const q = r.rule || {};
  if (r.mode === "manual") return t("railLine.manual");
  if (q.sale) return t("rail.saleLine");
  if (q.sort === "new") return t("railLine.new");
  if (q.category) return L(CATEGORY.get(q.category), "description")?.split(/[.!?]/)[0] || t("nav.collection");
  return RAIL_LINES[q.type && q.type !== "kvepalai" ? q.type : q.gender || q.type || "kvepalai"] || "";
}
// „Peržiūrėti“ nuoroda: nustatyta ranka arba sudaroma iš taisyklės (tie patys filtrai kaip katalogo puslapyje);
// rankinis skyrius (v31f) - bendro tipo puslapis, mišrus - „Visos prekės“
function railHref(r) {
  if (r.href === "none") return "";
  if (r.href) return r.href;
  if (r.mode === "manual") {
    const types = new Set((r.ids || []).map(id => BY_ID.get(id)).filter(Boolean).map(typeOf));
    return types.size === 1 ? [...types][0] : "visos-prekes";
  }
  const q = r.rule || {};
  if (q.sale) return "nuolaidos";
  if (q.category) return `kategorija/${q.category}`;
  const base = q.gender && (!q.type || q.type === "kvepalai") ? q.gender : q.type || "kvepalai";
  const ps = new URLSearchParams();
  if (q.family) ps.set("seima", q.family);
  if (q.sort && q.sort !== "rank" && q.sort !== "sale") ps.set("rikiuoti", q.sort);
  const qs = ps.toString();
  return base + (qs ? `?${qs}` : "");
}

// Skaidrių šablonai - numatytieji tekstai ir scena (galioja, kol administratorius neįrašė savo)
const SLIDE_PRESETS = {
  // Tik nuotrauka: be kvapo ir be svetainės teksto (tekstas, jei reikia, - pačioje nuotraukoje); nuoroda - nebūtina
  photo: {
    name: "Tik nuotrauka",
    make() {
      return { scene: "collection", eyebrow: "", title: SET.shop || "Vaidore", text: "", cta: "", href: "" };
    }
  },
  collection: {
    name: "Kolekcija (kvapas)",
    make(p) {
      const h = SET.hero || {};
      return { scene: "collection", eyebrow: L(h, "eyebrow") || t("nav.collection"), title: L(p, "name"), text: L(p, "tagline"), cta: t("slide.discover", { name: L(p, "name") }), href: productUrl(p) };
    }
  },
  // Teiginiai su auksinėmis linijomis (kaip antroji parfumada.lt skaidrė): kiekviena teksto eilutė - atskiras teiginys.
  // Numatytieji - tik tikri parduotuvės nustatymai (mėginukai, išsiuntimas, nemokamas pristatymas, grąžinimas)
  claims: {
    name: "Teiginiai su linijomis",
    make() {
      return {
        scene: "collection",
        eyebrow: "",
        title: SET.shop || "Vaidore",
        text: [
          nb(t("slide.c1")),
          t("pd.dispatch", { d: nb(dispatchText()) }),
          t("nav.freeFrom", { price: eurShort(freeFrom()) }),
          nb(t("pd.returns", { n: SET.returnDays || 14 }))
        ].join("\n"),
        cta: shopHomeName(),
        href: shopHome()
      };
    }
  },
  samples: {
    name: "Mėginukai",
    make() {
      return {
        scene: "samples",
        eyebrow: nb(t("shop.samples.title")),
        title: t("slide.sTitle"),
        text: nb(SET.sampleCredit ? t("slide.sCredit", { price: eur(sampleFrom()) }) : t("slide.sText", { price: eur(sampleFrom()) })),
        cta: t("slide.sCta"),
        href: "meginukai"
      };
    }
  },
  gift: {
    name: "Dovana / rinkinys",
    make() {
      return DISC
        ? { scene: "gift", eyebrow: t("slide.gEyebrow"), title: L(DISC, "name"), text: nb(t("slide.gDisc", { n: DISC.count, price: eurShort(DISC.price) })), cta: t("slide.gDiscCta"), href: "rinkinys" }
        : { scene: "gift", eyebrow: t("slide.gEyebrow"), title: t("slide.gTitle"), text: t("slide.gText"), cta: t("slide.gCta"), href: shopHome() };
    }
  },
  custom: {
    name: "Sava skaidrė",
    make(p) {
      return { scene: "collection", eyebrow: "", title: L(p, "name"), text: "", cta: t("slide.view"), href: shopHome() };
    }
  }
};
// Skaidrės kvapas: nurodytas → nustatymų „hero“ kvapas → populiariausias
function slideProduct(s) {
  return BY_ID.get(s.product) || BY_ID.get(SET.hero?.product) || byRankAll()[0];
}
function slideDefaults(s) {
  const p = slideProduct(s);
  return (SLIDE_PRESETS[s.preset] || SLIDE_PRESETS.custom).make(p);
}
function resolveSlide(s) {
  if (s.preset === "photo") {
    const image = s.image || s.imageM;
    if (!image) return null;
    return {
      id: s.id,
      title: s.title || SET.shop || "Vaidore",
      href: s.href || "",
      image,
      imageM: s.imageM && s.image ? s.imageM : "",
      focus: s.focus || "50% 50%",
      focusM: s.focusM || s.focus || "50% 50%",
      dark: false,
      textless: true,
      list: []
    };
  }
  const p = slideProduct(s);
  if (!p) return null;
  const d = slideDefaults(s);
  const rest = byRankAll().filter(x => x !== p);
  const list = s.preset === "collection" || s.product ? [p, ...rest] : s.preset === "gift" ? rest.slice(2) : rest;
  return {
    id: s.id,
    eyebrow: s.eyebrow || d.eyebrow,
    title: s.title || d.title,
    text: s.text || d.text,
    cta: s.cta || d.cta,
    href: s.href || d.href,
    stage: s.scene || d.scene,
    list,
    image: s.image || "",
    imageM: s.imageM || "",
    focus: s.focus || "50% 50%",
    focusM: s.focusM || s.focus || "50% 50%",
    dark: !!s.dark
  };
}
function homeSlides() {
  const raw = Array.isArray(SET.slides) ? SET.slides : DEFAULT_SLIDES;
  return raw.filter(s => s && s.on !== false && mkTimeOk(s)).map(resolveSlide).filter(Boolean); // v71: rodymo laikas (nuo-iki)
}

// Plytelių šablonai: pavadinimas, adresas, scena, kvapai
function tilePreset(key) {
  const byRank = byRankAll();
  const of = g => byRank.filter(p => isPerfume(p) && forGender(p, g));
  // Prekių tipas - be įkeltos plytelės nuotraukos rodoma pirmos to tipo prekės nuotrauka
  if (TYPE.has(key)) {
    const list = byRank.filter(p => typeOf(p) === key);
    return { name: TYPE.get(key).name, href: key, stage: { kvepalai: "unisex", difuzoriai: "fresh", zvakes: "set", aliejai: "vials", "elektriniai-difuzoriai": "fresh", purskikliai: "fresh", vaskai: "set", aromalempos: "set", "automobiliu-kvapai": "vials" }[key], list, image: list.find(p => p.images?.[0])?.images[0] || "" };
  }
  if (key === "moterims" || key === "vyrams" || key === "unisex") {
    const st = { moterims: "women", vyrams: "men", unisex: "unisex" }[key];
    return { name: GENDER_NAME[key], href: key, stage: st, list: of(key) };
  }
  if ((key === "meginukai" || key === "rinkinys") && !PERF) return null; // v36: be kvepalų
  if (key === "meginukai") return { name: t("nav.samples"), href: "meginukai", stage: "vials", list: byRank.slice(3) };
  if (key === "rinkinys") return DISC ? { name: t("nav.sets"), href: "rinkinys", stage: "set", list: byRank.slice(6) } : null;
  if (key === "naujienos") {
    const fresh = [...PRODUCTS].sort((a, b) => String(b.added).localeCompare(String(a.added)));
    return { name: t("nav.new"), href: `${shopHome()}?rikiuoti=new`, stage: "fresh", list: fresh };
  }
  if (key.startsWith("kat-")) {
    const c = CATEGORY.get(key.slice(4));
    if (!c || c.visible === false) return null;
    const list = byRank.filter(p => (p.categories || []).includes(c.id));
    return { name: c.name, href: `kategorija/${c.id}`, stage: categoryStageName(c.id), list, image: c.image || "" };
  }
  return null;
}
// Išsaugotame sąraše trūkstami prekių tipai (nauji, v15) įterpiami po paskutinio esamo tipo - įjungti
// (rodomi tik atsiradus prekių); jei administratorius tipą išjungė, jis lieka išjungtas
function tileList() {
  if (!Array.isArray(SET.tiles)) return DEFAULT_TILES;
  const raw = [...SET.tiles];
  const last = raw.findLastIndex(tx => TYPE.has(tx?.key));
  if (last < 0) return raw;
  const missing = TYPES.filter(tx => !raw.some(x => x?.key === tx.id)).map(tx => ({ key: tx.id, on: true }));
  raw.splice(last + 1, 0, ...missing);
  return raw;
}
// v45d / v49: numatytas nuotraukos mastelio patikslinimas kategorijos plytelėje (masyvi aromalempa - mažesnė);
// settings.tiles[].zoom - perrašo
const TILE_ZOOM = { aromalempos: 0.86 };
function homeTiles() {
  const raw = tileList();
  return raw
    .filter(tx => tx && tx.on !== false)
    .map(tx => {
      const p = tilePreset(tx.key);
      if (!p || !p.list.length) return null;
      return { ...p, key: tx.key, name: tx.title || p.name, image: tx.image || p.image || "", focus: tx.focus || "50% 50%", dark: !!tx.dark, zoom: Number(tx.zoom) > 0 ? Number(tx.zoom) : TILE_ZOOM[tx.key] || 1 };
    })
    .filter(Boolean);
}
// Katalogo puslapio antraštės nuotrauka (ta pati kaip plytelės): lytis / mėginukai / kategorija
function groupPhoto(key) {
  const tx = (Array.isArray(SET.tiles) ? SET.tiles : []).find(x => x.key === key);
  if (tx?.image) return { image: tx.image, focus: tx.focus || "50% 50%", dark: !!tx.dark };
  if (key.startsWith("kat-")) {
    const c = CATEGORY.get(key.slice(4));
    if (c?.image) return { image: c.image, focus: "50% 50%", dark: false };
  }
  return null;
}
// Nuotrauka (kompiuteriui / telefonui) - užpildo vietą, „focus“ - object-position
function photoHTML({ image, imageM = "", focus = "50% 50%", focusM = "" }, { eager = false, cls = "", cors = false, lazy = !eager, sizes = "100vw", attrs = "" } = {}) {
  // v45: cors - kategorijų plytelėms (nuotrauka nuskaitoma drobėje, kad prekė būtų išlygiuota - frameTile, 07-home.js);
  // v50: su lengvomis kopijomis (36-img.js) ribos jau žinomos - drobės nereikia
  const load = `${eager ? 'fetchpriority="high"' : lazy ? 'loading="lazy"' : ""}${cors && !imgEntry(imageM || image) ? ' crossorigin="anonymous"' : ""}`;
  const style = `--fx:${esc(focus)};--fxm:${esc(focusM || focus)}`;
  // v64: AVIF - <source type="image/avif"> (naršyklė pati renkasi, sutampa su preload - build-site.mjs), <img> - WebP;
  // sizes - capSizes (3x ekranams 2x raiška, 36-img.js)
  const cs = capSizes(sizes);
  const desk = 'media="(min-width: 700px), (orientation: landscape) and (max-height: 500px)"';
  const big = imageM ? imgSrcset(image, "webp") : null;
  const one = imgSrcset(imageM || image, "webp");
  const avif = s => (s?.avif ? `<source ${s.media || ""}type="image/avif" srcset="${s.srcset.replace(/\.webp /g, ".avif ")}" sizes="${cs}" />` : "");
  return `<picture class="scenePic${cls ? ` ${cls}` : ""}" style="${style}">${
    imageM ? `${avif(big && { ...big, media: `${desk} ` })}<source ${desk} srcset="${big ? `${big.srcset}" sizes="${cs}` : esc(image)}" />` : ""
  }${avif(one)}<img ${one ? `src="${one.src}" srcset="${one.srcset}" sizes="${cs}"` : `src="${esc(imageM || image)}"`} alt=""${attrs} ${load} decoding="async" /></picture>`;
}

// ── Peržiūra administravimo skydelyje ────────────────
const PREVIEW = /[?&]vdPreview=1\b/.test(location.search) && window.parent !== window;
const centerIn = el => el && window.scrollTo(0, Math.max(0, el.getBoundingClientRect().top + window.scrollY - (innerHeight - el.offsetHeight) / 2));
if (PREVIEW) {
  document.documentElement.classList.add("vdPreview");
  // Peržiūroje nuorodos niekur neveda (kad juodraštis nedingtų)
  document.addEventListener("click", e => e.target instanceof Element && e.target.closest("a") && e.preventDefault(), true);
  window.addEventListener("message", e => {
    if (e.origin !== location.origin || e.data?.type !== "vd-home-preview") return;
    window.__vdPreviewSet = e.data.settings || {}; // setCatalog() jį pritaiko ir po katalogo atnaujinimo
    Object.assign(SET, window.__vdPreviewSet);
    if ("topbar" in window.__vdPreviewSet) renderTopNote();
    if (ui.view === "home") {
      const rail = $("#homeHero .heroRail");
      const i = Number(e.data.slide);
      renderHome();
      const r = $("#homeHero .heroRail");
      if (r && i >= 0) r.scrollLeft = i * r.clientWidth;
      if (e.data.scroll === "top") window.scrollTo(0, 0);
      // Slenkama tik peržiūros langas (scrollIntoView slinktų ir administravimo puslapį aplink <iframe>)
      else if (e.data.scroll === "tiles") centerIn($("#homeTiles"));
      else if (String(e.data.scroll || "").startsWith("rail:")) centerIn($(`#homeRails [data-rail="${CSS.escape(e.data.scroll.slice(5))}"]`));
      else if (!rail) window.scrollTo(0, 0);
    }
  });
  setTimeout(() => window.parent.postMessage({ type: "vd-home-preview-ready" }, location.origin), 0);
}
