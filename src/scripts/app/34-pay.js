// 34 - Apmokėjimas parduotuvėje (v41): Stripe Elements su Checkout Sessions - be Stripe puslapio, vientisai su parduotuve.
// Serveris (shop/checkout, ui: "elements") sukuria sesiją ir grąžina client_secret + viešą raktą; kainas, nuolaidas ir
// pristatymą skaičiuoja serveris (tas pats kaip Stripe puslapyje). Ekranas - visas langas kaip iOS programėlėje:
// didelė mokėtina suma (+ „Sutaupote …“), kompiuteryje - ir prekių nuotraukos (telefone jų nėra); „Peržiūrėti čekį“ su raudonu
// prekių skaičiuku - prekės (nuotrauka, pavadinimas, kiekis, kaina; nuolaida - perbraukta sena kaina), pristatymas, nuolaidos
// pavadinimais, suma. Pristatymas (v41c): pavadinimas - būdas + laikas („2-4 d. d.“), paantraštė - paštomatas ir adresas,
// „Nemokamai“ - paryškinta. Toliau - Apple Pay / Google Pay, kontaktai, mokėjimo būdas.
// v41g: kaip iOS programėlėje - pristatymas iškart po Apple Pay (vežėjo ženklas: Omniva / DPD / LP Express), kontaktai - viena
// sugrupuota dėžutė (el. paštas, telefonas), be vardo ir pavardės laukų.
// v41h: šriftai kaip Stripe puslapyje (sistemos šriftas - iPhone SF Pro, --font-system), antraštės „Kontaktinė informacija“,
// „Mokėjimo būdas“; telefonas su šalies vėliava ir kodu (CK_DIAL, pagal pristatymo šalį); „Perku kaip įmonė“ - varnelė;
// apačioje - sąlygos, grąžinimas, „Platforma stripe | Sąlygos · Privatumas“. Pristatymo blokas ir prilipęs „Mokėti“ - kaip v41g.
// Nepavyko įkelti Stripe - atsarginis Stripe puslapis (startCheckout(btn, { hosted: true })). Stripe.js - tik iš js.stripe.com.
const STRIPE_JS = "https://js.stripe.com/endive/stripe.js";
const pay = { data: null, co: null, actions: null, els: [], busy: false, ro: null, ses: null };
const ckBusy = () => pay.busy;

function loadStripeJs() {
  if (window.Stripe) return Promise.resolve(window.Stripe);
  if (loadStripeJs.p) return loadStripeJs.p;
  loadStripeJs.p = new Promise((ok, no) => {
    const s = document.createElement("script");
    s.src = STRIPE_JS;
    s.async = true;
    s.onload = () => (window.Stripe ? ok(window.Stripe) : no(new Error("Stripe.js")));
    s.onerror = () => {
      loadStripeJs.p = null;
      s.remove();
      no(new Error("Stripe.js"));
    };
    document.head.appendChild(s);
  });
  return loadStripeJs.p;
}

// Stripe laukų išvaizda - iš tų pačių dizaino kintamųjų (01-tokens.css), šriftas Jost
const ckVar = (name, fb) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fb;
function ckAppearance() {
  const ink = ckVar("--ink", "#121212");
  const brand = ckVar("--brand", "#111111");
  const line = ckVar("--line2", "#d6d6d6");
  const soft = ckVar("--ink3", "#6b6b6b");
  return {
    theme: "stripe",
    variables: {
      colorPrimary: brand,
      colorText: ink,
      colorTextSecondary: soft,
      colorTextPlaceholder: soft,
      colorBackground: ckVar("--bg", "#ffffff"),
      colorDanger: ckVar("--red", "#be123c"),
      fontFamily: ckVar("--font-system", "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"),
      fontSizeBase: "16px",
      fontWeightNormal: "400",
      fontWeightMedium: "500",
      borderRadius: "12px",
      spacingUnit: "4px",
      gridRowSpacing: "14px",
      focusBoxShadow: `0 0 0 3px ${ckVar("--brand-ring", "rgba(17,17,17,.14)")}`,
      focusOutline: "none"
    },
    rules: {
      ".Input": { border: `1px solid ${line}`, boxShadow: "none", padding: "14px" },
      ".Input:focus": { borderColor: brand },
      ".Label": { fontWeight: "500", color: soft, fontSize: "14px" },
      ".Tab, .AccordionItem, .PickerItem": { border: `1px solid ${line}`, boxShadow: "none" },
      ".Tab--selected, .PickerItem--selected": { borderColor: brand, boxShadow: `0 0 0 1px ${brand}` }
    }
  };
}

