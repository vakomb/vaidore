// 11 - Krepšelis: puslapis /krepselis ir mini krepšelis (šoninis langas iš dešinės, atsidaro įdėjus prekę).
// Nemokamo pristatymo juosta, eilutės su kiekio keitikliu (0 - pašalina, su „Atšaukti“), pristatymo būdas
// (Omniva - su paštomatu, 18-delivery.js), dovanų pakavimas ir rašteliukas, suvestinė, apmokėjimas.
function shipBoxHTML() {
  const left = shipLeft();
  // v41n: nemokamas pristatymas - žalia juosta virš header'io (21-header.js), krepšeliuose blokelio nebėra
  if (left <= 0) return "";
  const pct = Math.min(100, (cartSubtotal() / (freeFrom() || 1)) * 100);
  return left > 0
    ? `<div class="ship"><div class="shipTxt">${glyph("truck")}<span>${t("cart.freeLeft", { sum: `<b class="money">${eur(left)}</b>` })}</span></div><div class="shipBar"><i style="width:${pct}%"></i></div></div>`
    : `<div class="ship done"><div class="shipTxt">${glyph("check")}<span><b>${t("cart.freeDone")}</b></span></div><div class="shipBar"><i style="width:100%"></i></div></div>`;
}
function lineHTML(l) {
  const disc = isDisc(l.id);
  const p = disc ? null : BY_ID.get(l.id);
  const unit = linePrice(l);
  const art = disc
    ? `<div class="art discArt" data-disc-edit="${esc(lineKey(l))}">${l.picks
        .slice(0, 3)
        .map(id => `<span>${artImg(BY_ID.get(id))}</span>`)
        .join("")}</div>`
    : `<a class="art" href="${productUrl(p)}${l.ml === SAMPLE_ML ? "?ml=2" : ""}" data-nav style="--tint:${p.look.tint}" aria-hidden="true" tabindex="-1">${artImg(p)}</a>`;
  // v40: nuolaidos (promo.js) - eilutės kaina su nuolaida, perbraukta sena ir nuolaidos pavadinimas; dovana - nemokamai
  const pl = pricedLine(l);
  const tags = (pl?.promos || []).map(id => promoLabel(promoById(id))).filter(Boolean);
  const name = disc
    ? `<b>${esc(DISC.name)}</b><small>${esc(l.picks.map(id => BY_ID.get(id).name).join(", "))}</small>`
    : `<a href="${productUrl(p)}${l.ml === SAMPLE_ML ? "?ml=2" : ""}" data-nav>${esc(p.name)}</a><small>${esc(sizeLabel(l.ml, p))} · ${esc(isPerfume(p) ? p.conc : TYPE.get(typeOf(p)).one)}</small>${
        tags.length ? `<span class="lineTags">${tags.map(x => `<span class="lineTag${l.gift ? " gift" : ""}">${glyph(l.gift ? "gift" : "tag")}${esc(x)}</span>`).join("")}</span>` : ""
      }`;
  const price = l.gift
    ? `<span class="linePrice"><s class="money">${eur(unit)}</s><b>${t("common.free")}</b></span>`
    : pl?.disc
      ? `<span class="linePrice"><s class="money">${eur(unit * l.qty)}</s><b class="money">${eur(pl.total / 100)}</b></span>`
      : `<span class="linePrice money">${eur(unit * l.qty)}</span>`;
  return `<div class="line${l.gift ? " isGift" : ""}" data-line="${esc(lineKey(l))}">
${art}
<div class="lineName">${name}</div>
${price}
<div class="stepper"><div class="step"><button class="stepBtn" data-step="-1" aria-label="${t(l.gift ? "common.remove" : "common.less")}">${glyph(l.qty === 1 ? "x" : "minus")}</button>${
    l.gift ? "" : `<output aria-live="polite">${l.qty}</output><button class="stepBtn" data-step="1" aria-label="${t("common.more")}"${l.qty >= SET.maxQty ? " disabled" : ""}>${glyph("plus")}</button>`
  }</div>${l.qty > 1 ? `<span class="unit money">${eur(unit)} ${t("cart.perUnit")}</span>` : ""}${disc ? `<button class="linkBtn" data-disc-edit="${esc(lineKey(l))}">${t("common.change")}</button>` : ""}${
    l.gift ? `<button class="linkBtn" type="button" data-gift-pick="${esc(l.gift)}">${t("common.change")}</button>` : ""
  }</div>
</div>`;
}
// v41p: pristatymas kaip programėlėje - 1) šalis, 2) būdas: atsiėmimo punktas / kurjeris (tik šalyje esantys; vienas -
// pasirinktas automatiškai), 3) „Pristatyti per“ - vežėjai su logotipu, laiku ir kaina, 4) atsiėmimo punktas (paieška) arba
// pastaba, kad adresą nurodysite apmokėdami
// v42c: pasirinkta rūšis (atsiėmimo punktas / kurjeris), kol vežėjas dar nepasirinktas
let shipKindUI = null;
function deliveryHTML() {
  const free = shipLeft() <= 0;
  const cc = state.ship.country;
  const ms = shipMethods();
  const lk = shipLocker();
  const m = curMethod();
  const kinds = ["locker", "courier"].filter(k => ms.some(o => (o.kind === "locker") === (k === "locker")));
  const kind = m ? (isLocker(m) ? "locker" : "courier") : kinds.includes(shipKindUI) ? shipKindUI : null;
  const tick = `<i class="dTick" aria-hidden="true">${glyph("check")}</i>`;
  const sec = (title, body) => `<div class="dSec"><p class="dTitle"><span>${title}</span></p>${body}</div>`;
  // v73b: vienos šalies rinkoje (PL, UK) - šalis rodoma, bet nekeičiama
  const country = sec(
    t("ship.countryTitle"),
    FIXED_CC() && cc
      ? `<div class="dSelect dFixed" id="shipCountry"><span class="ccFlag" aria-hidden="true">${ccFlag(cc)}</span><span class="dSelTxt">${esc(regionName(cc))}</span></div>`
      : `<button class="dSelect" type="button" data-ship-country>${cc ? `<span class="ccFlag" aria-hidden="true">${ccFlag(cc)}</span>` : ""}<span class="dSelTxt${cc ? "" : " warn"}">${esc(cc ? regionName(cc) : t("ship.chooseCountry"))}</span>${glyph("chev-down")}</button>`
  );
  if (!cc || !ms.length) return `${country}<p class="groupNote">${esc(!cc ? t("ship.chooseCountryNote") : t("ship.noMethods"))}</p>`;
  const kindBtn = k =>
    `<button class="dKind" type="button" role="radio" aria-checked="${k === kind}" data-ship-kind="${k}">${glyph(k === "locker" ? "locker" : "truck")}<span>${t(k === "locker" ? "ship.kindLocker" : "ship.kindCourier")}</span>${k === kind ? tick : ""}</button>`;
  const kindSec = sec(t("cart.deliveryMethod"), `<div class="dKinds${kinds.length < 2 ? " one" : ""}" id="shipKinds" role="radiogroup" aria-label="${t("cart.deliveryMethod")}">${kinds.map(kindBtn).join("")}</div>`);
  const opts = ms.filter(o => (o.kind === "locker") === (kind === "locker"));
  const optBtn = o => {
    const on = m?.id === o.id;
    return `<button class="dOpt" type="button" role="radio" aria-checked="${on}" data-ship="${esc(o.id)}">${carrierMark(o, "dMark")}<span class="dOptTxt"><b>${esc(methodName(o))}</b><small>${esc(methodDays(o))}</small></span><b class="dPrice money">${free ? `<span class="dFree">${t("common.free")}</span>` : eur(Number(o.price))}</b>${on ? tick : ""}</button>`;
  };
  const via = kind ? sec(t("ship.via"), `<div class="dOpts" role="radiogroup" aria-label="${t("ship.via")}">${opts.map(optBtn).join("")}</div>`) : "";
  const point = m && needLocker() ? sec(t("ship.point"), `<div class="dPointBox" id="shipPoint">${pointHTML(m, lk)}</div>`) : "";
  // v43b: paštomatui - telefono numeris čia (SMS su atsiėmimo kodu), todėl Stripe puslapyje lieka tik el. paštas
  const phone =
    m && needLocker()
      ? sec(
          t("ship.phoneTitle"),
          `<label class="dSearch dPhone" id="shipPhoneBox"><input id="shipPhone" type="tel" inputmode="tel" autocomplete="tel" enterkeyhint="done" maxlength="20" placeholder="${t("ship.phonePh")}" value="${esc(state.ship.phone || "")}" aria-describedby="shipPhoneNote" /></label><p class="dNote" id="shipPhoneNote">${t("ship.phoneNote")}</p>`
        )
      : "";
  // v42b: be pastabų po pristatymu (kvepalų / adreso) - Vaido prašymu
  return `${country}${kindSec}${via}${point}${phone}`;
}
// v42e: atsiėmimo punktas - pačiame krepšelyje, be iššokančio lango. Omniva - paieška sąraše (rezultatai iškart po
// lauku, paspaudus - pasirinkta), DPD / LP Express - viešo sąrašo nėra: įrašomas pavadinimas ar adresas, „Išsaugoti“ / Enter.
// Pasirinktas - kortelė su „Keisti“.
const lk = { edit: false, near: null, lists: {}, fail: {} };
function pointHTML(m, cur) {
  if (cur && !lk.edit) {
    const sub = [cur.addr, cur.city].filter(Boolean).join(", ");
    return `<div class="dPicked">${carrierMark(m, "dMark")}<span class="dSelTxt"><b>${esc(cur.name)}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</span><button class="dChange" type="button" data-lk-edit>${t("common.change")}</button></div>`;
  }
  const cancel = cur ? `<button class="dChange" type="button" data-lk-cancel>${t("common.cancel")}</button>` : "";
  // v42f: Omniva - išskleidžiama lentelė (be iššokančio lango): paieška, „Rasti artimiausius“, visas sąrašas
  // v42h: DPD (Lietuva; v59 - ir Latvija, Estija) - tokia pat lentelė (be „Rasti artimiausius“ - DPD sąraše koordinačių nėra)
  // v42j: visi vežėjai - vienodai: „Pasirinkite atsiėmimo punktą“ → išskleidžiama lentelė. Be sąrašo (LP Express) -
  // įrašytas pavadinimas / adresas pasirenkamas eilute po lauku (be paaiškinimo teksto)
  const manual = lockerManual(m);
  const open = lk.edit;
  return `<button class="dSelect dPoint${open ? " on" : ""}" type="button" aria-expanded="${open}" aria-controls="lkDrop" data-lk-toggle>${glyph("pin")}<span class="dSelTxt"><span class="dPh">${t("ship.pointPick")}</span></span>${glyph("chev-down")}</button>
<div class="dDrop${open ? " open" : ""}" id="lkDrop"><div class="dDropIn"><div class="dDropPad"><div class="dSearch">${glyph(manual ? "locker" : "search")}<input id="lkIn" type="search" placeholder="${manual ? t("locker.manualPh") : t("locker.ph")}" autocomplete="off" autocapitalize="off" enterkeyhint="${manual ? "done" : "search"}" maxlength="120" aria-controls="lkRes" data-lk-find${manual && cur ? ` value="${esc(cur.name)}"` : ""} />${cancel}</div>
${!manual && lockerNear(m) ? `<button class="dNear" type="button" data-lk-near>${glyph("pin")}<span>${t("locker.near")}</span></button>` : ""}</div><div class="dRes" id="lkRes" role="listbox" aria-live="polite"></div></div></div>`;
}
// v42j: be paštomatų sąrašo (LP Express; DPD - jei sąrašas neįsikėlė) - pavadinimas / adresas įrašomas ranka
const lockerManual = m => !(lockerList(m) && !lk.fail[m?.carrier] && !lk.fail[`${m?.carrier}:${state.ship.country}`]);
// Omniva rezultatai - piešiami tik sąraše (krepšelis nepersipiešia, žymeklis lieka lauke)
async function drawLockers() {
  const res = $("#lkRes");
  const q = $("#lkIn");
  const carrier = curMethod()?.carrier || "omniva";
  if (!res || !q) return;
  if (lockerManual(curMethod())) {
    const v = q.value.trim();
    res.innerHTML =
      v.length >= 3
        ? `<button class="dResRow" type="button" role="option" aria-selected="false" data-lk-manual>${glyph("pin")}<span class="dSelTxt"><b>${esc(v)}</b><small>${t("locker.useThis")}</small></span></button>`
        : "";
    return;
  }
  if (!lk.lists[lockerFile(carrier)]) {
    res.innerHTML = `<p class="dHint">${t("locker.loading")}</p>`;
    try {
      lk.lists[lockerFile(carrier)] = await loadLockers(carrier);
    } catch (err) {
      logError("lockers", err);
      // DPD sąrašas nepasiekiamas - paštomatą pirkėjas įrašo ranka (ta pati lentelė)
      if (carrier !== "omniva") {
        lk.fail[carrier] = true;
        return drawLockers();
      }
      res.innerHTML = `<p class="dHint">${t("locker.unavailable")}</p>`;
      return;
    }
    if (!res.isConnected) return;
  }
  const all = lk.lists[lockerFile(carrier)].filter(l => !state.ship.country || !l.cc || l.cc === state.ship.country);
  // v59: šios šalies paštomatų sąraše nėra (pvz. sena kopija) - DPD / LP Express paštomatas įrašomas ranka
  if (!all.length && carrier !== "omniva") {
    lk.fail[`${carrier}:${state.ship.country}`] = true;
    return drawLockers();
  }
  const words = fold(q.value.trim()).split(/\s+/).filter(Boolean).map(stem);
  // v59: ieškant pirmiau tie, kurių miestas (paskui pavadinimas) prasideda paieškos žodžiu - „tartu“ → Tartu, ne „Tartu mnt“ kitur
  const lead = words[0] || "";
  const rank = l => (fold(l.city).startsWith(lead) ? 0 : fold(l.name).startsWith(lead) ? 1 : 2);
  const list = words.length
    ? all
        .filter(l => words.every(w => l.ix.includes(w)))
        .map((l, i) => [rank(l), i, l])
        .sort((a, b) => a[0] - b[0] || a[1] - b[1])
        .map(x => x[2])
    : lk.near || [];
  // be paieškos - visas šalies sąrašas pagal miestą (slenkamas lentelėje)
  const shown = words.length || lk.near ? list : [...all].sort((a, b) => a.city.localeCompare(b.city, LOCALE) || a.name.localeCompare(b.name, LOCALE));
  const cap = words.length || lk.near ? 30 : 600;
  const cur = state.ship.locker;
  const isCur = l => !!cur && (cur.zip ? cur.zip === l.zip : cur.name === l.name && cur.addr === l.addr);
  // v42k: LP Express sąrašas (OpenStreetMap) nepilnas - įrašytą pavadinimą / adresą galima pasirinkti eilute sąrašo gale
  const v = q.value.trim();
  const osm = carrier === "lpexpress";
  const typed = osm && v.length >= 3 ? `<button class="dResRow" type="button" role="option" aria-selected="false" data-lk-manual>${glyph("pin")}<span class="dSelTxt"><b>${esc(v)}</b><small>${t("locker.useThis")}</small></span></button>` : "";
  res.innerHTML =
    (shown.length
      ? `${shown
          .slice(0, cap)
          .map(
            l =>
              `<button class="dResRow" type="button" role="option" aria-selected="${isCur(l)}" data-lk-pick="${esc(l.key)}">${glyph("pin")}<span class="dSelTxt"><b>${esc(l.name)}</b><small>${esc([l.addr, l.city].filter(Boolean).join(", "))}</small></span></button>`
          )
          .join("")}${shown.length > cap ? `<p class="dHint">${t("locker.shown", { n: shown.length })}</p>` : ""}`
      : typed
        ? ""
        : `<p class="dHint">${t("locker.none")}</p>`) +
    typed +
    (osm ? `<p class="dOsm">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a></p>` : "");
}
function saveLpLocker() {
  const q = $("#lkIn");
  const m = curMethod();
  if (!q || !m) return;
  const v = q.value.trim();
  if (v.length < 3) {
    const err = $("#lkErr");
    if (err) {
      err.textContent = t("locker.lpShort");
      err.hidden = false;
    }
    return q.focus();
  }
  lk.edit = false;
  setShip(state.ship.method, { zip: "", name: v, addr: "", city: "", cc: state.ship.country, carrier: m.carrier });
}
// Paštomato laukas - į ekrano vidurį ir žymeklis jame (vietoj iššokančio lango)
function focusPoint() {
  requestAnimationFrame(() => {
    const box = $("#shipPoint");
    if (!box) return;
    // Omniva - lentelė išskleidžiama
    const drop = $("#lkDrop", box);
    if (drop && !drop.classList.contains("open")) {
      lk.edit = true;
      drop.classList.add("open");
      $("[data-lk-toggle]", box)?.setAttribute("aria-expanded", "true");
      $("[data-lk-toggle]", box)?.classList.add("on");
    }
    box.scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth", block: "center" });
    const q = $("#lkIn", box);
    q?.focus({ preventScroll: true });
    if (q?.dataset.lkFind !== undefined) drawLockers();
  });
}
// Pristatymo šalies pasirinkimas (visos zonų šalys, pagal pavadinimą kalba, su paieška). v57: pastovaus aukščio langas,
// paieška prilipusi viršuje, rasti - iškart po ja (nuo viršaus), telefone - virš klaviatūros; pasirinkta šalis - pirma
function openCountryPicker() {
  if (FIXED_CC()) return;
  const cur = state.ship.country;
  const list = ALL_COUNTRIES()
    .map(cc => ({ cc, name: regionName(cc) }))
    .sort((a, b) => (b.cc === cur) - (a.cc === cur) || a.name.localeCompare(b.name, LOCALE));
  openSheet({
    title: t("ship.countryTitle"),
    tall: true,
    html: `<div class="sheetPad lockerPick ccPick"><div class="sheetSearch"><label class="search"><span aria-hidden="true">${glyph("search")}</span><input id="ccQ" type="search" placeholder="${t("ship.countryPh")}" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search" aria-controls="ccList" /></label></div><div class="group ccList" id="ccList" role="radiogroup" aria-label="${esc(t("ship.countryTitle"))}">${list
      .map(x => `<button class="row" type="button" role="radio" aria-checked="${x.cc === cur}" data-cc="${x.cc}" data-ix="${esc(fold(`${x.name} ${x.cc} ${regionNameIn(x.cc, "en")}`))}"><span class="ccFlag" aria-hidden="true">${ccFlag(x.cc)}</span><span class="rowTxt">${esc(x.name)}</span>${x.cc === cur ? `<span class="tickIco">${glyph("check")}</span>` : ""}</button>`)
      .join("")}</div><p class="qzHint ccNone" hidden>${t("ship.countryNone")}</p></div>`
  });
  const root = $("#sheetBody");
  const q = $("#ccQ", root);
  q.addEventListener("input", () => {
    const words = fold(q.value.trim()).split(/\s+/).filter(Boolean);
    let shown = 0;
    root.querySelectorAll("[data-cc]").forEach(b => {
      const ix = b.dataset.ix;
      // žodžio pradžia („est“ → Estija, „lat“ → Latvija), ne vidurys
      b.hidden = words.length > 0 && !words.every(w => ` ${ix}`.includes(` ${w}`));
      if (!b.hidden) shown++;
    });
    $(".ccList", root).hidden = !shown;
    $(".ccNone", root).hidden = !!shown;
    root.scrollTop = 0; // rezultatai - nuo viršaus, iškart po paieška
  });
  q.addEventListener("keydown", e => {
    if (e.key !== "Enter") return;
    const first = root.querySelector("[data-cc]:not([hidden])");
    if (first) first.click();
  });
  root.addEventListener("click", e => {
    const b = e.target instanceof Element && e.target.closest("[data-cc]");
    if (!b) return;
    setShip(state.ship.method, state.ship.locker, b.dataset.cc);
    closeSheet();
  });
}
function giftHTML() {
  const g = giftSet();
  if (!g) return "";
  const on = state.gift.on;
  return `<p class="groupTitle">${t("cart.gift")}</p><div class="group">
<button class="row" role="switch" aria-checked="${on}" data-gift><span class="rowIco" style="background:#DB2777">${glyph("gift")}</span><span class="rowTxt">${t("cart.giftWrap")}<small>${t("cart.giftWrapSub")}</small></span><b class="money">+${eur(g.price)}</b><span class="switch" aria-hidden="true"></span></button>
${
  on
    ? `<label class="row noteRow"><span class="rowTxt">${t("cart.giftNote")}<small>${t("cart.giftNoteSub", { n: g.noteMax })}</small></span><textarea id="giftNote" rows="3" maxlength="${g.noteMax}" placeholder="${t("cart.giftNotePh")}">${esc(state.gift.note)}</textarea></label>`
    : ""
}</div>`;
}
function renderCart() {
  const root = $("#cartRoot");
  if (!state.cart.length) {
    root.classList.remove("has");
    if ($("#cartCount")) $("#cartCount").textContent = "";
    const pop = [...PRODUCTS].filter(inStock).sort((a, b) => a.rank - b.rank).slice(0, 4);
    const acc = SB && !auth.user ? `<h3 class="emptyAcc">${t("cart.haveAcc")}</h3><p>${t("cart.signInFaster", { link: `<a href="paskyra" data-nav>${t("cart.signIn")}</a>` })}</p>` : "";
    root.innerHTML = `<div class="empty">${emptyBagSVG()}<h2>${t("cart.empty")}</h2><p>${nb(t(PERF ? "cart.emptyText" : "cart.emptyTextH"))}</p><a class="btn primary" href="${shopHome()}" data-nav>${t("cart.continue")}</a>${acc}</div>
<section class="sec cartMore"><h2 class="band">${t("cart.popular")}</h2><div class="grid">${pop.map(p => cardHTML(p, { heart: false })).join("")}</div></section>`;
    return;
  }
  root.classList.add("has");
  const cn = $("#cartCount");
  if (cn) cn.textContent = tn("shop.count.items", cartCount());
  const sub = cartSubtotal();
  const sp = shipPrice();
  const gift = giftPrice();
  const pc = cartPricing();
  root.innerHTML = `<div class="cartMain">${shipBoxHTML()}${promoHintsHTML()}${promoGiftsHTML()}<div class="lines">${state.cart.map(lineHTML).join("")}</div>
<div class="cartOpts">${deliveryHTML()}${giftHTML()}</div></div>
<aside class="cartSide"><div class="sum">
<div class="sumRow"><span>${t("cart.items", { n: cartCount() })}</span><b class="money">${eur(sub)}</b></div>
${discountRowsHTML(pc)}
${gift ? `<div class="sumRow"><span>${t("cart.giftWrap")}</span><b class="money">${eur(gift)}</b></div>` : ""}
<div class="sumRow"><span>${t("cart.delivery")}</span><b class="money">${sp === 0 ? t("common.free") : sp == null ? t("common.from", { price: eur(minShipping()) }) : eur(sp)}</b></div>
<div class="sumRow total"><span>${t("cart.total")}</span><b class="money">${eur(pc.total / 100 + gift + (sp ?? minShipping()))}</b></div>
${promoCodeHTML()}
<p class="sumNote">${t("cart.sumNote")}</p>
</div>
<div class="payBox"><button class="btn primary" id="payBtn">${glyph("lock")}${t("cart.pay")}</button>${xpSlotHTML("cart")}
<p class="payNote">${glyph("card")}${t("cart.payNote")}</p></div></aside>`;
  xpCart(); // v41c: Apple Pay / Google Pay - visas krepšelis
  prepCheckout(); // v67: Stripe sesija ruošiama iš anksto, kai viskas pasirinkta
}
// v40: pritaikytos nuolaidos suvestinėje (dovanos - eilutėse, ne čia)
function discountRowsHTML(pc) {
  return pc.applied
    .filter(a => a.amount > 0 && a.kind !== "gift")
    .map(a => `<div class="sumRow sumDisc"><span>${esc(promoLabel(promoById(a.id)))}</span><b class="money">-${eur(a.amount / 100)}</b></div>`)
    .join("");
}
function emptyBagSVG() {
  return '<svg viewBox="0 0 84 84" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 30h44l-3.5 38.5a4.5 4.5 0 0 1-4.5 4H28a4.5 4.5 0 0 1-4.5-4z"/><path d="M32 30v-4a10 10 0 0 1 20 0v4"/><path d="M36 50c2 2.6 10 2.6 12 0" opacity=".6"/></svg>';
}
// Mini krepšelis (šoninis langas) - atsidaro įdėjus prekę arba paspaudus krepšelio ikoną
function miniHTML(added) {
  if (!state.cart.length)
    return `<header class="drawerHead"><h2 id="miniTitle">${t("cart.title")}</h2><button class="iconBtn" type="button" data-sheet-close aria-label="${t("common.close")}">${glyph("x")}</button></header>
<div class="drawerBody"><div class="empty">${emptyBagSVG()}<h3>${t("cart.empty")}</h3><p>${nb(t(PERF ? "cart.emptyText" : "cart.emptyTextH"))}</p><a class="btn primary" href="${shopHome()}" data-nav>${t("cart.continue")}</a></div></div>`;
  const pc = cartPricing();
  const save = (pc.discount - pc.applied.filter(a => a.kind === "gift").reduce((s, a) => s + a.amount, 0)) / 100;
  return `<header class="drawerHead"><h2 id="miniTitle">${added ? t("cart.added") : t("cart.title")}</h2><button class="iconBtn" type="button" data-sheet-close aria-label="${t("common.close")}">${glyph("x")}</button></header>
<div class="drawerBody">${shipBoxHTML()}${promoHintsHTML()}${promoGiftsHTML()}<div class="lines">${state.cart.map(lineHTML).join("")}</div>${growthUpsellHTML()}</div>
<footer class="drawerFoot">${save > 0 ? `<div class="miniSave"><span>${t("promo.saved")}</span><b class="money">-${eur(save)}</b></div>` : ""}<div class="miniTotal"><span>${t("cart.subtotal")}</span><b class="money">${eur(pc.total / 100)}</b></div>
<div class="miniActs"><button class="btn primary block" type="button" data-mini-pay>${glyph("lock")}${t("cart.checkout")}</button>${xpSlotHTML("mini")}<button class="btn ghost block" type="button" data-sheet-close>${t("cart.continue")}</button></div></footer>`;
}
function renderMini(added = null) {
  const m = $("#mini");
  m.innerHTML = miniHTML(added);
  xpMini(); // v41c: Apple Pay / Google Pay - visas krepšelis
}
function openMiniCart({ added = null } = {}) {
  renderMini(added);
  showOverlay("mini");
}
function onCartClick(e) {
  const tx = e.target instanceof Element ? e.target : null;
  const step = tx?.closest("[data-step]");
  if (step) {
    const key = step.closest("[data-line]").dataset.line;
    const cur = state.cart.find(l => lineKey(l) === key);
    if (!cur) return;
    const next = cur.qty + Number(step.dataset.step);
    const res = setQty(key, next);
    if (next <= 0 && res) {
      const name = isDisc(cur.id) ? DISC.name : BY_ID.get(cur.id).name;
      if (cur.gift) return true;
      toast(t("cart.removed", { name }), { icon: "x", action: t("common.undo"), onAction: () => restoreLine(res.line, res.index) });
    }
    return true;
  }
  const edit = tx?.closest("[data-disc-edit]");
  if (edit) {
    const l = state.cart.find(x => lineKey(x) === edit.dataset.discEdit);
    if (l) openDiscovery({ preset: l.picks, replaceKey: lineKey(l) });
    return true;
  }
  return false;
}
function bindCart() {
  $("#mini").addEventListener("click", e => {
    if (onCartClick(e)) return;
    if (e.target instanceof Element && e.target.closest("[data-mini-pay]")) navigate("krepselis");
  });
  $("#cartBtn").addEventListener("click", () => openMiniCart());
  const root = $("#cartRoot");
  // v67: užvedus pelę ar palietus „Apmokėti saugiai“ - sesija pradedama kurti dar iki paspaudimo
  const warm = e => e.target instanceof Element && e.target.closest("#payBtn") && prepCheckout(true);
  root.addEventListener("pointerover", warm);
  root.addEventListener("pointerdown", warm);
  root.addEventListener("click", e => {
    if (onCartClick(e)) return;
    const tx = e.target instanceof Element ? e.target : null;
    const ship = tx?.closest("[data-ship]");
    if (ship) {
      lk.edit = false;
      // v56: paspaudus jau pasirinktą vežėją - atžymima (rūšis lieka, galima rinktis kitą)
      const cur = curMethod();
      if (cur?.id === ship.dataset.ship) {
        shipKindUI = isLocker(cur) ? "locker" : "courier";
        return setShip(null);
      }
      setShip(ship.dataset.ship);
      if (needLocker() && !shipLocker()) focusPoint();
      return;
    }
    // v41p: atsiėmimo punktas / kurjeris - tos rūšies vežėjas (tas pats vežėjas, jei yra; kitaip - pirmas)
    const kb = tx?.closest("[data-ship-kind]");
    if (kb) {
      const want = kb.dataset.shipKind === "locker";
      const cur = curMethod();
      // v56: paspaudus jau pasirinktą rūšį (Atsiėmimo punktas / Kurjeris) - atžymima kartu su vežėju
      if (kb.getAttribute("aria-checked") === "true") {
        shipKindUI = null;
        return setShip(null);
      }
      shipKindUI = kb.dataset.shipKind;
      // v42b: atsiėmimo punktas - iškart atidaromas paštomato pasirinkimas
      if (cur && isLocker(cur) === want) return want && needLocker() && !shipLocker() ? focusPoint() : undefined;
      // v42c: vežėjas parenkamas tik jei jis vienintelis (arba tas pats vežėjas); kitaip - pirkėjas renkasi pats
      const list = shipMethods().filter(o => isLocker(o) === want);
      const next = list.find(o => o.carrier === cur?.carrier) || (list.length === 1 ? list[0] : null);
      setShip(next ? next.id : null);
      if (want && needLocker() && !shipLocker()) focusPoint();
      return;
    }
    const pick = tx?.closest("[data-lk-pick]");
    if (pick) {
      const carrier = curMethod()?.carrier || "omniva";
      const l = (lk.lists[lockerFile(carrier)] || []).find(x => x.key === pick.dataset.lkPick);
      if (!l) return;
      lk.edit = false;
      lk.near = null;
      // trumpas pavadinimas (pvz. „Iki“) - su adresu, kad tiktų ir serveriui (bent 3 ženklai)
      setShip(state.ship.method, { zip: l.zip, name: l.name.length < 3 ? `${l.name}, ${l.addr}` : l.name, addr: l.addr, city: l.city, cc: l.cc, carrier });
      return;
    }
    if (tx?.closest("[data-lk-toggle]")) {
      const drop = $("#lkDrop");
      if (drop?.classList.contains("open")) {
        lk.edit = false;
        drop.classList.remove("open");
        tx.closest("[data-lk-toggle]").setAttribute("aria-expanded", "false");
        tx.closest("[data-lk-toggle]").classList.remove("on");
        return;
      }
      return focusPoint();
    }
    if (tx?.closest("[data-lk-edit]")) {
      lk.edit = true;
      renderCart();
      return focusPoint();
    }
    if (tx?.closest("[data-lk-cancel]")) {
      lk.edit = false;
      lk.near = null;
      return renderCart();
    }
    if (tx?.closest("[data-lk-save]") || tx?.closest("[data-lk-manual]")) return saveLpLocker();
    const nearBtn = tx?.closest("[data-lk-near]");
    if (nearBtn) {
      if (!navigator.geolocation) return toast(t("locker.noGeo"), { icon: "info" });
      nearBtn.disabled = true;
      navigator.geolocation.getCurrentPosition(
        async pos => {
          nearBtn.disabled = false;
          const carrier = curMethod()?.carrier || "omniva";
          const all = lk.lists[lockerFile(carrier)] || (lk.lists[lockerFile(carrier)] = await loadLockers(carrier).catch(() => null)) || [];
          const { latitude: la, longitude: lo } = pos.coords;
          const k = Math.cos((la * Math.PI) / 180);
          lk.near = all
            .filter(l => (!state.ship.country || !l.cc || l.cc === state.ship.country) && l.lat != null)
            .sort((a, b) => (a.lat - la) ** 2 + ((a.lng - lo) * k) ** 2 - ((b.lat - la) ** 2 + ((b.lng - lo) * k) ** 2))
            .slice(0, 8);
          const q = $("#lkIn");
          if (q) q.value = "";
          drawLockers();
        },
        () => {
          nearBtn.disabled = false;
          toast(t("locker.geoFail"), { icon: "info" });
          $("#lkIn")?.focus();
        },
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 600000 }
      );
      return;
    }
    if (tx?.closest("[data-ship-country]")) return openCountryPicker();
    if (tx?.closest("[data-gift]")) {
      setGift({ on: !state.gift.on });
      if (state.gift.on) requestAnimationFrame(() => $("#giftNote")?.focus({ preventScroll: true }));
      return;
    }
    if (tx?.closest("#payBtn")) startCheckout(tx.closest("#payBtn"));
  });
  // Rašteliukas - išsaugomas be perpiešimo (kad nedingtų žymeklis)
  // v42e: DPD / LP Express paštomatas - Enter išsaugo; Omniva - Enter pasirenka pirmą rezultatą
  root.addEventListener("keydown", e => {
    if (e.key !== "Enter" || !(e.target instanceof HTMLInputElement)) return;
    if (e.target.dataset.lkText !== undefined) {
      e.preventDefault();
      saveLpLocker();
    } else if (e.target.dataset.lkFind !== undefined) {
      e.preventDefault();
      $("#lkRes [data-lk-pick], #lkRes [data-lk-manual]")?.click();
    }
  });
  root.addEventListener("input", e => {
    if (e.target.dataset?.lkFind !== undefined) {
      lk.near = null;
      drawLockers();
      return;
    }
    if (e.target.dataset?.lkText !== undefined) $("#lkErr")?.setAttribute("hidden", "");
    if (e.target.id === "shipPhone") {
      if (setShipPhone(e.target.value)) $("#shipPhoneBox")?.classList.remove("need");
      prepCheckout();
      return;
    }
    if (e.target.id === "giftNote") {
      state.gift = sanitizeGift({ ...state.gift, note: e.target.value });
      store.set(GIFT_KEY, state.gift);
    }
  });
}
