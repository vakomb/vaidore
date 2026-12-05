// 42 - Augimo įrankiai (v71): pardavimus didinantys parduotuvės dalykai, kiekvienas įjungiamas administravime
// (Rinkodara → Augimo įrankiai, admin/augimas, 23-growth.js) kiekvienai rinkai atskirai.
// Nustatymai: settings.data.growth.markets[<rinkos kodas>] = { tools: { <įrankis>: { on, ...laukai } }, ids: { ga4, metaPixel,
// googleAds, googleAdsLabel } }. Rinka - window.VAIDORE_MARKET.code (rinkos su domenais), kol jų nėra - "eu" (vaidore.com).
// Neįrašytas įrankis - numatytosios reikšmės GROWTH_DEF (tos pačios administravime - VD.GROWTH_DEF).
//   usp         vertės eilutė po pagrindine skaidre (3 teiginiai, tekstai keičiami)
//   social      socialinių tinklų nuorodos poraštėje
//   stickyBuy   telefone prilipusi „Į krepšelį“ juosta nuo pat pradžių (ne tik praslinkus mygtuką)
//   miniUpsell  mini krepšelyje - viena tinkanti prekė su „+“ (to paties kvapo pigiausia forma)
//   cardSize    prekių kortelėse prie kainos - talpa / svoris
//   tags        matavimas: GA4, Google Ads, Meta Pixel + slapukų sutikimas (src/public/growth.js)
//   capi, feed, recovery, reviewAsk, refill, welcome - serveryje / surinkime (_shared/growth.js, tools/growth-build.mjs)
const GROWTH_DEF = {
  usp: { on: true, lt: ["", "", ""], en: ["", "", ""] },
  social: { on: false, instagram: "", facebook: "", tiktok: "" },
  stickyBuy: { on: true },
  miniUpsell: { on: true },
  cardSize: { on: false },
  tags: { on: false, consent: "basic" },
  capi: { on: false, test: "" },
  feed: { on: false, brands: false },
  recovery: { on: false },
  reviewAsk: { on: false, days: 10 },
  refill: { on: false, days: { "automobiliu-kvapai": 35, aliejai: 28, difuzoriai: 50, zvakes: 45, vaskai: 30, purskikliai: 40 } },
  welcome: { on: false, promo: "", pct: 0, eur: 0 }
};
const growthMarket = () => window.VAIDORE_MARKET?.code || "eu";
const growthOf = () => SET?.growth?.markets?.[growthMarket()] || {};
const gTool = id => ({ ...GROWTH_DEF[id], ...(growthOf().tools?.[id] || {}) });
const gOn = id => gTool(id).on === true;

