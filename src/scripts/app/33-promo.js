// 33 - Nuolaidos parduotuvėje (v40). Skaičiuoja tas pats variklis kaip serveris (promo.js - priceCart): krepšelis, mini
// krepšelis, kvapo rinkiniai (31-discover.js), prekės puslapis. Nuolaidos - CAT.promos (įjungtos be kodo; lentelė
// promotions, RLS) + įvestas nuolaidos kodas (shop/promo; saugomas vaidore_promo_v1). Apmokant kainas perskaičiuoja serveris.
// Dovana prie pirkinio: krepšelio eilutė { id, ml, qty: 1, gift: <nuolaidos id> } - pirkėjas ją pasirenka krepšelyje.
const PROMO_KEY = "vaidore_promo_v1"; // { code, row } - įvestas nuolaidos kodas (naujas raktas, v40)

function promoCodeRow() {
  if (promoCodeRow.v === undefined) {
    const v = store.get(PROMO_KEY, null);
    promoCodeRow.v = v?.code && v.row ? v : null;
  }
  return promoCodeRow.v;
}
const promoCodes = () => (promoCodeRow() ? [promoCodeRow().code] : []);
// Visos parduotuvei žinomos nuolaidos (normPromo pavidalu); atsimenama, kol nesikeičia katalogas ar kodas
function PROMOS() {
  const code = promoCodeRow();
  if (PROMOS.of === CAT && PROMOS.code === code) return PROMOS.v;
  const rows = [...(CAT.promos || [])];
  if (code && !rows.some(r => r.id === code.row.id)) rows.push(code.row);
  PROMOS.v = rows.map(normPromo).filter(Boolean);
  PROMOS.of = CAT;
  PROMOS.code = code;
  return PROMOS.v;
}
const promoById = id => PROMOS().find(p => p.id === id) || null;
// Krepšelio eilutė → variklio eilutė (centai)
function promoLineOf(l) {
  const p = BY_ID.get(l.id);
  return {
    key: lineKey(l),
    id: l.id,
    qty: l.qty,
    price: Math.round(Number(linePrice(l) || 0) * 100),
    type: p ? typeOf(p) : "kvepalai",
    scent: p?.scent || "",
    cats: p?.categories || [],
    gift: l.gift || ""
  };
}
function cartPricing() {
  const key = JSON.stringify([state.cart, promoCodes(), CAT.promos?.length || 0]);
  if (cartPricing.key === key && cartPricing.of === CAT) return cartPricing.v;
  cartPricing.v = priceCart(state.cart.map(promoLineOf), PROMOS(), { codes: promoCodes() });
  cartPricing.key = key;
  cartPricing.of = CAT;
  return cartPricing.v;
}
const cartDiscount = () => cartPricing().discount / 100;
const pricedLine = l => cartPricing().lines.find(x => x.key === lineKey(l)) || null;

