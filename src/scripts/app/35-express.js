// 35 - Greitasis mokėjimas (v41c): Apple Pay / Google Pay mygtukai prekės puslapyje („Pirkti dabar“ - tik ši prekė, krepšelis
// lieka), mini krepšelyje ir krepšelio puslapyje (visas krepšelis). Tai ta pati Stripe sesija parduotuvėje kaip 34-pay.js
// (shop/checkout, express: "product" | "cart"): kainas, nuolaidas ir pristatymą skaičiuoja serveris, užsakymą ir laiškus -
// webhook (checkout.session.completed), padėkos puslapis - tas pats. Pristatymas piniginėje: pasirinktas paštomatas arba
// kurjerio būdai pirkėjo šalyje (adresas - iš Apple Pay / Google Pay). Mygtukas rodomas tik jei naršyklė gali mokėti
// Apple Pay / Google Pay - kitaip niekas nekuriama; apmokėjimą parduotuvėje išjungus administravime - mygtukų nėra.
// Rodoma, kai administravime įjungta „Apple Pay / Google Pay mygtukai“ (settings.payments.express) - nepriklauso nuo
// apmokėjimo lango (Stripe puslapis ar parduotuvė). Sesija sukuriama, kai mygtuko vieta parodoma, ir atnaujinama pasikeitus prekėms (talpa, kiekis, krepšelis, pristatymas);
// sesija galioja 35 min. - po 30 min. sukuriama nauja. Vietos: [data-xp] (xpSlot).
// v47 (Vaido sprendimas): Apple Pay / Google Pay mygtukų prekės puslapyje, mini krepšelyje ir krepšelyje NĖRA -
// jie trukdė (šokinėjo vaizdas). Apple Pay / Google Pay lieka tik Stripe apmokėjimo puslapyje. Grąžinti - XP_ON = true.
const XP_ON = false;
const XP = { slots: new Map(), cache: new Map(), off: !XP_ON, seq: 0 };
const XP_TTL = 30 * 60 * 1000;

// Ar verta kurti sesiją: Apple Pay (Safari, iOS) arba Google Pay (Chrome, Edge, Android). Firefox ir Safari be Apple Pay - ne.
function walletLikely() {
  try {
    if (window.ApplePaySession?.canMakePayments?.()) return true;
  } catch {}
  const ua = navigator.userAgent;
  const safari = /Safari/.test(ua) && !/Chrome|Chromium|CriOS|Edg|Android/.test(ua);
  return !!window.PaymentRequest && !/Firefox|FxiOS/.test(ua) && !safari;
}
const xpLine = l => (l.picks ? { id: l.id, qty: l.qty, picks: l.picks } : l.gift ? { id: l.id, ml: l.ml, qty: 1, gift: l.gift } : { id: l.id, ml: l.ml, qty: l.qty });
// Ką perka: prekės puslapyje - pasirinkta talpa ir kiekis; krepšelyje - viskas su nuolaidos kodu ir dovanų pakavimu
function xpBody(kind) {
  const shipping = { country: state.ship.country, method: state.ship.method, locker: shipLocker() };
  if (kind === "product") {
    const p = BY_ID.get(pdState.id);
    if (!p || !inStock(p) || !pdState.ml) return null;
    return { express: kind, items: [{ id: p.id, ml: pdState.ml, qty: pdState.qty }], shipping };
  }
  if (!state.cart.length) return null;
  return {
    express: kind,
    items: state.cart.map(xpLine),
    code: promoCodes()[0] || undefined,
    shipping,
    gift: state.gift.on ? { on: true, note: state.gift.note.trim() } : null
  };
}

// Vieta mygtukui: tuščia, kol nežinoma, ar piniginė yra; yra - švelniai atsiranda
const xpSlotHTML = kind => (SB && !XP.off && walletLikely() ? `<div class="xpSlot" data-xp="${kind}" hidden></div>` : "");

function xpDrop(name) {
  const s = XP.slots.get(name);
  if (!s) return;
  clearTimeout(s.timer);
  s.ro?.disconnect();
  try {
    s.el?.destroy?.();
  } catch {}
  XP.slots.delete(name);
}