// ── Matavimas (GA4, Google Ads, Meta Pixel) ──────────────
function growthTagsCfg() {
  const tg = gTool("tags");
  const ids = growthOf().ids || {};
  if (!tg.on || !(ids.ga4 || ids.googleAds || ids.metaPixel)) return null;
  return {
    lang: LANG,
    consent: tg.consent === "advanced" ? "advanced" : "basic",
    ga4: String(ids.ga4 || "").trim(),
    gads: String(ids.googleAds || "").trim(),
    gadsLabel: String(ids.googleAdsLabel || "").trim(),
    meta: String(ids.metaPixel || "").trim(),
    currency: String(window.VAIDORE_MARKET?.currency || SET.currency || "eur").toUpperCase()
  };
}
function gEvent(name, data) {
  try {
    window.vdTags?.event(name, data);
  } catch (e) {
    logError("growth", e);
  }
}
function gItem(l, qty = l.qty) {
  if (isDisc(l.id)) return DISC ? { id: DISC.id, name: DISC.name, category: "Rinkinys", price: DISC.price, qty } : null;
  const p = BY_ID.get(l.id);
  if (!p) return null;
  return { id: p.id, name: p.name, category: TYPE.get(typeOf(p))?.name || "", price: Number(priceOf(p, l.ml) || 0), qty };
}
const gCartItems = () => state.cart.filter(l => !l.gift).map(l => gItem(l)).filter(Boolean);
const gSum = items => Math.round(items.reduce((s, x) => s + x.price * x.qty, 0) * 100) / 100;
// Įdėta į krepšelį - pagal skirtumą (bet kuris būdas: prekės puslapis, kortelė, rinkinys, mini krepšelis)
let gCartPrev = null;
const gCartMap = () => new Map(state.cart.filter(l => !l.gift).map(l => [lineKey(l), l.qty]));
function gCartDiff() {
  const now = gCartMap();
  if (gCartPrev)
    for (const l of state.cart) {
      if (l.gift) continue;
      const d = l.qty - (gCartPrev.get(lineKey(l)) || 0);
      const it = d > 0 && gItem(l, d);
      if (it) gEvent("add_to_cart", { value: gSum([it]), items: [it] });
    }
  gCartPrev = now;
}
// 01-util.js track() perduoda esamus įvykius čia (vienas įvykių šaltinis visiems matavimo įrankiams)
window.__vdGrowth = name => {
  if (name === "Peržiūrėjo kvapą") {
    const p = BY_ID.get(pdState.id);
    if (!p) return;
    const it = gItem({ id: p.id, ml: pdState.ml, qty: 1 });
    gEvent("view_item", { value: it.price, items: [it] });
    growthReviewParam(p);
  } else if (name === "Pradėjo apmokėjimą") {
    const items = gCartItems();
    gEvent("begin_checkout", { value: Math.round(cartPricing().total) / 100, items });
  } else if (name === "Naujienlaiškis") gEvent("lead", {});
};
// Puslapių peržiūros (programėlė keičia adresą per History API)
let gLastPath = "";
function growthPage() {
  const key = location.pathname + location.search;
  if (key === gLastPath) return;
  gLastPath = key;
  setTimeout(() => window.vdTags?.page(), 0); // po piešimo - teisingas document.title
}
{
  const push = history.pushState;
  history.pushState = function (...a) {
    const r = push.apply(this, a);
    growthPage();
    return r;
  };
  window.addEventListener("popstate", growthPage);
}
// Laiško nuoroda „Parašykite atsiliepimą“ (?atsiliepimas=1) - forma atsidaro iškart
function growthReviewParam(p) {
  if (urlParams().get("atsiliepimas") !== "1") return;
  const u = new URL(location.href);
  u.searchParams.delete("atsiliepimas");
  history.replaceState(history.state, "", u);
  setTimeout(() => openReviewForm(p.id), 350);
}
// Meta Conversions API: naršyklės identifikatoriai (tik su rinkodaros sutikimu) - apmokėjimo užklausai (12-checkout.js)
const growthCheckoutIds = () => (gOn("tags") ? window.vdTags?.ids?.() || null : null);

// ── Pirmas įspūdis: vertės eilutė po pagrindine skaidre ──
const USP_ICO = ["drop", "truck", "gift"];
function growthUspHTML() {
  if (!gOn("usp")) return "";
  const own = gTool("usp")[LANG === "en" ? "en" : "lt"] || [];
  const vars = { n: typesInUse().length, d: dispatchText(), price: eurShort(freeFrom()) };
  const fill = s => String(s).replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? vars[k] : m));
  const items = [0, 1, 2].map(i => fill(String(own[i] || "").trim() || t(`gr.usp${i + 1}`, vars))).filter(Boolean);
  return `<ul class="grUsp" aria-label="${esc(t("gr.uspAria"))}">${items.map((x, i) => `<li>${glyph(USP_ICO[i])}<span>${esc(nb(x).replace(/(\d) €/g, "$1\u00a0€").replace(/ (nuo|from) /g, " $1\u00a0"))}</span></li>`).join("")}</ul>`;
}
function renderGrowthHome() {
  const box = $("#homeUsp");
  if (box) box.innerHTML = growthUspHTML();
}

// ── Poraštė: socialiniai tinklai, slapukų nustatymai ──
Object.assign(GLYPH, {
  instagram: '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><path stroke-width="2.4" d="M17.2 6.8h.01"/>',
  facebook: '<path d="M14.5 8.5h2.5V5h-2.5A3.5 3.5 0 0 0 11 8.5V11H8.5v3.5H11V21h3.5v-6.5H17l.5-3.5h-3V9a.5.5 0 0 1 .5-.5z"/>',
  tiktok: '<path d="M14 4v10.5a3.5 3.5 0 1 1-3.5-3.5"/><path d="M14 4c.4 2.6 2.2 4.4 5 4.6"/>'
});
const SOCIAL = [
  ["instagram", "Instagram"],
  ["facebook", "Facebook"],
  ["tiktok", "TikTok"]
];
function growthSocialHTML() {
  const s = gTool("social");
  if (!s.on) return "";
  const links = SOCIAL.filter(([k]) => /^https:\/\/\S+$/.test(String(s[k] || "").trim())).map(
    ([k, n]) => `<a href="${esc(String(s[k]).trim())}" target="_blank" rel="noopener" aria-label="${esc(n)}">${glyph(k)}</a>`
  );
  return links.length ? `<div class="grSocial">${links.join("")}</div>` : "";
}
const growthCookieLink = () => (growthTagsCfg() ? `<a href="#" data-cookie-settings>${t("gr.cookies")}</a>` : "");