// ── Duomenys ekranui: krepšelio eilutės (ta pati nuolaidų logika kaip serverio - promo.js) ──
function ckRows() {
  return state.cart.map(l => {
    const disc = isDisc(l.id);
    const p = disc ? BY_ID.get(l.picks[0]) : BY_ID.get(l.id);
    const pl = pricedLine(l);
    const full = linePrice(l) * l.qty;
    const now = l.gift ? 0 : pl ? pl.total / 100 : full;
    const name = disc ? DISC.name : p ? p.name : "";
    const sub = disc ? "" : p ? sizeLabel(l.ml, p) : "";
    return { key: lineKey(l), p, name, sub, qty: l.qty, full, now, gift: !!l.gift };
  });
}
const ckMoney = c => eur(c / 100);
// Sesijos (Stripe) sumos centais; nėra - vietinis skaičiavimas
function ckTotals() {
  const rows = ckRows();
  const items = rows.reduce((s, r) => s + r.full, 0);
  const now = rows.reduce((s, r) => s + r.now, 0);
  const ship = shipPrice() || 0;
  const tot = pay.ses?.total || {};
  const cents = x => (x && Number.isFinite(Number(x.minorUnitsAmount)) ? Number(x.minorUnitsAmount) : null);
  const total = cents(tot.total) ?? Math.round((now + ship + giftPrice()) * 100);
  const shipping = cents(tot.shippingRate) ?? Math.round(ship * 100);
  const save = rows.reduce((s, r) => s + (r.gift ? 0 : r.full - r.now), 0);
  return { items: Math.round(items * 100), discount: Math.round((items - now) * 100), save: Math.round(save * 100), shipping, gift: Math.round(giftPrice() * 100), total };
}

