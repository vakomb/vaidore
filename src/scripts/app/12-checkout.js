// 12 - Apmokėjimas: krepšelis siunčiamas Supabase funkcijai shop/checkout (supabase/functions) - veikia ir
// Vercel, ir GitHub Pages kopijoje. Prisijungusio pirkėjo užsakymas susiejamas su paskyra (Authorization).
// Kainas serveris ima iš savo katalogo kopijos - naršyklėje pakeista kaina nieko nekeičia.
// Siunčiama: items [{ id, ml, qty, picks?, gift? }], code (v40 nuolaidos kodas), shipping { method, locker? }, gift { on, note }.
// Nuolaidas (promo.js) serveris perskaičiuoja pats - naršyklės sumos nesiunčiamos.
// Atsakymas { url } - Stripe Checkout puslapis (kortelė, Apple Pay, Google Pay; adresas - jei ne paštomatas).
// v41: ui: "elements" - jei administravime įjungta, atsakymas { ui: "elements", client_secret, pk } - apmokėjimas
// pačioje parduotuvėje (34-pay.js); { hosted: true } - visada Stripe puslapis (atsarginis kelias).
// v67 (greitis): paspaudus „Apmokėti saugiai“ Stripe puslapis atsidaro iškart - sesija sukuriama IŠ ANKSTO, kai krepšelio
// puslapyje viskas pasirinkta (šalis, būdas, paštomatas, telefonas): `prepCheckout` (po 0,5 s ramybės, mygtuką palietus - iškart).
// Paspaudus naudojama ta pati sesija (vieną kartą), jei krepšelis, pristatymas, kodas ir paskyra nepasikeitė (`ckSig`) ir ji ne senesnė
// nei 10 min. (Stripe langas galioja 35 min.); kitaip - nauja. Nepanaudota sesija tiesiog nustoja galioti (Stripe mokėjimo
// nesukuria, kol pirkėjas nemoka). Kartu iš anksto prisijungiama prie checkout.stripe.com (`preconnectStripe`).
const CK_REUSE_MS = 10 * 60 * 1000;
const CK_MAX_PREP = 8; // daugiausia išankstinių sesijų per puslapio atidarymą
const ck = { sig: "", at: 0, p: null, n: 0, timer: 0 };
function checkoutReady() {
  return !!(SB && state.cart.length && state.ship.country && shipMethods().length && curMethod() && !(needLocker() && (!shipLocker() || !state.ship.phone)));
}
function checkoutBody(inShop) {
  return {
    lang: LANG,
    market: MARKET.code || undefined, // v71: rinka (domenas) - kainos, valiuta ir pristatymas serveryje
    items: state.cart.map(l => (l.picks ? { id: l.id, qty: l.qty, picks: l.picks } : l.gift ? { id: l.id, ml: l.ml, qty: 1, gift: l.gift } : { id: l.id, ml: l.ml, qty: l.qty })),
    code: promoCodes()[0] || undefined,
    shipping: { country: state.ship.country, method: state.ship.method, locker: shipLocker(), phone: needLocker() ? state.ship.phone : undefined },
    gift: state.gift.on ? { on: true, note: state.gift.note.trim() } : null,
    site: SITE_ROOT.replace(/\/$/, ""),
    track: growthCheckoutIds() || undefined, // v71: Meta Conversions API (tik su rinkodaros sutikimu)
    ...(inShop ? { ui: "elements" } : {})
  };
}
const ckSig = body => JSON.stringify([auth.user?.id || "", body]);
async function checkoutRequest(body) {
  const res = await sbFn("shop/checkout", { method: "POST", body: JSON.stringify(body) });
  return { res, data: await res.json().catch(() => ({})) };
}
let stripePreconnected = false;
function preconnectStripe() {
  if (stripePreconnected) return;
  stripePreconnected = true;
  for (const href of ["https://checkout.stripe.com", "https://js.stripe.com"]) {
    const l = document.createElement("link");
    l.rel = "preconnect";
    l.href = href;
    document.head.append(l);
  }
}
function prepCheckout(now = false) {
  clearTimeout(ck.timer);
  if (!checkoutReady() || ui.view !== "cart") return;
  preconnectStripe();
  if (ck.n >= CK_MAX_PREP || navigator.connection?.saveData || !navigator.onLine) return;
  const go = () => {
    if (!checkoutReady() || ui.view !== "cart" || document.hidden) return;
    const body = checkoutBody(!!SB);
    const sig = ckSig(body);
    if (ck.p && ck.sig === sig && Date.now() - ck.at < CK_REUSE_MS) return;
    ck.n++;
    ck.sig = sig;
    ck.at = Date.now();
    ck.p = checkoutRequest(body).catch(() => null);
  };
  if (now) go();
  else ck.timer = setTimeout(go, 500);
}
// Grįžus iš Stripe mygtuku „Atgal“ (puslapis iš naršyklės talpyklos) - mygtukas ne „kraunasi“
addEventListener("pageshow", e => {
  if (e.persisted && ui.view === "cart" && $("#payBtn.loading")) renderCart();
});
async function startCheckout(btn, { hosted = false } = {}) {
  if (!state.cart.length) return;
  if (!state.ship.country) {
    toast(t("ship.chooseCountry"), { icon: "info" });
    return openCountryPicker();
  }
  if (!shipMethods().length) return toast(t("ship.noMethods"), { icon: "info" });
  // v42c: pristatymo būdas nepasirinktas - parodoma, kur pasirinkti
  if (!curMethod()) {
    toast(t("ship.pickMethod"), { icon: "info" });
    if (ui.view !== "cart") return navigate("krepselis");
    const box = $("#shipKinds");
    box?.closest(".dSec")?.scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth", block: "center" });
    box?.classList.remove("need");
    void box?.offsetWidth;
    box?.classList.add("need");
    return;
  }
  if (needLocker() && !shipLocker()) {
    toast(t("locker.choose"), { icon: "info" });
    return ui.view === "cart" ? focusPoint() : navigate("krepselis");
  }
  // v43b: paštomatui - telefonas (SMS su atsiėmimo kodu)
  if (needLocker() && !state.ship.phone) {
    toast(t("ship.phoneNeed"), { icon: "info" });
    if (ui.view !== "cart") return navigate("krepselis");
    const box = $("#shipPhoneBox");
    box?.scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth", block: "center" });
    box?.classList.remove("need");
    void box?.offsetWidth;
    box?.classList.add("need");
    $("#shipPhone")?.focus({ preventScroll: true });
    return;
  }
  const label = btn.innerHTML;
  const inShop = !hosted && !!SB;
  if (inShop) loadStripeJs().catch(() => {}); // Stripe.js kraunasi kartu su sesija
  btn.classList.add("loading");
  btn.innerHTML = `<span class="spin"></span>${t("checkout.connecting")}`;
  try {
    clearTimeout(ck.timer);
    const body = checkoutBody(inShop);
    const sig = ckSig(body);
    // v67: iš anksto sukurta sesija (jei tas pats krepšelis) - Stripe atsidaro be laukimo; nepavyko - nauja užklausa
    // Sesija panaudojama vieną kartą (grįžus atgal - ruošiama nauja)
    const pre = ck.p && ck.sig === sig && Date.now() - ck.at < CK_REUSE_MS ? ck.p : null;
    ck.p = null;
    let r = pre ? await pre : null;
    // naudojamas tik paruoštas Stripe puslapis (url); parduotuvės langas (elements) - visada nauja sesija
    if (!r?.res.ok || !r.data?.url) r = await checkoutRequest(body);
    const { res, data } = r;
    if (res.ok && data.ui === "elements" && data.client_secret && data.pk) {
      btn.classList.remove("loading");
      btn.innerHTML = label;
      track("Pradėjo apmokėjimą", { suma: Math.round(cartSubtotal()), kur: "parduotuvėje" });
      return openPay(data, btn);
    }
    if (res.ok && data.url) {
      track("Pradėjo apmokėjimą", { suma: Math.round(cartSubtotal()) });
      store.set("vaidore_pending_v1", { at: Date.now(), session: data.id || null });
      location.href = data.url;
      return;
    }
    throw Object.assign(new Error(data.error || `HTTP ${res.status}`), { user: res.status >= 400 && res.status < 500 && res.status !== 404 ? data.error : null });
  } catch (err) {
    logError("checkout", err);
    btn.classList.remove("loading");
    btn.innerHTML = label;
    const offline = !navigator.onLine;
    if (err.user) return toast(err.user, { icon: "info", ms: 5000 });
    toast(offline ? t("errors.offline") : t("checkout.unavailable"), {
      icon: "info",
      ms: 4200,
      action: offline ? null : t("checkout.write"),
      onAction: () => (location.href = `mailto:${SET.company.email}?subject=${encodeURIComponent(t("checkout.mailSubject"))}`)
    });
  }
}
