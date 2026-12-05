// 01 - pagalbinės funkcijos: DOM, tekstas, pinigai, vietinė atmintis.
// Visi src/scripts/app/*.js sujungiami eilės tvarka į vieną IIFE (bendras scope, be import/export).
const $ = (s, root = document) => root.querySelector(s);
// v33: kalba - iš adreso („en/…“ - anglų, visa kita - lietuvių); žodynas įdėtas į puslapį (tools/build.mjs, src/i18n/)
const BASE_PATH = new URL(document.baseURI).pathname.replace(/[^/]*$/, "");
const SITE_ROOT = new URL(BASE_PATH, location.origin).href;
const L10N = window.VAIDORE_L10N || { enRel: r => r, ltRel: r => r, toRel: r => r, fromRel: r => r, isEn: () => false };
const pathRel = () => {
  const p = decodeURIComponent(location.pathname);
  return p.startsWith(BASE_PATH) ? p.slice(BASE_PATH.length) : p.replace(/^\//, "");
};
// v71: rinka (domenas) - window.VAIDORE_MARKET (tools/build.mjs); be jos (administravimas, dist) - bazinė: lietuvių kalba be
// priešdėlio, eurai. Rinkos numatytoji kalba - be priešdėlio, kita - su („lt/…“, „en/…“): L10N.pubRel / fromPub (src/i18n/url.js)
const MARKET = (() => {
  const m = window.VAIDORE_MARKET || {};
  const locales = Array.isArray(m.locales) && m.locales.length ? m.locales : ["lt", "en"];
  return { code: "", name: "", domain: "", countries: [], markets: [], vat: 21, incl: true, active: true, ...m, locale: m.locale || "lt", locales, currency: String(m.currency || "EUR").toUpperCase() };
})();
const MK_DEF = MARKET.locale;
const LANG = L10N.fromPub ? L10N.fromPub(pathRel(), MK_DEF).lang : L10N.isEn(pathRel()) ? "en" : "lt";
// v73: lenkų kalba - pl-PL („49,99 zł“, „05.12.2026“)
const LOCALE = { en: "en-GB", pl: "pl-PL" }[LANG] || "lt-LT";
const I18N_ALL = window.VAIDORE_I18N || {};
const DICT = I18N_ALL[LANG] || {};
const DICT_LT = I18N_ALL.lt || {};
const EN_PUBLIC = !!window.VAIDORE_I18N_PUBLIC;
// t("cart.title"), t("cart.freeLeft", { sum }) - tekstas; trūkstamas - lietuviškas, tada raktas
function t(key, vars) {
  let s = DICT[key] ?? DICT_LT[key] ?? key;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] ?? m));
  return s;
}
// tn("shop.count.items", 3) → „3 prekės“ / „3 products“: raktai „….one“, „….few“, „….many“, „….other“ (Intl.PluralRules)
const PLURAL = new Intl.PluralRules(LOCALE);
function tn(key, n, vars) {
  const form = PLURAL.select(n);
  const k = [`${key}.${form}`, `${key}.other`, `${key}.many`].find(x => DICT[x] != null || DICT_LT[x] != null) || `${key}.other`;
  return t(k, { n, ...vars });
}
// Duomenų bazės įrašo laukas kalba: obj.i18n.en.name, nėra - lietuviškas obj.name
const L = (obj, field) => (LANG !== "lt" && obj?.i18n?.[LANG]?.[field]) || obj?.[field];
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
// v30: ilgų brūkšnių (U+2012-2015) ir minuso ženklo (U+2212) nėra niekur - visur paprastas „-“:
// kode, duomenų bazės tekstuose (sbRest skaitant ir rašant, setCatalog) ir išvestyje (esc, nb, eur)
const DASH_RE = /[\u2012-\u2015\u2212]/g;
const plain = v => String(v ?? "").replace(DASH_RE, "-");
// Visi objekto ar masyvo tekstai - vietoje (grąžina tą patį objektą)
const plainDeep = v => {
  if (typeof v === "string") return plain(v);
  if (Array.isArray(v)) for (let i = 0; i < v.length; i++) v[i] = plainDeep(v[i]);
  else if (v && typeof v === "object") for (const k of Object.keys(v)) v[k] = plainDeep(v[k]);
  return v;
};
const esc = v =>
  plain(v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
// Nelaužomi tarpai: „1-2 d. d.“, „30 d.“, „2 ml“, „5 val.“ niekada nelūžta per eilutę
const nb = tx => plain(tx).replace(/(\d) (?=d\.|ml\b|val\.|vnt\.|g\b|h\b|pcs\b|weeks?\b|days?\b|business\b|working\b|dni\b|dzie|szt\.|godz\.|tyg|zł|min\b)/g, "$1\u00a0").replace(/d\. d\./g, "d.\u00a0d.").replace(/(\d)-(\d)/g, "$1\u2060-\u2060$2");
const fold = s =>
  String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
// v71: rinkos valiuta - eur() lieka vardu, bet formatuoja MARKET.currency (lt-LT „29,90 €“, en-GB „€29.90“, „£25.49“)
const eurFmt = new Intl.NumberFormat(LOCALE, { style: "currency", currency: MARKET.currency });
const eurFmt0 = new Intl.NumberFormat(LOCALE, { style: "currency", currency: MARKET.currency, minimumFractionDigits: 0, maximumFractionDigits: 0 });
const eur = n => plain(eurFmt.format(Math.round(Number(n || 0) * 100) / 100)); // lt-LT „29,90 €“, en-GB „€29.90“
const eurShort = n => (Number.isInteger(n) ? plain(eurFmt0.format(n)) : eur(n));
const CUR_SIGN = plain(eurFmt0.formatToParts(1).find(x => x.type === "currency")?.value || "€");
const plural = (n, one, few, many) => {
  const d = n % 10,
    tx = n % 100;
  if (d === 1 && tx !== 11) return `${n} ${one}`;
  if (d >= 2 && d <= 9 && (tx < 11 || tx > 19)) return `${n} ${few}`;
  return `${n} ${many}`;
};
const store = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v == null ? fallback : JSON.parse(v);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* privatus režimas - tęsiame be išsaugojimo */
    }
  }
};
// Svetainės šaknis: <base href> (Vercel - „/“, GitHub Pages - „/vaidore/“, nustato tools/build-site.mjs BASE_PATH) - BASE_PATH viršuje.
// v33: programėlė viduje naudoja lietuviškus kelius; anglų versijoje jie verčiami tik čia - ties adreso riba.
const urlRel = rel => (L10N.pubRel ? L10N.pubRel(rel, LANG, MK_DEF) : LANG !== "lt" && L10N.toRel ? L10N.toRel(rel, LANG) : rel);
const absUrl = rel => new URL(urlRel(rel), SITE_ROOT).href;
// Adreso parametrai ir inkaras - vidiniais (lietuviškais) pavadinimais („type“ → „tipas“, „#delivery“ → „#pristatymas“)
const urlParams = () => new URLSearchParams(LANG !== "lt" ? L10N.ltRel(`${LANG}${location.search}`).replace(/^[^?]*/, "") : location.search);
const urlHash = () => (LANG !== "lt" ? L10N.ltRel(`${LANG}${location.hash}`).replace(/^[^#]*#?/, "") : location.hash.slice(1));
// Kokios kalbos adresas (santykinis nuo šaknies)
const langOfRel = rel => (L10N.fromPub ? L10N.fromPub(rel, MK_DEF).lang : L10N.isEn(rel) ? "en" : "lt");
// Viešas adresas → vidinis (lietuviškas) kelias su parametrais
const pubToRel = rel => (L10N.fromPub ? L10N.fromPub(rel, MK_DEF).rel : LANG !== "lt" ? L10N.ltRel(rel) : rel);
// Tas pats puslapis kita kalba (perjungiklis): vidinis kelias + parametrai + inkaras → kitos kalbos adresas (ta pati rinka)
function altUrl(lang, internal) {
  const rel = internal ?? `${currentPath()}${urlParams().toString() ? `?${urlParams()}` : ""}${urlHash() ? `#${urlHash()}` : ""}`;
  return new URL(L10N.pubRel ? L10N.pubRel(rel, lang, MK_DEF) : lang !== "lt" && L10N.toRel ? L10N.toRel(rel, lang) : rel, SITE_ROOT).href;
}
const dateFmt = new Intl.DateTimeFormat(LOCALE, { year: "numeric", month: "2-digit", day: "2-digit" });
const dateTimeFmt = new Intl.DateTimeFormat(LOCALE, { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
// Šalies pavadinimas kalba („LV“ → „Latvija“ / „Latvia“)
const regionNames = (() => {
  try {
    return new Intl.DisplayNames([LOCALE], { type: "region" });
  } catch {
    return null;
  }
})();
const regionName = c => regionNames?.of(c) || c;
// Kita kalba (paieškai: „Estonia“ randa „Estija“)
const regionNamesIn = {};
const regionNameIn = (c, lang) => {
  try {
    regionNamesIn[lang] ||= new Intl.DisplayNames([lang], { type: "region" });
    return regionNamesIn[lang].of(c) || "";
  } catch {
    return "";
  }
};
const fmtDate = v => (v ? dateFmt.format(new Date(v)) : "");
const fmtDateTime = v => (v ? dateTimeFmt.format(new Date(v)) : "");
const slugify = s =>
  fold(s)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
const reduceMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const isDesktop = () => window.matchMedia("(min-width: 1024px)").matches;
const raf2 = fn => requestAnimationFrame(() => requestAnimationFrame(fn));
function logError(where, err) {
  console.error(`[Vaidore] ${where}`, err);
}
// v63 (greitis): matavimai be priverstinio išdėstymo perskaičiavimo (forced reflow / layout thrashing). Skaityti dydžius
// iškart po DOM pakeitimų - naršyklė turi sinchroniškai perskaičiuoti išdėstymą. Todėl visi skaitymai atliekami vienu metu
// PO naršyklės išdėstymo: vienas bendras ResizeObserver kviečiamas po layout, prieš piešimą (tame pačiame kadre - vaizdas
// nešokinėja), pirma visi read(), tik tada visi write(). Rašyti read() viduje ar skaityti write() viduje - negalima.
//   measure(read, write) - vienkartinis darbas (pvz. ką tik nupieštam ekranui);
//   watchSize(el, read, write) - kaskart, kai pasikeičia el dydis (ir pirmą kartą, kai el įgauna dydį).
// Be ResizeObserver (labai senos naršyklės) - requestAnimationFrame (veikia kaip anksčiau).
const LAYOUT = { q: [], ro: null, kick: 0, busy: false, watch: new WeakMap() };
function layoutRun(entries) {
  const jobs = LAYOUT.q.splice(0);
  for (const e of entries || []) {
    const w = e.target !== document.documentElement && e.target.isConnected && LAYOUT.watch.get(e.target);
    if (w) jobs.push(w);
  }
  LAYOUT.busy = true;
  const out = jobs.map(([read]) => {
    try {
      return read();
    } catch (err) {
      logError("measure", err);
      return undefined;
    }
  });
  jobs.forEach(([, write], i) => {
    try {
      if (write && out[i] !== undefined) write(out[i]);
    } catch (err) {
      logError("measure", err);
    }
  });
  LAYOUT.busy = false;
  // write() užregistravo naują darbą - kitame kadre (ResizeObserver tame pačiame kadre jo nebepristatytų)
  if (LAYOUT.q.length) layoutKick();
}
function layoutRO() {
  if (!LAYOUT.ro && "ResizeObserver" in window) LAYOUT.ro = new ResizeObserver(layoutRun);
  return LAYOUT.ro;
}
function layoutKick() {
  const ro = layoutRO();
  if (!ro) {
    cancelAnimationFrame(LAYOUT.kick);
    LAYOUT.kick = requestAnimationFrame(() => layoutRun());
    return;
  }
  // Iš naujo stebimas <html> - ResizeObserver jį praneša po artimiausio išdėstymo (ir tada įvykdoma visa eilė).
  // Pirma unobserve: Chrome jau stebimo elemento observe() ignoruoja ir pranešimo nebūtų
  const kick = () => {
    ro.unobserve(document.documentElement);
    ro.observe(document.documentElement);
  };
  if (LAYOUT.busy) requestAnimationFrame(() => LAYOUT.q.length && kick());
  else kick();
}
function measure(read, write) {
  LAYOUT.q.push([read, write]);
  if (LAYOUT.q.length === 1) layoutKick();
}
function watchSize(el, read, write) {
  if (!el) return;
  LAYOUT.watch.set(el, [read, write]);
  const ro = layoutRO();
  if (ro) ro.observe(el);
  else measure(read, write);
}
// CSS animacija iš naujo be priverstinio perskaičiavimo (vietoj „void el.offsetWidth“): klasė nuimama ir uždedama kitame kadre
function replayClass(el, cls, on = true) {
  el.classList.remove(cls);
  if (on) raf2(() => el.classList.add(cls));
}

// Matavimas be slapukų (settings.analytics): Plausible ir / arba Vercel Web Analytics, jei įjungta ir įkelta.
// Įvykiai: „Peržiūrėjo kvapą“, „Į krepšelį“, „Pradėjo apmokėjimą“, „Apmokėjo“ (aciu.html), „Užbaigė testą“.
function track(name, props = {}) {
  try {
    window.plausible?.(name, { props });
    window.va?.("event", { name, data: props });
    window.__vdGrowth?.(name, props); // v71: GA4, Google Ads, Meta Pixel (42-growth.js)
  } catch {
    /* matavimas niekada nestabdo pirkimo */
  }
}