// ── Piešimas ──
function ckThumbsHTML(rows) {
  return rows
    .map(
      r =>
        `<span class="ckThumb" style="--tint:${r.p?.look?.tint || "transparent"}">${r.p ? artImg(r.p, { eager: true }) : ""}${r.qty > 1 ? `<i class="ckQty">${r.qty}</i>` : ""}</span>`
    )
    .join("");
}
// Pristatymo laikas: išsiuntimas + vežėjo dienos (kaip prekės puslapyje - deliveryEta)
function ckEta(m) {
  const rng = v => {
    const x = String(v || "").match(/(\d+)\s*(?:[\u2013-]\s*(\d+))?/);
    return x ? [Number(x[1]), Number(x[2] || x[1])] : null;
  };
  const s = rng(m?.days);
  if (!s) return "";
  const d = rng(dispatchText()) || [0, 0];
  const lo = d[0] + s[0];
  const hi = d[1] + s[1];
  return nb(t("ship.days", { d: lo === hi ? lo : `${lo}-${hi}` }));
}
// Pristatymas: pavadinimas - būdas + laikas, paantraštė - paštomatas ir jo adresas (kurjeriui - šalis); nemokamai - paryškinta.
// „Keisti“ - skilties antraštėje (grįžta į krepšelį); čekyje - be rėmelio (change = false)
function ckShipHTML(change) {
  const m = curMethod();
  const lk = pay.data?.locker ? shipLocker() : null;
  const T = ckTotals();
  const eta = ckEta(m);
  const addr = lk ? [lk.addr, lk.city].filter(Boolean).join(", ") : "";
  const sub = lk ? `<span class="ckShipSub"><b>${esc(lk.name || "")}</b>${addr ? `<span>${esc(addr)}</span>` : ""}</span>` : state.ship.country ? `<span class="ckShipSub"><span>${esc(regionName(state.ship.country))}</span></span>` : "";
  return `<div class="ckShip${change ? "" : " plain"}">
${carrierMark(m, "ckShipIco") || `<span class="ckShipIco" aria-hidden="true">${glyph(lk || isLocker(m) ? "locker" : "truck")}</span>`}
<span class="ckShipTop"><b class="ckShipName">${esc(methodName(m))}</b>${eta ? `<span class="ckEta">${glyph("clock")}${esc(eta)}</span>` : ""}</span>
<span class="ckShipEnd">${T.shipping ? `<b class="money">${ckMoney(T.shipping)}</b>` : `<b class="ckFree">${t("common.free")}</b>`}</span>
${sub}
</div>`;
}
// Pritaikytos nuolaidos (pavadinimas - suma); serverio sesija skaičiuoja tą patį (promo.js)
function ckDiscRows(T) {
  const rows = cartPricing()
    .applied.filter(a => a.amount > 0 && a.kind !== "ship")
    .map(a => ({ label: promoLabel(promoById(a.id)) || t("pay.discount"), amount: a.amount }));
  if (!rows.length && T.discount > 0) rows.push({ label: t("pay.discount"), amount: T.discount });
  return rows;
}
function ckReceiptHTML() {
  const rows = ckRows();
  const T = ckTotals();
  const row = r => `<li class="rcRow">
<span class="ckThumb sm" style="--tint:${r.p?.look?.tint || "transparent"}">${r.p ? artImg(r.p) : ""}</span>
<span class="rcName"><b>${esc(r.name)}</b><small>${esc(nb([r.sub, t("pay.qty", { n: r.qty })].filter(Boolean).join(" · ")))}</small></span>
<span class="rcPrice">${r.now < r.full - 0.004 ? `<s class="money">${eur(r.full)}</s>` : ""}<b class="money${r.gift ? " ckFree" : ""}">${r.gift ? t("common.free") : eur(r.now)}</b></span>
</li>`;
  const sum = (label, v, cls = "") => `<div class="rcSum${cls}"><span>${label}</span><b class="money">${v}</b></div>`;
  return `<div class="rcPanel" role="dialog" aria-modal="true" aria-labelledby="rcTitle" tabindex="-1">
<div class="grabber" aria-hidden="true"></div>
<header class="rcHead"><h3 id="rcTitle">${t("pay.receiptTitle")}</h3><button class="roundBtn" type="button" data-rc-close aria-label="${t("common.close")}">${glyph("x")}</button></header>
<div class="rcBody">
<ul class="rcList">${rows.map(row).join("")}</ul>
<p class="rcLabel">${t("pay.delivery")}</p>
${ckShipHTML(false)}
<div class="rcSums">
${sum(t("pay.items"), ckMoney(T.items))}
${ckDiscRows(T)
  .map(d => sum(esc(d.label), `-${ckMoney(d.amount)}`, " isDisc"))
  .join("")}
${T.gift > 0 ? sum(t("cart.giftWrap"), ckMoney(T.gift)) : ""}
${T.shipping ? sum(t("pay.shipping"), ckMoney(T.shipping)) : `<div class="rcSum"><span>${t("pay.shipping")}</span><b class="ckFree">${t("common.free")}</b></div>`}
${sum(t("pay.total"), ckMoney(T.total), " isTotal")}
<p class="rcNote">${t("pay.vatNote")}</p>
</div>
</div>
</div>`;
}
// Sutaupoma suma - po mokėtina suma (tik jei yra nuolaidų)
const ckSaveHTML = T => (T.save > 0 ? `<span class="ckSave" id="ckSave">${t("pay.saved", { sum: ckMoney(T.save) })}</span>` : "");
// Telefono šalies kodai (ES + JK - pristatymo zonos); vėliava - emoji iš šalies kodo
const CK_DIAL = { LT: "370", LV: "371", EE: "372", PL: "48", DE: "49", FI: "358", SE: "46", DK: "45", NL: "31", BE: "32", LU: "352", FR: "33", IE: "353", AT: "43", CZ: "420", SK: "421", HU: "36", SI: "386", HR: "385", IT: "39", ES: "34", PT: "351", GR: "30", CY: "357", MT: "356", RO: "40", BG: "359", GB: "44" };
const ckFlag = cc => String.fromCodePoint(...[...cc].map(c => 127397 + c.charCodeAt(0)));
const ckCcLabel = cc => `${ckFlag(cc)} +${CK_DIAL[cc]}`;
// Įsimintas numeris „+370…“ - šalis ir vietinė dalis
function ckSplitPhone(v, cc) {
  const s = String(v || "").replace(/[^\d+]/g, "");
  if (!s.startsWith("+")) return { cc, num: String(v || "") };
  const hit = Object.entries(CK_DIAL)
    .sort((a, b) => b[1].length - a[1].length)
    .find(([, d]) => s.startsWith(`+${d}`));
  return hit ? { cc: hit[0], num: s.slice(hit[1].length + 1) } : { cc, num: s };
}
function ckTelHTML(val) {
  const ship = CK_DIAL[state.ship.country] ? state.ship.country : "LT";
  const { cc, num } = ckSplitPhone(val, ship);
  const opts = Object.keys(CK_DIAL)
    .map(c => ({ c, n: regionName(c) }))
    .sort((a, b) => a.n.localeCompare(b.n, LOCALE))
    .map(({ c, n }) => `<option value="${c}"${c === cc ? " selected" : ""}>${ckFlag(c)} ${esc(n)} +${CK_DIAL[c]}</option>`)
    .join("");
  return `<div class="ckField ckTel"><label class="ckCc"><span id="ckCcShow">${ckCcLabel(cc)}</span>${glyph("chev-down")}<select id="ckCc" aria-label="${esc(t("pay.dial"))}">${opts}</select></label><label class="sr" for="ckPhone">${t("pay.phone")}</label><input id="ckPhone" type="tel" autocomplete="tel-national" inputmode="tel" placeholder="${esc(t("pay.phone"))}" value="${esc(num)}" /><em class="ckFieldErr" hidden></em></div>`;
}
function ckLinks() {
  const a = (rel, txt) => `<a href="${absUrl(rel)}" target="_blank" rel="noopener">${esc(txt)}</a>`;
  return { terms: a("salygos", t("pay.termsLink")), privacy: a("privatumas", t("pay.privacyLink")) };
}
function renderPay() {
  const d = pay.data;
  const rows = ckRows();
  const T = ckTotals();
  const prof = auth.profile || {};
  const email = auth.user?.email || "";
  const field = (id, label, type, val, auto, extra = "") =>
    `<label class="ckField" for="${id}"><span>${label}</span><input id="${id}" type="${type}" autocomplete="${auto}" value="${esc(val || "")}"${extra} /><em class="ckFieldErr" hidden></em></label>`;
  const ph = k => ` placeholder="${esc(t(k))}"`;
  const lk = ckLinks();
  $("#ck").innerHTML = `<header class="ckHead">
<button class="ckBack" type="button" data-pay-close>${glyph("x")}<span>${t("cart.title")}</span></button>
<h2 id="ckTitle">${t("pay.title")}</h2>
<button class="ckRcBtn" type="button" data-pay-receipt>${glyph("doc")}<span>${t("pay.receipt")}</span><i class="ckCount" id="ckCount" aria-label="${esc(t("pay.count", { n: cartCount() }))}">${cartCount()}</i></button>
</header>
<div class="ckScroll" id="ckScroll">
<div class="ckInner">
<div class="ckItems"><div class="ckThumbs" id="ckThumbs">${ckThumbsHTML(rows)}</div><button class="ckAll" type="button" data-pay-receipt hidden>${t("pay.showAll", { n: rows.length })}</button></div>
<div class="ckTotal"><span>${t("pay.toPay")}</span><b class="money" id="ckTotal">${ckMoney(T.total)}</b>${ckSaveHTML(T)}</div>
${d.terms ? `<label class="ckTerms" id="ckTermsRow"><input type="checkbox" id="ckTerms" /><span>${t("pay.termsAccept", ckLinks())}</span></label>` : ""}
<div class="ckExpress" id="ckExpressWrap"><div id="ckExpress"><div class="ckSkel" style="height:52px"></div></div><div class="ckOr" hidden><span>${t("pay.or")}</span></div></div>
<section class="ckSec"><div class="ckSecHead"><h3>${t("pay.delivery")}</h3><button class="linkBtn" type="button" data-pay-close>${t("common.change")}</button></div><div id="ckShipBox">${ckShipHTML(true)}</div>${d.locker ? "" : `<div class="ckEl" id="ckAddress"><div class="ckSkel" style="height:180px"></div></div>`}</section>
<section class="ckSec"><h3>${t("pay.contact")}</h3>
<div class="ckBox ckGroup">
${email ? `<div class="ckFixed"><span class="sr">${t("pay.email")}</span><b>${esc(email)}</b></div>` : field("ckEmail", t("pay.email"), "email", "", "email", ` inputmode="email" autocapitalize="off" spellcheck="false"${ph("pay.email")}`)}
${ckTelHTML(prof.phone || "")}
</div>
<p class="ckHint">${t("pay.phoneHint")}</p>
</section>
<section class="ckSec"><h3>${t("pay.payment")}</h3><div class="ckEl" id="ckElement"><div class="ckSkel" style="height:220px"></div></div>
${d.taxId ? `<details class="ckCompany"><summary><i class="ckBox2" aria-hidden="true">${glyph("check")}</i>${t("pay.company")}</summary><div class="ckEl" id="ckTaxId"></div></details>` : ""}
</section>
${d.terms ? "" : `<p class="ckNote">${t("pay.terms", lk)} ${nb(t("pay.returns", { n: SET.returnDays || 14 }))}</p>`}
<p class="ckPowered"><span>${t("pay.powered")} <b>stripe</b></span><a href="${absUrl("salygos")}" target="_blank" rel="noopener">${t("pay.termsShort")}</a><a href="${absUrl("privatumas")}" target="_blank" rel="noopener">${t("pay.privacyShort")}</a></p>
</div>
</div>
<footer class="ckBar">
<p class="ckErr" id="ckErr" role="alert" hidden></p>
<button class="btn primary ckBtn" type="button" id="ckBtn" disabled>${glyph("lock")}<span>${t("pay.pay", { sum: ckMoney(T.total) })}</span></button>
<p class="ckSecure">${glyph("shield")}<span>${t("pay.secure")}</span></p>
</footer>
<div class="ckRc" id="ckRc" hidden></div>`;
  hydrateIcons($("#ck"));
  fitPayThumbs();
}
// Visos nuotraukos vienoje eilutėje; netelpa - matomos tiek, kiek telpa, ir „Rodyti visas (N)“
function fitPayThumbs() {
  const box = $("#ckThumbs");
  const all = $(".ckAll", $("#ck"));
  if (!box || !all) return;
  const items = $$(".ckThumb", box);
  items.forEach(x => (x.hidden = false));
  all.hidden = false;
  const fitsAll = () => box.scrollWidth <= box.clientWidth + 1;
  all.hidden = true;
  if (fitsAll()) return;
  all.hidden = false;
  for (let i = items.length - 1; i > 0 && !fitsAll(); i--) items[i].hidden = true;
}
function updatePay() {
  if (!pay.data || !$("#ckBtn")) return;
  const T = ckTotals();
  $("#ckTotal").textContent = ckMoney(T.total);
  $("#ckSave")?.remove();
  $("#ckTotal").insertAdjacentHTML("afterend", ckSaveHTML(T));
  $("#ckShipBox").innerHTML = ckShipHTML(true);
  hydrateIcons($("#ckShipBox"));
  if (!pay.busy) $("#ckBtn span").textContent = t("pay.pay", { sum: ckMoney(T.total) });
  if (!$("#ckRc").hidden) $("#ckRc").innerHTML = ckReceiptHTML();
}