// ── Tekstai: pavadinimas pirkėjui ir automatinis aprašymas pagal taisyklę (LT / EN) ──
const promoLabel = p => (p ? plain(L(p, "label") || (LANG === "lt" ? p.name : "") || t(`promo.kind.${p.kind}`)) : "");
function promoTargetText(tg) {
  const parts = [
    ...(tg?.types || []).map(id => TYPE.get(id)?.name).filter(Boolean),
    ...(tg?.cats || []).map(id => L(CATEGORY.get(id), "name")).filter(Boolean),
    ...(tg?.scents || []).map(id => L(SCENT_INFO.get(id), "name") || id.toUpperCase()),
    ...(tg?.products || []).map(id => BY_ID.get(id)?.name).filter(Boolean)
  ];
  return parts.length ? parts.join(", ") : t("promo.all");
}
function promoDesc(p) {
  if (!p) return "";
  const r = p.rule;
  const tg = promoTargetText(r.target);
  const tiers = () => r.tiers.map(x => `${t("promo.pcs", { n: x.n })} -${x.pct} %`).join(" · ");
  let s = "";
  if (p.kind === "tiers")
    s = r.group === "scent" ? t("promo.d.set", { max: r.tiers[r.tiers.length - 1]?.pct || 0, n: r.tiers[0]?.n || 2 }) : t(r.distinct === "scent" ? "promo.d.tiersMix" : "promo.d.tiers", { target: tg, tiers: tiers() });
  else if (p.kind === "bundle") s = t(`promo.d.bundle.${r.reward}`, { n: r.n, v: r.reward === "pct" ? `${r.value} %` : eur(r.value), target: tg }) + (r.distinct === "scent" ? ` ${t("promo.d.mix")}` : "");
  else if (p.kind === "percent") s = t("promo.d.percent", { pct: r.pct, target: tg });
  else if (p.kind === "amount") s = t("promo.d.amount", { sum: eur(r.amount), target: tg });
  else if (p.kind === "gift")
    s = t("promo.d.gift", {
      gift: promoTargetText(r.choices),
      need: r.needs.length ? r.needs.map(id => TYPE.get(id)?.one || TYPE.get(id)?.name || id).join(" + ") : tg
    });
  else if (p.kind === "ship") s = r.setMin ? t("promo.d.shipSet", { n: r.setMin }) : t("promo.d.ship");
  if (p.min > 0) s += ` ${t("promo.d.min", { sum: eur(p.min) })}`;
  return plain(s);
}
// Nuolaidos, tinkančios prekei (prekės puslapiui): be kodo arba su įvestu kodu; rinkinio pakopos - tik jei prekė rinkinyje
function promosFor(prod) {
  const u = { id: prod.id, type: typeOf(prod), scent: prod.scent || "", cats: prod.categories || [] };
  return PROMOS().filter(p => {
    if (!promoLive(p, { codes: promoCodes() })) return false;
    if (p.kind === "tiers" && p.rule.group === "scent") return !!(prod.scent && SCENT_SETS().get(prod.scent));
    if (p.kind === "gift") return p.rule.needs.includes(u.type) || p.rule.choices.types.includes(u.type) || p.rule.choices.products.includes(u.id);
    return targetHit(p.rule.target, u);
  });
}
// v68: kai prekės puslapyje rodomas kvapo rinkinys (kit) - rinkinio nuolaidos čia nekartojame
function promoNoteHTML(prod, { kit = false } = {}) {
  const list = promosFor(prod)
    .filter(p => p.kind !== "ship" && !(kit && p.kind === "tiers" && p.rule.group === "scent"))
    .slice(0, 2);
  if (!list.length) return "";
  return `<ul class="promoNotes">${list
    .map(p => {
      const set = p.kind === "tiers" && p.rule.group === "scent" ? SCENT_SETS().get(prod.scent) : null;
      const body = `<span class="promoIco" aria-hidden="true">${glyph(p.kind === "gift" ? "gift" : "tag")}</span><span><b>${esc(promoLabel(p))}</b><small>${esc(nb(promoDesc(p)))}</small></span>`;
      return `<li>${set ? `<a href="rinkiniai/${esc(set.id)}" data-nav>${body}${glyph("chev-right")}</a>` : `<div>${body}</div>`}</li>`;
    })
    .join("")}</ul>`;
}

// ── Krepšelis: patarimai, dovanos, kodas ──
function promoHintsHTML() {
  const pc = cartPricing();
  const rows = [];
  for (const h of pc.hints) {
    const p = promoById(h.id);
    if (!p) continue;
    if (h.kind === "tiers" && h.group) {
      const s = SCENT_SETS().get(h.group);
      if (!s) continue;
      const left = s.items.filter(x => inStock(x) && !state.cart.some(l => l.id === x.id && !l.gift)).length;
      if (left < h.need) continue;
      rows.push(`<a class="promoHint" href="rinkiniai/${esc(s.id)}" data-nav><span class="promoIco">${glyph("tag")}</span><span>${esc(nb(tn("promo.hintSet", h.need, { name: s.name, pct: h.pct })))}</span>${glyph("chev-right")}</a>`);
    } else if (h.kind === "shipSet") {
      // v68: iki nemokamo pristatymo rinkiniui trūksta 1-2 to paties kvapo gaminių
      const s = SCENT_SETS().get(h.group);
      if (!s || pc.freeShip) continue;
      const left = s.items.filter(x => inStock(x) && !state.cart.some(l => l.id === x.id && !l.gift)).length;
      if (left < h.need) continue;
      rows.push(`<a class="promoHint" href="rinkiniai/${esc(s.id)}" data-nav><span class="promoIco">${glyph("truck")}</span><span>${esc(nb(tn("promo.hintShipSet", h.need, { name: s.name })))}</span>${glyph("chev-right")}</a>`);
    } else if (h.kind === "tiers") {
      rows.push(`<div class="promoHint"><span class="promoIco">${glyph("tag")}</span><span>${esc(nb(tn("promo.hintMore", h.need, { label: promoLabel(p), pct: h.pct })))}</span></div>`);
    } else if (h.kind === "gift") {
      const what = h.missing.map(id => TYPE.get(id)?.one || TYPE.get(id)?.name || id).join(", ");
      rows.push(`<a class="promoHint" href="${esc(h.missing[0])}" data-nav><span class="promoIco">${glyph("gift")}</span><span>${esc(nb(t("promo.hintGift", { what, label: promoLabel(p) })))}</span>${glyph("chev-right")}</a>`);
    }
  }
  return rows.length ? `<div class="promoHints">${rows.slice(0, 2).join("")}</div>` : "";
}
const giftChoices = p =>
  PRODUCTS.filter(x => inStock(x) && (p.rule.choices.products.length ? p.rule.choices.products.includes(x.id) : true) && (p.rule.choices.types.length ? p.rule.choices.types.includes(typeOf(x)) : true)).sort(
    (a, b) => a.rank - b.rank
  );
