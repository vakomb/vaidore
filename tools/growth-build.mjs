// v71: augimo įrankiai surinkimo metu (build-site.mjs) - atskiras modulis, kad build-site.mjs keistųsi kuo mažiau.
//   growthHead(S, lang, { built })  - matavimo scenarijus (src/public/growth.js) ir jo nustatymai puslapio <head>:
//                                     tik jei rinkoje įjungtas „tags“ ir įrašytas bent vienas ID (kitaip - nieko, 0 baitų)
//   writeFeeds(opts)                - prekių srautas Google Merchant Center ir Meta katalogui: feed/google.xml (LT),
//                                     feed/google-en.xml (EN), feed/google-pl.xml (PL, v73) - tik jei rinkoje įjungtas „feed“
// Rinka surinkimui - VAIDORE_MARKET (aplinkos kintamasis; rinkų svetainės), numatyta „eu“ (vaidore.com) - ta pati, kurią
// programėlė ima iš window.VAIDORE_MARKET (42-growth.js).
import fs from "node:fs";
import path from "node:path";

export const MARKET = process.env.VAIDORE_MARKET || "eu";
const xml = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]);
// v71b: rinkų surinkime S - rinkos nustatymai (mkSettings: S.market = rinkos kodas), kitaip - VAIDORE_MARKET / „eu“
const mk = S => S?.growth?.markets?.[S?.market || MARKET] || {};
const tool = (S, id) => mk(S).tools?.[id] || {};

// Tie patys nustatymai, kuriuos programėlė perduoda growth.js (growthTagsCfg - 42-growth.js)
export function growthCfg(S, lang) {
  const tg = tool(S, "tags");
  const ids = mk(S).ids || {};
  const id = k => String(ids[k] || "").trim();
  if (tg.on !== true || !(id("ga4") || id("googleAds") || id("metaPixel"))) return null;
  return {
    lang,
    consent: tg.consent === "advanced" ? "advanced" : "basic",
    ga4: id("ga4"),
    gads: id("googleAds"),
    gadsLabel: id("googleAdsLabel"),
    meta: id("metaPixel"),
    currency: String(S.currency || "eur").toUpperCase()
  };
}
// JSON į <script> - be „</“ (uždarytų žymę) ir U+2028/2029
const inlineJson = v => JSON.stringify(v).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
export function growthHead(S, lang, { built } = {}) {
  const cfg = growthCfg(S, lang);
  if (!cfg) return "";
  return `<script>window.VD_GROWTH=${inlineJson(cfg)}</script><script defer src="growth.js?v=${built || 0}"></script>`;
}

// ── Prekių srautas (RSS 2.0 + g: vardų sritis - priima ir Google Merchant Center, ir Meta Commerce Manager) ──
// Kategorijos - Google prekių taksonomijos keliai (angliškai, kaip reikalauja Google)
export const GOOGLE_CAT = {
  zvakes: "Home & Garden > Decor > Home Fragrances > Candles",
  vaskai: "Home & Garden > Decor > Home Fragrances > Wax Tarts",
  aliejai: "Home & Garden > Decor > Home Fragrances > Fragrance Oil",
  difuzoriai: "Home & Garden > Decor > Home Fragrances > Air Fresheners",
  purskikliai: "Home & Garden > Decor > Home Fragrances > Air Fresheners",
  "automobiliu-kvapai": "Vehicles & Parts > Vehicle Parts & Accessories > Vehicle Maintenance, Care & Decor > Vehicle Decor > Vehicle Air Fresheners",
  "elektriniai-difuzoriai": "Home & Garden > Household Appliances > Climate Control Appliances > Humidifiers",
  aromalempos: "Home & Garden > Decor > Home Fragrance Accessories > Candle & Oil Warmers",
  kvepalai: "Health & Beauty > Personal Care > Cosmetics > Perfume & Cologne"
};
const BRANDS_TX = { lt: s => `Įkvėpta kvapo ${s}. `, en: s => `Inspired by ${s}. `, pl: s => `Inspirowany zapachem ${s}. ` };
// v73: pristatymo kaina srautui (g:shipping) - rinkose iki 3 šalių (pvz. Lenkija): pigiausias įjungtas būdas šaliai
const feedShipping = (S, cur) => {
  const zones = Array.isArray(S.zones) ? S.zones : [];
  const ccs = [...new Set(zones.flatMap(z => z.countries || []))];
  if (!ccs.length || ccs.length > 3) return "";
  return ccs
    .map(cc => {
      const ms = zones.filter(z => (z.countries || []).includes(cc)).flatMap(z => (z.methods || []).filter(m => m.on !== false && Number(m.price) >= 0));
      if (!ms.length) return "";
      const min = Math.min(...ms.map(m => Number(m.price)));
      return `<g:shipping><g:country>${xml(cc)}</g:country><g:price>${money(min, cur)}</g:price></g:shipping>`;
    })
    .join("");
};
const money = (n, cur) => `${(Math.round(Number(n) * 100) / 100).toFixed(2)} ${cur}`;