// ── Čekis: lapas apačioje (telefone) / centre (kompiuteryje), pačiame apmokėjimo lange ──
function openPayReceipt() {
  const rc = $("#ckRc");
  rc.innerHTML = ckReceiptHTML();
  hydrateIcons(rc);
  rc.hidden = false;
  rc.classList.remove("closing");
  requestAnimationFrame(() => $(".rcPanel", rc)?.focus({ preventScroll: true }));
}
function closePayReceipt() {
  const rc = $("#ckRc");
  if (!rc || rc.hidden) return;
  if (reduceMotion()) return void (rc.hidden = true);
  rc.classList.add("closing");
  setTimeout(() => {
    rc.hidden = true;
    rc.classList.remove("closing");
  }, 220);
}

// ── Klaidos prie laukų ──
function ckFieldErr(id, msg) {
  const inp = $(`#${id}`);
  const em = inp?.closest(".ckField")?.querySelector(".ckFieldErr");
  if (em) {
    em.textContent = msg || "";
    em.hidden = !msg;
  }
  inp?.classList.toggle("bad", !!msg);
  if (msg) {
    inp?.focus();
    inp?.scrollIntoView({ block: "center", behavior: reduceMotion() ? "auto" : "smooth" });
  }
  return !msg;
}
function ckError(msg) {
  const e = $("#ckErr");
  if (!e) return;
  e.textContent = msg || "";
  e.hidden = !msg;
}
// Telefono numeris E.164 pagal pasirinktą šalies kodą (v41h): „8 612 34567“ (LT) → +37061234567; „+…“ - kaip įrašyta
function normPhone(v, cc) {
  let s = String(v || "").replace(/[^\d+]/g, "");
  if (/^00\d/.test(s)) s = `+${s.slice(2)}`;
  if (s.startsWith("+")) return s;
  const code = CK_DIAL[cc] || "370";
  if (s.startsWith(code) && s.length > code.length + 6) s = s.slice(code.length);
  else if (cc === "LT" && /^8\d{8}$/.test(s)) s = s.slice(1);
  else s = s.replace(/^0+/, "");
  return s ? `+${code}${s}` : "";
}

