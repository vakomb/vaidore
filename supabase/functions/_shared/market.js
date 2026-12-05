// Rinkos (v71) - VIENAS šaltinis parduotuvei, surinkimui ir serveriui (kaip promo.js):
//   - serveris (supabase/functions/_shared/shop.js - checkout) jį importuoja ir kainas skaičiuoja pats;
//   - surinkimas (tools/build-site.mjs, tools/db-catalog.mjs) - kiekvienos rinkos puslapiams;
//   - programėlė gauna tą patį kodą surinkimo metu (tools/build.mjs: „export “ pašalinamas, bendras scope; vardai mk…).
// Grynas JS: be importų, be DOM.
//
// Rinka (lentelė markets, migracija 20261205120000_markets.sql):
//   { code: "lt" | "eu" | "uk" | …, name, domain, aliases[], active, sort, default_locale, locales[], currency: "EUR" | "GBP",
//     countries[], region (hreflang šalis), vat_rate, prices_incl_vat, pricing: { rate, round }, content: { …paskelbtas turinys } }
// content - rinkos turinys, kuris perrašo bendrus nustatymus (settings.data) tais pačiais raktais (MK_CONTENT_KEYS):
//   pradžia (hero, slides, topbar, rails, tiles), pristatymas (zones, freeShippingFrom, dispatch, shipNote), apmokėjimas
//   (payments), teisė (company, legal, cookies, menu), SEO (seo), laiškai (mail); vertimai - content.i18n.<kalba> (kaip settings.i18n).
// Kainos: bazinė kaina (products.sizes, EUR) × pricing.rate, suapvalinta pagal pricing.round; rinkai rankiniu būdu
//   įrašyta kaina (market_products.prices["<ml>"].price) - pirmenybė. Ta pati taisyklė - SQL vd_mk_price (Omnibus istorija).

export const MK_CONTENT_KEYS = [
  "hero",
  "slides",
  "slideSeconds",
  "topbar",
  "rails",
  "tiles",
  "story",
  "tagline",
  "zones",
  "shipping",
  "freeShippingFrom",
  "dispatch",
  "returnDays",
  "shipNote",
  "payments",
  "gift",
  "company",
  "legal",
  "cookies",
  "menu",
  "seo",
  "mail"
];
export const MK_ROUNDS = ["none", "99", "49", "0"];
const mkNum = (v, d = 0) => (v === "" || v == null || !Number.isFinite(Number(v)) ? d : Number(v));
const mkObj = v => (v && typeof v === "object" && !Array.isArray(v) ? v : {});

// Rinkos eilutė (iš bazės ar surinkimo) → vienodas pavidalas
export function mkNorm(r) {
  if (!r || !r.code) return null;
  const locales = (Array.isArray(r.locales) && r.locales.length ? r.locales : [r.default_locale || "en"]).map(String);
  const def = locales.includes(r.default_locale) ? r.default_locale : locales[0];
  const pr = mkObj(r.pricing);
  return {
    code: String(r.code),
    name: String(r.name || r.code),
    domain: String(r.domain || "").toLowerCase(),
    aliases: (r.aliases || []).map(x => String(x).toLowerCase()),
    active: r.active !== false,
    sort: mkNum(r.sort),
    locale: def,
    locales,
    currency: String(r.currency || "EUR").toUpperCase(),
    countries: (r.countries || []).map(c => String(c).toUpperCase()),
    // hreflang šalis (lt-LT, en-GB): nurodyta arba vienintelė rinkos šalis; tuščia - tik kalba (en)
    region: String(r.region || (r.countries?.length === 1 ? r.countries[0] : "") || "").toUpperCase(),
    vat: mkNum(r.vat_rate, 21),
    incl: r.prices_incl_vat !== false,
    pricing: { rate: mkNum(pr.rate, 1) > 0 ? mkNum(pr.rate, 1) : 1, round: MK_ROUNDS.includes(pr.round) ? pr.round : "none" },
    content: mkObj(r.content)
  };
}