// Prijungia mygtuką vietoje host (name - „product“, „mini“, „cart“); delay - kad puslapis spėtų nusipiešti
function xpMount(name, host, kind, delay = 0) {
  if (!host || XP.off || !SB) return;
  const body = xpBody(kind);
  const prev = XP.slots.get(name);
  if (!body) return xpDrop(name);
  const key = JSON.stringify([body, LANG]);
  if (prev && prev.host === host && prev.key === key && Date.now() - prev.at < XP_TTL) return;
  xpDrop(name);
  const s = { host, key, at: Date.now(), seq: ++XP.seq, el: null, timer: 0 };
  XP.slots.set(name, s);
  s.timer = setTimeout(() => xpStart(name, s, body, kind), delay);
}
async function xpSession(key, body) {
  const hit = XP.cache.get(key);
  if (hit && Date.now() - hit.at < XP_TTL) return hit.data;
  const res = await sbFn("shop/checkout", { method: "POST", body: JSON.stringify({ lang: LANG, market: MARKET.code || undefined, site: SITE_ROOT.replace(/\/$/, ""), ...body }) });
  const data = await res.json().catch(() => ({}));
  if (res.ok && data.ui === "none") XP.off = true; // administravime išjungta - daugiau neklausiama
  if (!(res.ok && data.ui === "elements" && data.client_secret && data.pk)) return null;
  XP.cache.clear();
  XP.cache.set(key, { data, at: Date.now() });
  return data;
}
async function xpStart(name, s, body, kind) {
  const live = () => XP.slots.get(name) === s && s.host.isConnected;
  try {
    const [data, Stripe] = await Promise.all([xpSession(s.key, body), loadStripeJs()]);
    if (!live() || !data) return void (data || (s.host.hidden = true));
    const stripe = Stripe(data.pk, { locale: { en: "en-GB", pl: "pl" }[LANG] || "lt" });
    const ap = ckAppearance();
    ap.variables.borderRadius = ckVar("--r-btn", "20px");
    const co = stripe.initCheckoutElementsSdk({ clientSecret: data.client_secret, elementsOptions: { appearance: ap } });
    const el = co.createExpressCheckoutElement({
      buttonHeight: kind === "product" || name === "cart" ? 55 : 50,
      buttonTheme: { applePay: "black", googlePay: "black" },
      buttonType: kind === "product" ? { applePay: "buy", googlePay: "buy" } : { applePay: "check-out", googlePay: "checkout" },
      paymentMethods: { applePay: "auto", googlePay: "auto", link: "never", paypal: "never", amazonPay: "never", klarna: "never" },
      layout: { maxColumns: 1, maxRows: 1, overflow: "never" }
    });
    s.el = el;
    // v41f: mygtukas rodomas pagal tai, ką Stripe nupiešė (be piniginės jo langelis susitraukia iki ~2 px) - nepriklauso
    // nuo įvykių, kurių Safari / Stripe.js versija gali neperduoti. Įvykis, kad piniginės nėra, - tik kad nekurtume sesijų.
    const avail = pm => {
      if (!pm || !live() || Object.values(pm).some(Boolean)) return;
      XP.off = true;
      s.host.hidden = true;
    };
    el.on("availablepaymentmethodschange", e => avail(e?.paymentMethods));
    el.on("ready", e => avail(e?.availablePaymentMethods));
    let actions = null;
    el.on("confirm", async ev => {
      if (kind === "cart") store.set("vaidore_pending_v1", { at: Date.now(), session: data.id || null });
      track("Mokėjo greitai", { kur: name });
      const r = await (actions || (await co.loadActions()).actions)?.confirm({ expressCheckoutConfirmEvent: ev });
      // Sėkmė - Stripe nukreipia į padėkos puslapį; čia - tik klaida
      if (r?.type === "error") {
        XP.cache.clear();
        toast(r.error?.message || t("pay.errFail"), { icon: "info", ms: 5000 });
      }
    });
    s.host.innerHTML = "";
    s.host.hidden = false;
    el.mount(s.host);
    s.ro = new ResizeObserver(() => s.host.classList.toggle("on", s.host.offsetHeight > 20));
    s.ro.observe(s.host);
    const lr = await co.loadActions();
    if (lr.type === "success") actions = lr.actions;
    // Sesija pasensta - nauja tame pačiame lange
    s.timer = setTimeout(() => {
      if (!live()) return;
      XP.cache.delete(s.key);
      s.at = 0;
      xpMount(name, s.host, kind);
    }, XP_TTL);
  } catch (err) {
    logError("express", err);
    if (XP.slots.get(name) === s) s.host.hidden = true;
  }
}

// Vietos: prekės puslapis (renderProduct, talpos ir kiekio keitimas), mini krepšelis (renderMini), krepšelis (renderCart)
const xpProduct = (delay = 500) => xpMount("product", $("#productRoot [data-xp]"), "product", delay);
const xpMini = () => xpMount("mini", $("#mini [data-xp]"), "cart", 150);
const xpCart = () => xpMount("cart", $("#cartRoot [data-xp]"), "cart", 250);