// ── Prekės puslapis: telefone „Į krepšelį“ juosta nuo pat pradžių (10-product.js) ──
const growthStickyEarly = () => gOn("stickyBuy") && matchMedia("(max-width: 1023px)").matches;

// ── Kortelės: talpa / svoris prie kainos (06-cards.js) ──
const growthCardSize = (p, c) => (gOn("cardSize") && c?.ml ? `<small class="cardSize">${esc(sizeLabel(c.ml, p))}</small>` : "");

// ── Mini krepšelis: viena tinkanti prekė su „+“ ──
function growthPick() {
  const lines = state.cart.filter(l => !l.gift && !isDisc(l.id));
  if (!lines.length) return null;
  const inCart = new Set(state.cart.map(l => l.id));
  const scents = new Set(lines.map(l => BY_ID.get(l.id)?.scent).filter(Boolean));
  const ok = x => inStock(x) && !inCart.has(x.id) && !isDevice(x) && !isPerfume(x);
  const price = x => Number(priceOf(x, defaultMl(x)) || 0);
  const same = PRODUCTS.filter(x => x.scent && scents.has(x.scent) && ok(x)).sort((a, b) => price(a) - price(b));
  if (same.length) return { p: same[0], same: true };
  const top = PRODUCTS.filter(ok)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, 12)
    .sort((a, b) => price(a) - price(b));
  return top.length ? { p: top[0], same: false } : null;
}
function growthUpsellHTML() {
  if (!gOn("miniUpsell")) return "";
  const pick = growthPick();
  if (!pick) return "";
  const x = pick.p;
  const ml = defaultMl(x);
  return `<div class="grUp"><p class="grUpHead">${t(pick.same ? "gr.upSame" : "gr.upMore")}</p><div class="formRow"><a class="formLink" href="${productUrl(x)}" data-nav><span class="art${
    x.images?.length ? " hasPhoto" : ""
  }" style="--tint:${x.look.tint}">${artImg(x)}</span><span class="formTxt"><b>${esc(x.name)}</b><small>${esc(`${TYPE.get(typeOf(x)).one} · ${sizeLabel(ml, x)}`)}</small><span class="formPrice money">${eur(priceOf(x, ml))}</span></span></a><button class="formAdd" type="button" data-gr-add="${esc(
    x.id
  )}" aria-label="${t("cart.addNamed", { name: esc(L(x, "name")) })}">${glyph("plus")}</button></div></div>`;
}
document.addEventListener("click", e => {
  const b = e.target instanceof Element && e.target.closest("[data-gr-add]");
  if (!b) return;
  const x = BY_ID.get(b.dataset.grAdd);
  if (!x || !inStock(x)) return;
  addToCart(x.id, defaultMl(x), 1);
  toast(t("cart.addedShort"), { icon: "check" });
});

// ── Naujienlaiškis: sveikinimo nuolaida (kodas - laiške, 26-newsletter.js) ──
function growthNewsNote() {
  const w = gTool("welcome");
  if (!w.on || !w.promo) return "";
  const offer = Number(w.pct) > 0 ? `${Math.round(w.pct)}${LANG === "en" ? "" : " "}%` : Number(w.eur) > 0 ? eurShort(Number(w.eur)) : "";
  return offer ? `<p class="grNews">${esc(nb(t("gr.newsOffer", { offer })))}</p>` : "";
}

// ── Paleidimas ir atnaujinimas (99-boot.js; katalogas iš bazės - onChange("catalog")) ──
function growthSync() {
  const cfg = growthTagsCfg();
  window.VD_GROWTH = cfg;
  if (window.vdTags) window.vdTags.init(cfg);
  else if (cfg && !document.querySelector('script[src*="growth.js"]')) {
    // Įjungta administravime po surinkimo - scenarijus įkeliamas dabar (įsikėlęs pats paims window.VD_GROWTH)
    const s = document.createElement("script");
    s.src = `growth.js?v=${window.VAIDORE_BUILT || ""}`;
    s.async = true;
    document.head.append(s);
  }
}
function growthBoot() {
  gCartPrev = gCartMap();
  growthSync();
  growthPage();
  onChange(what => {
    if (what === "cart") gCartDiff();
    if (what === "catalog") {
      growthSync();
      renderGrowthHome();
    }
  });
}
// Administravimui (admin/augimas, 23-growth.js): numatytosios reikšmės ir peržiūra kaip parduotuvėje
Object.assign(window.VD, { GROWTH_DEF, growthMarket, gUspDefaults: () => [1, 2, 3].map(i => t(`gr.usp${i}`, { n: typesInUse().length, d: dispatchText(), price: eurShort(freeFrom()) })) });