// Apvalinimas centais: none - 2 skaičiai; 99 - artimiausias x,99; 49 - artimiausias x,49 / x,99; 0 - sveikas skaičius
export function mkRound(v, mode = "none") {
  const c = Math.round(mkNum(v) * 100);
  if (!(c > 0)) return 0;
  if (mode === "99") return Math.max(99, Math.round(c / 100) * 100 - 1) / 100;
  if (mode === "49") return Math.max(49, Math.round(c / 50) * 50 - 1) / 100;
  if (mode === "0") return Math.max(100, Math.round(c / 100) * 100) / 100;
  return c / 100;
}
// Bazinė kaina (EUR) → rinkos kaina (automatiškai)
export function mkAuto(base, m) {
  const b = mkNum(base);
  if (!(b > 0)) return 0;
  const p = m?.pricing || {};
  const rate = mkNum(p.rate, 1) || 1;
  return rate === 1 && (!p.round || p.round === "none") ? Math.round(b * 100) / 100 : mkRound(b * rate, p.round);
}
// Prekės talpos rinkai: [{ ml, price, was?, unit? }] → kainos rinkos valiuta; ov - market_products eilutė ({ prices: { "33": { price, was } } })
export function mkSizes(sizes, m, ov) {
  const pr = mkObj(ov?.prices);
  return (sizes || []).map(s => {
    const o = mkObj(pr[String(Number(s.ml))]);
    const price = mkNum(o.price) > 0 ? Math.round(mkNum(o.price) * 100) / 100 : mkAuto(s.price, m);
    const wasRaw = o.was === null ? 0 : mkNum(o.was) > 0 ? Math.round(mkNum(o.was) * 100) / 100 : mkAuto(s.was, m);
    const out = { ...s, price };
    if (wasRaw > price) out.was = wasRaw;
    else delete out.was;
    return out;
  });
}
export const mkSample = (sample, m, ov) => (mkNum(mkObj(ov?.prices).sample) > 0 ? mkNum(ov.prices.sample) : mkAuto(sample, m));

// Bendri nustatymai + rinkos turinys (raktai MK_CONTENT_KEYS; vertimai - pagal kalbą ir raktą)
export function mkSettings(S, m) {
  if (!m) return S;
  const c = m.content || {};
  const out = { ...S };
  for (const k of MK_CONTENT_KEYS) if (c[k] !== undefined && c[k] !== null) out[k] = c[k];
  const tr = { ...mkObj(S?.i18n) };
  for (const [lang, o] of Object.entries(mkObj(c.i18n))) tr[lang] = { ...mkObj(tr[lang]), ...mkObj(o) };
  out.i18n = tr;
  out.currency = m.currency.toLowerCase();
  out.market = m.code;
  out.vat = { rate: m.vat, incl: m.incl };
  if (m.countries.length) {
    out.countries = m.countries;
    if (Array.isArray(out.zones))
      out.zones = out.zones.map(z => ({ ...z, countries: (z.countries || []).filter(cc => m.countries.includes(String(cc).toUpperCase())) })).filter(z => z.countries.length);
  }
  if (out.discovery && c.discovery === undefined && mkNum(out.discovery.price) > 0) out.discovery = { ...out.discovery, price: mkAuto(out.discovery.price, m) };
  return out;
}

// Katalogas rinkai: nustatymai, prekių matomumas ir kainos, nuolaidos, Omnibus (mažiausia 30 d. kaina - s.low).
// mk = { market (bazės eilutė), products: [market_products eilutės], low: [{ product_id, ml, low }] }
export function mkCatalog(c, mk) {
  const m = mkNorm(mk?.market);
  if (!c || !m) return c;
  const ov = new Map((mk.products || []).map(r => [String(r.product_id), r]));
  const low = new Map((mk.low || []).map(r => [`${r.product_id}|${Number(r.ml)}`, mkNum(r.low)]));
  const products = (c.products || []).map(p => {
    const o = ov.get(String(p.id));
    const sizes = mkSizes(p.sizes, m, o).map(s => {
      const l = low.get(`${p.id}|${Number(s.ml)}`);
      return l > 0 ? { ...s, low: Math.min(l, s.price) } : s;
    });
    return { ...p, sizes, sample: mkSample(p.sample, m, o), ...(o?.hidden ? { visible: false } : {}) };
  });
  const promos = (c.promos || []).filter(p => !(Array.isArray(p.markets) && p.markets.length && !p.markets.includes(m.code)));
  return { ...c, settings: mkSettings(c.settings || {}, m), products, promos, mk: { code: m.code } };
}

// Domenas (Host antraštė) → rinka. „www.“ ir prievadas nesvarbūs; aliases - papildomi domenai
export function mkByHost(markets, host) {
  const h = String(host || "")
    .toLowerCase()
    .replace(/:\d+$/, "")
    .replace(/^www\./, "");
  return (markets || []).find(m => m.domain === h || (m.aliases || []).includes(h)) || null;
}
// Ar įrašas (skaidrė, juostos žinutė) rodomas dabar: { from, to } - datos (YYYY-MM-DD) arba laikas ISO
export function mkTimeOk(o, now = Date.now()) {
  const t = v => (v ? Date.parse(String(v).length === 10 ? `${v}T00:00:00` : v) : NaN);
  const a = t(o?.from);
  const b = t(o?.to);
  if (Number.isFinite(a) && now < a) return false;
  if (Number.isFinite(b) && now > b + (String(o.to).length === 10 ? 864e5 - 1 : 0)) return false;
  return true;
}