// ── Atidarymas: ekranas iškart (nuotraukos, suma), Stripe laukai - kai įsikelia ──
async function openPay(data, btn) {
  teardownPay();
  pay.data = data;
  pay.busy = false;
  renderPay();
  showOverlay("pay", { onClose: teardownPay });
  try {
    const Stripe = await loadStripeJs();
    if (pay.data !== data) return;
    const stripe = Stripe(data.pk, { locale: LANG === "en" ? "en-GB" : "lt" });
    const co = stripe.initCheckoutElementsSdk({
      clientSecret: data.client_secret,
      elementsOptions: { appearance: ckAppearance() }
    });
    pay.co = co;
    // Apple Pay / Google Pay - viršuje; nėra - blokas paslepiamas
    const ex = co.createExpressCheckoutElement({
      buttonHeight: 52,
      buttonTheme: { applePay: "black", googlePay: "black" },
      buttonType: { applePay: "buy", googlePay: "buy" },
      paymentMethods: { applePay: "auto", googlePay: "auto", link: "never", paypal: "never", amazonPay: "never", klarna: "never" },
      layout: { maxColumns: 1, maxRows: 2, overflow: "never" }
    });
    // v41g: Apple Pay / Google Pay matomi pagal tai, ką Stripe nupiešė (be piniginės - ~2 px, kaip 35-express.js);
    // „arba“ - tik su mygtuku. Įvykis, kad piniginių nėra, - bloką paslepia iš karto.
    const syncEx = () => {
      const w = $("#ckExpressWrap");
      if (!w) return;
      const on = ($("#ckExpress")?.offsetHeight || 0) > 20;
      w.classList.toggle("none", !on);
      $(".ckOr", w).hidden = !on;
    };
    const avail = pm => pm && !Object.values(pm).some(Boolean) && $("#ckExpressWrap")?.classList.add("off");
    ex.on("availablepaymentmethodschange", e => avail(e?.paymentMethods));
    ex.on("ready", e => avail(e?.availablePaymentMethods));
    ex.on("confirm", async ev => {
      pay.busy = true;
      store.set("vaidore_pending_v1", { at: Date.now(), session: data.id || null });
      const r = await pay.actions?.confirm({ expressCheckoutConfirmEvent: ev });
      if (r?.type === "error") {
        pay.busy = false;
        ckError(r.error?.message || t("pay.errFail"));
      }
    });
    $("#ckExpress").innerHTML = "";
    $("#ckExpressWrap").classList.add("none");
    ex.mount("#ckExpress");
    pay.els.push(ex);
    pay.ro = new ResizeObserver(syncEx);
    pay.ro.observe($("#ckExpress"));
    if (!data.locker) {
      const addr = co.createShippingAddressElement({ display: { name: "full" } });
      $("#ckAddress").innerHTML = "";
      addr.mount("#ckAddress");
      pay.els.push(addr);
    }
    const pe = co.createPaymentElement({
      layout: { type: "accordion", defaultCollapsed: false, radios: "always", spacedAccordionItems: true },
      fields: { billingDetails: { email: "never", phone: "never" } },
      wallets: { applePay: "never", googlePay: "never" }
    });
    $("#ckElement").innerHTML = "";
    pe.mount("#ckElement");
    pay.els.push(pe);
    if (data.taxId && $("#ckTaxId")) {
      const tax = co.createTaxIdElement?.({ visibility: "always" });
      if (tax) {
        tax.mount("#ckTaxId");
        pay.els.push(tax);
      } else $(".ckCompany")?.remove();
    }
    const lr = await co.loadActions();
    if (pay.data !== data) return;
    if (lr.type === "error") throw lr.error;
    pay.actions = lr.actions;
    pay.ses = pay.actions.getSession();
    co.on("change", s => {
      pay.ses = s;
      updatePay();
    });
    updatePay();
    $("#ckBtn").disabled = false;
    track("Atidarė apmokėjimą", { suma: Math.round(ckTotals().total / 100) });
  } catch (err) {
    if (pay.data !== data) return;
    logError("pay", err);
    // Stripe laukai neįsikėlė - tas pats pirkinys Stripe puslapyje
    finishOverlay();
    teardownPay();
    startCheckout(btn, { hosted: true });
  }
}
function teardownPay() {
  for (const el of pay.els) {
    try {
      el.destroy?.();
    } catch {}
  }
  pay.els = [];
  pay.ro?.disconnect();
  pay.ro = null;
  pay.co = null;
  pay.actions = null;
  pay.ses = null;
  pay.busy = false;
  pay.data = null;
}