// Vienos kalbos srautas. products - jau išverstas katalogas (CAT[lang].products, tik matomi), url(p) - absoliutus adresas,
// typeName(ty) - kategorijos pavadinimas tos kalbos (product_type), sizeTxt(s) - „175 g“ / „100 ml“
export function feedXml({ S, lang, products, url, typeName, sizeTxt, site, title }) {
  const f = tool(S, "feed");
  const cur = String(S.currency || "eur").toUpperCase();
  const brand = S.shop || "Vaidore";
  const ship = feedShipping(S, cur);
  const items = [];
  for (const p of products) {
    const sizes = (p.sizes || []).filter(s => Number(s.price) > 0);
    if (!sizes.length) continue;
    const ty = p.type || "kvepalai";
    const imgs = (p.images || []).map(i => new URL(i, `${site}/`).href);
    if (!imgs.length) continue; // Google atmeta prekes be nuotraukos
    const avail = p.stock == null || p.stock > 0 ? "in_stock" : "out_of_stock";
    const desc = `${f.brands === true && p.inspired ? BRANDS_TX[lang](p.inspired) : ""}${String(p.desc || p.tagline || p.name).trim()}`.slice(0, 4900);
    for (const s of sizes) {
      const st = sizeTxt(s);
      const many = sizes.length > 1;
      const sale = Number(s.was) > Number(s.price);
      items.push(
        [
          `<g:id>${xml(many ? `${p.id}-${s.ml}` : p.id)}</g:id>`,
          many ? `<g:item_group_id>${xml(p.id)}</g:item_group_id>` : "",
          `<g:title>${xml(`${p.name}${st && !String(p.name).includes(st) ? ` ${st}` : ""}`.slice(0, 150))}</g:title>`,
          `<g:description>${xml(desc)}</g:description>`,
          `<g:link>${xml(url(p))}</g:link>`,
          `<g:image_link>${xml(imgs[0])}</g:image_link>`,
          ...imgs.slice(1, 10).map(i => `<g:additional_image_link>${xml(i)}</g:additional_image_link>`),
          `<g:availability>${avail}</g:availability>`,
          `<g:price>${money(sale ? s.was : s.price, cur)}</g:price>`,
          sale ? `<g:sale_price>${money(s.price, cur)}</g:sale_price>` : "",
          `<g:condition>new</g:condition>`,
          `<g:brand>${xml(brand)}</g:brand>`,
          `<g:identifier_exists>no</g:identifier_exists>`,
          GOOGLE_CAT[ty] ? `<g:google_product_category>${xml(GOOGLE_CAT[ty])}</g:google_product_category>` : "",
          `<g:product_type>${xml(typeName(ty))}</g:product_type>`,
          st ? `<g:size>${xml(st)}</g:size>` : "",
          ship
        ]
          .filter(Boolean)
          .join("")
      );
    }
  }
  return {
    n: items.length,
    xml: `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">\n<channel><title>${xml(title)}</title><link>${xml(site)}</link><description>${xml(title)}</description>\n${items
      .map(i => `<item>${i}</item>`)
      .join("\n")}\n</channel>\n</rss>\n`
  };
}
// Abi kalbos į site/feed/ (išjungtas - failų nėra, seni nelieka)
export function writeFeeds({ S, dir, langs, site }) {
  const out = path.join(dir, "feed");
  fs.rmSync(out, { recursive: true, force: true });
  if (tool(S, "feed").on !== true) return null;
  fs.mkdirSync(out, { recursive: true });
  const res = {};
  for (const L of langs) {
    const { n, xml: body } = feedXml({ S, site, ...L });
    fs.writeFileSync(path.join(out, L.lang === "lt" ? "google.xml" : `google-${L.lang}.xml`), body);
    res[L.lang] = n;
  }
  return res;
}