function promoGiftsHTML() {
  const pc = cartPricing();
  return pc.gifts
    .filter(g => g.ok && g.used < g.qty)
    .map(g => {
      const p = promoById(g.id);
      if (!p || !giftChoices(p).length) return "";
      return `<button class="promoGift" type="button" data-gift-pick="${esc(p.id)}"><span class="promoIco">${glyph("gift")}</span><span><b>${esc(promoLabel(p))}</b><small>${esc(t("promo.giftChoose"))}</small></span>${glyph("chev-right")}</button>`;
    })
    .join("");
}
function openGiftPicker(id) {
  const p = promoById(id);
  if (!p) return;
  const list = giftChoices(p);
  openSheet({
    title: promoLabel(p),
    html: `<div class="sheetPad"><p class="giftLead">${esc(nb(t("promo.giftLead")))}</p><div class="group giftList">${list
      .map(
        x =>
          `<button class="row giftRow" type="button" data-gift-add="${esc(x.id)}"><span class="giftArt">${artImg(x)}</span><span class="rowTxt">${esc(x.name)}<small>${esc(sizeLabel(defaultMl(x), x))}</small></span><span class="giftFree"><s class="money">${eur(
            priceOf(x, defaultMl(x))
          )}</s><b>${t("common.free")}</b></span></button>`
      )
      .join("")}</div></div>`
  });
  $("#sheetBody").addEventListener("click", e => {
    const b = e.target instanceof Element && e.target.closest("[data-gift-add]");
    if (!b) return;
    addGiftLine(id, b.dataset.giftAdd);
    closeSheet();
    toast(t("promo.giftAdded"), { icon: "gift" });
  });
}
function promoCodeHTML() {
  const c = promoCodeRow();
  if (c) {
    const p = promoById(c.row.id);
    const used = cartPricing().applied.some(a => a.id === c.row.id);
    return `<div class="codeBox on"><span class="codeChip">${glyph("tag")}<b>${esc(c.code)}</b></span><span class="codeTxt">${esc(p ? promoLabel(p) : "")}${used ? "" : `<small>${esc(t("promo.codeIdle"))}</small>`}</span><button class="linkBtn" type="button" data-code-remove>${t("promo.codeRemove")}</button></div>`;
  }
  return `<form class="codeBox" data-code-form><label class="codeField"><span class="sr">${t("promo.code")}</span><input name="code" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="40" placeholder="${esc(t("promo.codePh"))}" enterkeyhint="done" /></label><button class="btn ghost" type="submit">${t("promo.codeApply")}</button></form>`;
}
async function applyPromoCode(form) {
  const input = $("input", form);
  const code = promoCode(input.value);
  if (code.length < 3) return input.focus();
  const btn = $("button", form);
  btn.disabled = true;
  try {
    const res = await sbFn("shop/promo", { method: "POST", body: JSON.stringify({ code, lang: LANG }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.promo) throw Object.assign(new Error(data.error || "code"), { user: data.error || t("promo.codeBad") });
    const p = data.promo;
    // Serveris grąžina normPromo pavidalą - atgal į bazės eilutės pavidalą (normPromo jį vėl sutvarko)
    const row = { id: p.id, kind: p.kind, name: p.name, label: p.label, code: p.code, min_total: p.min, starts_at: p.starts ? new Date(p.starts).toISOString() : null, ends_at: p.ends ? new Date(p.ends).toISOString() : null, stack: p.stack, sort: p.sort, rule: p.rule, i18n: p.i18n };
    promoCodeRow.v = { code, row };
    store.set(PROMO_KEY, promoCodeRow.v);
    emit("promo");
    toast(t("promo.codeOk", { code }), { icon: "check" });
  } catch (err) {
    btn.disabled = false;
    toast(err.user || (navigator.onLine ? t("promo.codeBad") : t("errors.offline")), { icon: "info", ms: 3600 });
  }
}
function removePromoCode() {
  promoCodeRow.v = null;
  store.set(PROMO_KEY, null);
  emit("promo");
}
// Netinkamos dovanos (sąlyga nebeįvykdyta) - pašalinamos iš krepšelio
onChange(what => {
  if (what !== "cart" && what !== "promo" && what !== "catalog") return;
  const bad = cartPricing().badGifts;
  if (!bad.length) return;
  const before = state.cart.length;
  state.cart = state.cart.filter(l => !(l.gift && bad.includes(lineKey(l))));
  if (state.cart.length !== before) {
    saveCart();
    toast(t("promo.giftGone"), { icon: "info" });
  }
});
document.addEventListener("click", e => {
  const tx = e.target instanceof Element ? e.target : null;
  if (!tx) return;
  const g = tx.closest("[data-gift-pick]");
  if (g) return openGiftPicker(g.dataset.giftPick);
  if (tx.closest("[data-code-remove]")) return removePromoCode();
});
document.addEventListener("submit", e => {
  if (e.target instanceof Element && e.target.matches("[data-code-form]")) {
    e.preventDefault();
    applyPromoCode(e.target);
  }
});