async function submitPay() {
  if (pay.busy || !pay.actions || !pay.data) return;
  ckError("");
  const cc = $("#ckCc")?.value || state.ship.country;
  const emailIn = $("#ckEmail");
  const email = emailIn ? emailIn.value.trim() : "";
  const phone = normPhone($("#ckPhone")?.value, cc);
  if (emailIn && !ckFieldErr("ckEmail", /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? "" : t("pay.errEmail"))) return;
  if (!ckFieldErr("ckPhone", phone.replace(/\D/g, "").length >= 7 ? "" : t("pay.errPhone"))) return;
  if (pay.data.terms && !$("#ckTerms")?.checked) {
    ckError(t("pay.errTerms"));
    $("#ckTermsRow")?.scrollIntoView({ block: "center" });
    return;
  }
  const btn = $("#ckBtn");
  const label = btn.innerHTML;
  pay.busy = true;
  btn.classList.add("loading");
  btn.innerHTML = `<span class="spin"></span><span>${t("pay.paying")}</span>`;
  try {
    store.set("vaidore_pending_v1", { at: Date.now(), session: pay.data.id || null });
    track("Mokėjo parduotuvėje", { suma: Math.round(ckTotals().total / 100) });
    const r = await pay.actions.confirm({ ...(emailIn ? { email } : {}), phoneNumber: phone });
    // Sėkmė - Stripe nukreipia į padėkos puslapį (return_url); čia - tik klaida
    if (r?.type === "error") throw Object.assign(new Error(r.error?.message), { user: r.error?.message });
  } catch (err) {
    logError("pay.confirm", err);
    pay.busy = false;
    btn.classList.remove("loading");
    btn.innerHTML = label;
    hydrateIcons(btn);
    ckError(err.user || t("pay.errFail"));
  }
}

function bindPay() {
  const root = $("#ck");
  if (!root) return;
  root.addEventListener("click", e => {
    const el = e.target instanceof Element ? e.target : null;
    if (!el) return;
    if (el.closest("[data-pay-close]") && !pay.busy) return void closeOverlay();
    if (el.closest("[data-pay-receipt]")) return void openPayReceipt();
    if (el.closest("[data-rc-close]") || el === $("#ckRc")) return void closePayReceipt();
    if (el.closest("#ckBtn")) return void submitPay();
  });
  root.addEventListener("change", e => {
    if (e.target?.id === "ckCc") $("#ckCcShow").textContent = ckCcLabel(e.target.value);
  });
  root.addEventListener("input", e => {
    const id = e.target?.id;
    if (id && e.target.classList.contains("bad")) ckFieldErr(id, "");
    if (id === "ckTerms") ckError("");
  });
  root.addEventListener("keydown", e => {
    if (e.key === "Escape" && !$("#ckRc")?.hidden) {
      e.stopPropagation();
      closePayReceipt();
    }
  });
  window.addEventListener("resize", () => overlay.kind === "pay" && fitPayThumbs());
}
