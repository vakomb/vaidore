// 10 - prekės puslapis /<tipas>/<id> (v48 - visoms kategorijoms vienodai): PAVADINIMAS (be linijų ir paantraštės) →
// originalas „Įkvėpti …“ centre → nuotraukos (braukiant) → aprašymas (be paryškinimų) → savybės ir talpa / svoris → kiekis
// ir kaina → „Įdėti į krepšelį“ → susietos prekės, tas pats kvapas kitomis formomis; po straipsniu - viso kvapo rinkinio
// pasiūlymas (v60, 31-discover.js), natos, teisinė pastaba, „Kaip naudoti“ (28-story.js), atsiliepimai (tik tikri), „Jums gali patikti“
// (24 atsitiktinės visų kategorijų prekės). Prilipusi pirkimo juosta: telefone - praslinkus mygtuką, kompiuteryje -
// kai mygtuko nesimato (nuotrauka, pavadinimas, kaina, kiekis, mygtukas - kaip parfumada.lt). Išparduotam - „Pranešti, kai bus“.
function galleryHTML(p) {
  const imgs = (p.images || []).filter(Boolean);
  if (!imgs.length) return artSVG(p);
  return `<div class="gal" tabindex="0" aria-label="${esc(p.name)} nuotraukos">${imgs
    .map(
      (src, i) =>
        `<img${flatImg(src) ? ' class="flat"' : ""} ${imgAttrs(src, "(min-width: 1024px) 50vw, 100vw")} alt="${esc(L(p, "name"))}${imgs.length > 1 ? ` - ${t("common.nOfM", { i: i + 1, n: imgs.length })}` : ""}" ${i ? 'loading="lazy"' : 'fetchpriority="high"'} decoding="async" />`
    )
    .join("")}</div>${imgs.length > 1 ? `<div class="galDots" aria-hidden="true">${imgs.map((_, i) => `<i class="${i ? "" : "on"}"></i>`).join("")}</div>` : ""}`;
}
// Pristatymo laikas ant „Į krepšelį“ (v25): išsiuntimas (SET.dispatch) + greičiausias pristatymo būdas (SET.shipping[].days),
// pvz. „1-2 d. d.“ + „1-2 d. d.“ → „Pristatysime per 2-4 d. d.“. Neatpažinus - „Išsiunčiame per …“ (tik tikri duomenys).
function deliveryEta() {
  const rng = s => {
    const m = String(s || "").match(/(\d+)\s*(?:[\u2013-]\s*(\d+))?/);
    return m ? [Number(m[1]), Number(m[2] || m[1])] : null;
  };
  const d = rng(dispatchText());
  // v33g: pirkėjo šalies būdai (nežinoma šalis - Lietuva)
  const ms = state.ship.country ? shipMethods() : zoneOf("LT")?.methods || [];
  const ship = ms.map(o => rng(o.days)).filter(Boolean).sort((a, b) => a[1] - b[1] || a[0] - b[0])[0];
  if (!d || !ship) return t("pd.dispatch", { d: dispatchText() });
  const lo = d[0] + ship[0],
    hi = d[1] + ship[1];
  return t("pd.eta", { d: lo === hi ? lo : `${lo}-${hi}` });
}
// „Įdėti į krepšelį“ - dvi eilutės: veiksmas ir pristatymo laikas su žaliu „gyvu“ tašku
const addBtnHTML = () => `<span class="addMain">${t("cart.add")}</span><span class="addEta"><i class="liveDot" aria-hidden="true"></i>${esc(nb(deliveryEta()))}</span>`;
// Susietų prekių eilutė (v25, v28): nuotrauka, pavadinimas, antraeilė (forma · talpa / originalas / savybės), kaina,
// „+“ - iškart į krepšelį. hidden - „Rodyti dar …“ sąrašuose
function formRowHTML(x, { sub = "", hidden = false, form = false } = {}) {
  const ml = defaultMl(x);
  const sold = !inStock(x);
  // v72c: to paties kvapo sąraše (antraštėje jau yra kvapas) - kaip rinkinio puslapyje: gaminys („Kvapni žvakė“) ir talpa
  const line = sub || (form ? sizeLabel(ml, x) : `${TYPE.get(typeOf(x)).one} · ${sizeLabel(ml, x)}`);
  const name = form ? formName(x) || x.name : x.name;
  return `<div class="formRow${form ? " isForm" : ""}"${hidden ? " hidden data-more-row" : ""}><a class="formLink" href="${productUrl(x)}" data-nav><span class="art${x.images?.length ? " hasPhoto" : ""}" style="--tint:${x.look.tint}">${artImg(
    x
  )}</span><span class="formTxt"><b>${esc(name)}</b><small>${esc(line)}</small><span class="formPrice money">${sold ? t("common.soldOut") : eur(priceOf(x, ml))}</span></span></a>${
    sold ? "" : `<button class="formAdd" type="button" data-form-add="${esc(x.id)}" aria-label="${t("cart.addNamed", { name: esc(L(x, "name")) })}">${glyph("plus")}</button>`
  }</div>`;
}
// Susietų prekių blokas: antraštė ir sąrašas; daugiau nei „limit“ - „Rodyti dar N“ (išskleidžia likusias).
// v60: antraštė - tokia pati kaip turinio blokų („Kvapo natos“, .pbT): visoms kategorijoms vienodai
// v72g / v72j: „Kiti gaminiai su X aromatu“ - kaip rinkinio „Jūsų rinkinys“ (.setItems / .setItem - 14-discover.css), bet
// dešinėje (vietoj rodyklės) - „+“: iškart į krepšelį BE mini krepšelio, eilutėje trumpam „Įdėta į krepšelį“;
// jau krepšelyje esanti prekė - žalia varnelė (.pfAdd.in, syncFormAdds - pasikeitus krepšeliui)
const formInCart = id => state.cart.some(l => l.id === id && !l.gift);
// v72q: tas pats stilius ir susietoms prekėms (tinkamas elektrinis difuzorius, aliejai, aromalempos, vaškai) -
// tada pilnas pavadinimas (name) ir sava antraeilė (sub: originalas / savybės); hidden - „Rodyti dar N“
function formItemHTML(x, { name = "", sub = "", hidden = false } = {}) {
  const ml = defaultMl(x);
  const sold = !inStock(x);
  const was = wasOf(x, ml);
  const inC = !sold && formInCart(x.id);
  const add = sold
    ? ""
    : `<button class="pfAdd${inC ? " in" : ""}" type="button" data-form-add="${esc(x.id)}" aria-label="${t("cart.addNamed", { name: esc(L(x, "name")) })}"><span class="pfIco" aria-hidden="true">${glyph(
        inC ? "check" : "plus"
      )}</span></button>`;
  const line = sold ? t("common.soldOut") : sub || sizeLabel(ml, x);
  return `<li class="setItem pfItem${sold ? " sold" : ""}"${hidden ? " hidden data-more-row" : ""}><a class="setItemGo" href="${productUrl(x)}" data-nav><span class="setThumb">${artImg(x)}</span><span class="setItemTxt"><b>${esc(
    name || formName(x) || x.name
  )}</b><small data-pf-sub data-line="${esc(line)}" aria-live="polite">${esc(line)}</small></span><span class="setItemPrice">${
    sold ? "" : `${was ? `<s class="money">${eur(was)}</s>` : ""}<b class="money${was ? " isSale" : ""}">${eur(priceOf(x, ml))}</b>`
  }</span></a>${add}</li>`;
}
function syncFormAdds() {
  $$("#productRoot .pfAdd").forEach(b => {
    const on = formInCart(b.dataset.formAdd);
    if (on === b.classList.contains("in")) return;
    b.classList.toggle("in", on);
    $(".pfIco", b).innerHTML = glyph(on ? "check" : "plus");
  });
}
onChange(what => what === "cart" && syncFormAdds());
function pickListHTML(title, items, { sub = () => "", limit = 0, after = "", form = false, pair = false } = {}) {
  if (!items.length) return "";
  const more = limit && items.length > limit ? items.length - limit : 0;
  if (form || pair)
    return `<section class="pdForms pdFormSet"><h2 class="pdLabel pbT">${esc(title)}</h2><ul class="setItems">${items
      .map((x, i) => formItemHTML(x, pair ? { name: x.name, sub: sub(x), hidden: more && i >= limit } : {}))
      .join("")}</ul>${more ? `<button class="formMore" type="button" data-more-forms>${esc(t("pd.showMore", { n: more }))}${glyph("chev-down")}</button>` : ""}${after}</section>`;
  return `<section class="pdForms"><h2 class="pdLabel pbT">${esc(title)}</h2><div class="formList">${items
    .map((x, i) => formRowHTML(x, { sub: sub(x), hidden: more && i >= limit, form }))
    .join("")}</div>${more ? `<button class="formMore" type="button" data-more-forms>${esc(t("pd.showMore", { n: more }))}${glyph("chev-down")}</button>` : ""}${after}</section>`;
}
// v72: „Kiti gaminiai su CREEDORE aromatu“ / „More in the CREEDORE scent“ - kvapo pavadinimas iš bendro kvapo (scents)
const formsTitle = p => {
  const name = p.scent && (L(SCENT_INFO.get(p.scent), "name") || p.scent.toUpperCase());
  return name ? t("pd.formsScent", { name }) : t("pd.forms");
};
// Originalas eilutėje („Įkvėpta Paco Rabanne One Million · 10 ml“) - renkantis aliejų pagal kvapą
const inspLine = x => {
  const insp = inspiredOf(x);
  if (!insp) return "";
  const { brand, name } = splitInspired(insp);
  return `${inspText([brand, name].filter(Boolean).join(" "))} · ${sizeLabel(defaultMl(x), x)}`;
};
// Elektrinio difuzoriaus savybės eilutėje („300 ml · iki 10 val.“)
const deviceLine = x =>
  [x.attrs?.tank && `${x.attrs.tank} ml`, x.attrs?.runtime && `${x.attrs.runtime} ${t("unit.h")}`, x.attrs?.material && attrVal(x.attrs.material), x.attrs?.dims && `${x.attrs.dims} cm`].filter(Boolean).join(" · ") ||
  TYPE.get(typeOf(x)).one;
function sampleNoteHTML() {
  return `<p class="pdNote" data-sample-note>${glyph("return")}<span>${esc(creditText())}${
    DISC ? ` <button class="linkBtn" type="button" data-disc>${t("pd.orDisc", { n: DISC.count, price: eur(DISC.price) })}</button>` : ""
  }</span></p>`;
}
// Kaina (v49) - iškart po pavadinimu ir originalu (telefone - po nuotrauka), virš aprašymo; akcijos atveju - sena kaina
// perbraukta šalia naujos
// v57: su nuolaida - sena kaina perbraukta ir „-N %“ VIRŠ dabartinės (ne šalia), kad dešinėje tilptų įvertinimas;
// dabartinė kaina ir „Su PVM“ - vienoje eilutėje
function priceBlockHTML(p, ml) {
  const was = wasOf(p, ml);
  const now = priceOf(p, ml);
  const pct = was ? Math.round((1 - now / was) * 100) : 0;
  // v71: Omnibus - mažiausia kaina per 30 d. šioje rinkoje (price_low30), rodoma prie akcijos
  // v72e: rodymą išjungia administravime Vitrina → Prekių kortelės → „Mažiausia kaina per 30 d.“ (settings.cards.low30)
  const low = was && SET.cards?.low30 !== false ? p.sizes.find(x => x.ml === ml)?.low : 0;
  const lowHTML = low > 0 ? `<span class="pdLow">${esc(t("pd.low30", { price: eur(low) }))}</span>` : "";
  return `${was ? `<span class="pdWas"><s class="money" data-buy-was aria-label="${esc(t("pd.wasPrice", { price: eur(was) }))}">${eur(was)}</s>${pct > 0 ? `<span class="pdOff">-${pct}\u00a0%</span>` : ""}</span>` : ""}<span class="pdNow"><b class="money${was ? " sale" : ""}" data-buy-price>${eur(now)}</b><span class="pdVat">${t(MARKET.incl ? "pd.vat" : "pd.vatEx")}</span></span>${lowHTML}`;
}
// „Jums gali patikti“ (v48): atsitiktinės visų kategorijų prekės (be šios, turimos; su nuotrauka - jei jų užtenka)
const SIMILAR_N = 24;
function similarOf(p) {
  const pool = PRODUCTS.filter(x => x.id !== p.id && x.visible !== false && inStock(x));
  const pics = pool.filter(x => x.images?.length);
  const list = (pics.length >= 20 ? pics : pool).slice();
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list.slice(0, SIMILAR_N);
}
const accHTML = (ico, title, body, { open = false, id = "" } = {}) =>
  `<details class="acc"${open ? " open" : ""}><summary${id ? ` id="${id}"` : ""}><span class="accIco">${glyph(ico)}</span>${esc(title)}${glyph("chev-down")}</summary><div class="accBody">${body}</div></details>`;
const qtyHTML = (cls = "") =>
  `<div class="qty${cls}" role="group" aria-label="${t("common.qty")}"><button type="button" data-qty-step="-1" aria-label="${t("common.less")}">${glyph("minus")}</button><output data-qty>${pdState.qty}</output><button type="button" data-qty-step="1" aria-label="${t("common.more")}">${glyph("plus")}</button></div>`;
function productPageHTML(p, ml) {
  const sizes = [...p.sizes.map(s => ({ ml: s.ml, price: s.price, was: s.was })), ...(hasSample(p) ? [{ ml: SAMPLE_ML, price: p.sample }] : [])];
  const sizeBtn = s =>
    `<button class="sizeOpt" type="button" role="radio" data-ml="${s.ml}" aria-checked="${s.ml === ml}" aria-label="${sizeLabel(s.ml, p)}, ${eur(s.price)}"><b>${
      s.ml === SAMPLE_ML && isPerfume(p) ? nb(t("pd.sampleOpt")) : sizeLabel(s.ml, p)
    }</b></button>`;
  const device = isDevice(p);
  const T = TYPE.get(typeOf(p));
  // Tas pats kvapas kitose kategorijose (products.scent_id): „Šis kvapas taip pat“ - kvepalai, difuzorius, žvakė…
  const forms = p.scent ? PRODUCTS.filter(x => x.scent === p.scent && x.id !== p.id).sort((a, b) => TYPES.findIndex(tx => tx.id === typeOf(a)) - TYPES.findIndex(tx => tx.id === typeOf(b))) : [];
  const similar = similarOf(p);
  // Kartu reikalingos prekės (v28): aliejui - elektriniai difuzoriai, elektriniam difuzoriui - aliejai (pirmi 5, kiti - „Rodyti dar“)
  const byNeed = list => list.sort((a, b) => inStock(b) - inStock(a) || a.rank - b.rank);
  // v34: kaitinamam vaškui - aromalempos, aromalempai - kaitinami vaškai
  const PAIR = { aliejai: ["elektriniai-difuzoriai", "pd.devices", "pd.device"], vaskai: ["aromalempos", "pd.burners", "pd.burner"] };
  const FILL = { "elektriniai-difuzoriai": ["aliejai", "pd.oils"], aromalempos: ["vaskai", "pd.melts"] };
  const pair = PAIR[typeOf(p)];
  const fill = FILL[typeOf(p)];
  const devices = pair ? byNeed(PRODUCTS.filter(x => typeOf(x) === pair[0])) : [];
  const oils = fill ? byNeed(PRODUCTS.filter(x => typeOf(x) === fill[0])) : [];
  const pairsHTML = devices.length
    ? pickListHTML(devices.length > 1 ? t(pair[1]) : t(pair[2]), devices, { sub: deviceLine, limit: 5, pair: true })
    : oils.length
      ? pickListHTML(t(fill[1]), oils, { sub: inspLine, limit: 5, pair: true })
      : "";
  const sold = !inStock(p);
  const rate = ratingOf(p);
  const buyBtn = sold
    ? `<button class="btn primary" type="button" data-notify="${p.id}">${glyph("bell")}${t("notify.cta")}</button>`
    : `<button class="btn primary pdAdd" type="button" data-add>${addBtnHTML()}</button>`;
  // Natos - trys eilutės (kaip parfumada.lt): „Viršutinės natos: …“
  const noteRow = (lab, list) => `<div><dt>${lab}</dt><dd>${list.map(esc).join(" · ")}</dd></div>`;
  const notes = `<dl class="pdNotes">${noteRow(t("notes.top"), p.notes.top.map(noteName))}${noteRow(t("notes.heart"), p.notes.heart.map(noteName))}${noteRow(t("notes.base"), p.notes.base.map(noteName))}</dl>`;
  // Kam skirti - lytis ir kvapų šeima
  const who = `<ul class="accList">${[
    p.gender === "unisex" ? t("pd.unisex") : GENDER_NAME[p.gender],
    familyName(p.family) && t("pd.familyScents", { name: familyName(p.family) })
  ]
    .filter(Boolean)
    .map(tx => `<li>${esc(tx)}</li>`)
    .join("")}</ul>`;
  // Išskleidžiamos dalys - turinio blokų pabaigoje (28-story.js). Natos - tik jei natų blokas išjungtas administravime.
  const cfg = pdpOf(typeOf(p));
  const notesInStory = blockOn(cfg.notes) && T.scented;
  const cc = state.ship.country || "LT";
  const ms = (zoneOf(cc)?.methods || []).filter(m => m.on !== false && (m.perfume !== false || !hasAlcohol(p)));
  const ship = `<ul class="accList"><li>${esc(regionName(cc))}: ${ms.map(o => `${esc(methodName(o))} - ${eur(Number(o.price))} (${esc(methodDays(o))})`).join("</li><li>")}</li><li>${t("pd.freeFrom", { price: eurShort(freeFrom(cc)) })}</li>${hasAlcohol(p) ? `<li>${t(isPerfume(p) ? "pd.alcoholShip" : "pd.liquidShip")}</li>` : ""}<li><a href="pagalba#pristatymas" data-nav>${t("pd.allCountries")}</a></li><li>${esc(nb(t("pd.dispatch", { d: dispatchText() })))}</li><li>${nb(t("pd.returns", { n: SET.returnDays || 14 }))} - <a href="pagalba#grazinimas" data-nav>${t("pd.howReturn")}</a></li></ul>`;
  const details = [
    isPerfume(p) ? accHTML("user", t("pd.who"), who) : "",
    !notesInStory && keyNotes(p).length ? accHTML("drop", isPerfume(p) ? t("pd.notes") : t("pd.scentNotes"), notes, { id: "pdNotesH" }) : "",
    p.ingredients ? accHTML("doc", t("pd.ingredients"), `<p>${esc(L(p, "ingredients"))}</p>`) : "",
    accHTML("truck", t("pd.shipReturns"), ship)
  ].join("");
  const sizeLab = unitOf(p, ml) === "g" ? t("pd.weight") : t("pd.size");
  // v72: talpa / svoris ir kiekis - vienoje dėžutėje šalia (antraštėlės virš), po jais - „Įdėti į krepšelį“ per visą plotį
  const sizesHTML = `<p class="pdLabel pdLabSize">${sizeLab}</p><div class="sizes" role="radiogroup" aria-label="${sizeLab}">${sizes.map(sizeBtn).join("")}</div>`;
  // v56: įvertinimas - kainos eilutėje dešinėje: žvaigždutės ir „(N)“ (kaip kortelėse); paspaudus - į atsiliepimus
  const rateHTML = rate
    ? `<button class="pdRate" type="button" data-scroll-to="pdReviews" aria-label="${esc(tn("pd.reviews", rate.n))}">${starsHTML(rate.avg)}<span class="pdRateN">(${rate.n})</span></button>`
    : "";
  return `${setBackHTML(p)}<article class="pd${sold ? " sold" : ""}" style="--tint:${p.look.tint};--liquid:${p.look.liquid}">
<div class="pdSide">
<header class="pdHead"><h1 class="pdH1">${esc(p.name)}</h1>${inspiredOf(p) ? `<p class="pdInsp">${inspiredHTML(p, "pd")}</p>` : ""}${sold ? rateHTML : ""}</header>
<div class="pdInfo">
${sold ? "" : `<div class="pdPriceRow${wasOf(p, ml) ? " hasWas" : ""}"><div class="pdPrice">${priceBlockHTML(p, ml)}</div>${rateHTML}</div>`}
${descHTML(p)}
${
  sold
    ? `${device ? "" : sizesHTML}<p class="pdSold">${t("pd.tempSold")}</p><div class="pdBuy" data-buy-anchor>${buyBtn}</div>`
    : device
      ? `<div class="pdQtyRow">${qtyHTML()}<div class="pdBuy" data-buy-anchor>${buyBtn}</div></div>${promoNoteHTML(p)}`
      : `<div class="pdPick"><div class="pdPickRow"><div class="pdOpt pdOptSize">${sizesHTML}</div><div class="pdOpt pdOptQty"><p class="pdCap">${t("common.qty")}</p>${qtyHTML()}</div></div><div class="pdBuy" data-buy-anchor>${buyBtn}</div></div>${promoNoteHTML(p)}`
}
<div data-note-slot>${ml === SAMPLE_ML && !sold ? sampleNoteHTML() : ""}</div>
${pairsHTML}
${pickListHTML(isPerfume(p) && forms.every(x => !isPerfume(x)) ? t("pd.formsHome") : formsTitle(p), forms, { form: !isPerfume(p) })}
</div>
</div>
<div class="pdGal${p.images?.length ? " hasPhoto" : ""}">
${galleryHTML(p)}
</div>
</article>
<div class="pdRel" data-pd-rel></div>
${isPerfume(p) ? "" : setLinkHTML(p)}
${guideLinkHTML()}
${storyHTML(p, details)}
<div class="pdBelow">
<section class="hsec pdRevSec" id="pdReviews" data-pd-reviews>${pdReviewsHTML(p)}</section>
${
  similar.length
    ? `<section class="hsec pdSimilar">${bandHTML(t("pd.similar"), t("pd.similarAll"), "visos-prekes")}<div class="wrap">${railHTML(similar.map(x => cardHTML(x, { heart: false, top: true })).join(""))}</div></section>`
    : ""
}
</div>
<div class="buyBar" id="buyBar"><div class="bbIn"><span class="bbProd"><span class="bbThumb">${artImg(p)}</span><b>${esc(p.name)}</b></span><span class="price">${
    sold
      ? `<b>${t("common.soldOut")}</b><small>${esc(L(p, "name"))}</small>`
      : `<span class="bbNow">${wasOf(p, ml) ? `<s class="money" data-bb-was>${eur(wasOf(p, ml))}</s>` : ""}<b class="money${wasOf(p, ml) ? " sale" : ""}" data-buy-price>${eur(priceOf(p, ml))}</b></span><small data-buy-size>${esc(p.name)} · ${sizeLabel(ml, p)}</small>`
  }</span>${sold ? "" : qtyHTML(" bbQty")}${buyBtn}</div></div>`;
}
function bindGallery(root) {
  const gal = $(".gal", root);
  const dots = $$(".galDots i", root);
  if (!gal || dots.length < 2) return;
  gal.addEventListener(
    "scroll",
    () => {
      const i = Math.round(gal.scrollLeft / gal.clientWidth);
      dots.forEach((d, k) => d.classList.toggle("on", k === i));
    },
    { passive: true }
  );
}
// v77: kompiuteryje (≥ 1024 px) dešinėje lieka tik pirkimas (prilipęs), o susietų prekių sąrašai („Kiti gaminiai su X
// aromatu“, poros) - po straipsniu, tame pačiame 12 stulpelių tinklelyje kaip kiti blokai; telefone - kaip buvo (po mygtuku)
const PD_WIDE = matchMedia("(min-width: 1024px)");
function placePdForms(root = $("#productRoot")) {
  const info = $(".pdInfo", root);
  const more = $("[data-pd-rel]", root);
  if (!info || !more) return;
  if (PD_WIDE.matches) $$(".pdInfo > .pdForms", root).forEach(f => more.append(f));
  else $$(".pdForms", more).forEach(f => info.append(f));
}
PD_WIDE.addEventListener?.("change", () => placePdForms());
// v77: kompiuteryje užvedus pelę - nuotrauka priartėja ten, kur žymeklis (be judesio - ne)
function bindGalZoom(root) {
  const gal = $(".pdGal.hasPhoto", root);
  if (!gal || !matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  gal.addEventListener("pointermove", e => {
    const img = e.target instanceof Element ? e.target.closest(".gal img") : null;
    if (!img) return;
    const r = img.getBoundingClientRect();
    img.style.setProperty("--zx", `${(((e.clientX - r.left) / r.width) * 100).toFixed(1)}%`);
    img.style.setProperty("--zy", `${(((e.clientY - r.top) / r.height) * 100).toFixed(1)}%`);
  });
}
let buyObs = null;
const pdState = { id: null, ml: null, qty: 1 };
function renderProduct(id, params) {
  const p = BY_ID.get(id);
  const root = $("#productRoot");
  if (!p || p.visible === false) return false;
  const ml = Number(params?.get("ml")) === SAMPLE_ML && hasSample(p) ? SAMPLE_ML : defaultMl(p);
  // Senas adresas (kvepalai/<difuzoriaus id>) - pataisomas į tikrąjį be naujo įrašo istorijoje
  const want = absUrl(productUrl(p) + (urlParams().toString() ? `?${urlParams()}` : ""));
  if (currentPath() !== productUrl(p) && want !== location.href) history.replaceState(history.state, "", want);
  pdState.id = id;
  pdState.ml = ml;
  pdState.qty = 1;
  root.innerHTML = productPageHTML(p, ml);
  document.title = `${p.name} - ${kindName(p)} | ${SET.shop}`;
  bindGallery(root);
  placePdForms(root);
  bindGalZoom(root);
  bindRails(root);
  bindStory(root);
  bindStages(root); // v48: viso kvapo rinkinio kortelė - bendra nuotrauka
  track("Peržiūrėjo kvapą", { kvapas: p.name });
  // Prilipusi pirkimo juosta (telefone ir kompiuteryje): kai pagrindinis mygtukas išslenka viršun
  buyObs?.disconnect();
  const bar = $("#buyBar", root);
  buyObs = new IntersectionObserver(([en]) => bar.classList.toggle("show", !en.isIntersecting && (en.boundingClientRect.top < 0 || growthStickyEarly())), { threshold: 0 });
  buyObs.observe($("[data-buy-anchor]", root));
  xpProduct(); // v41c: Apple Pay / Google Pay - „Pirkti dabar“
  return true;
}
function bindProduct() {
  $("#productRoot").addEventListener("click", e => {
    const tx = e.target instanceof Element ? e.target : null;
    const p = BY_ID.get(pdState.id);
    if (!p) return;
    const root = $("#productRoot");
    const size = tx?.closest("[data-ml]");
    if (size && size.matches(".sizeOpt")) {
      pdState.ml = Number(size.dataset.ml);
      $$(".sizeOpt", root).forEach(b => b.setAttribute("aria-checked", String(Number(b.dataset.ml) === pdState.ml)));
      if (inStock(p)) {
        const was = wasOf(p, pdState.ml);
        $$("[data-buy-price]", root).forEach(el => {
          el.textContent = eur(priceOf(p, pdState.ml));
          el.classList.toggle("sale", !!was);
        });
        $(".bbNow", root)?.querySelector("[data-bb-was]")?.remove();
        if (was) $(".bbNow", root)?.insertAdjacentHTML("afterbegin", `<s class="money" data-bb-was>${eur(was)}</s>`);
        $(".pdPrice", root).innerHTML = priceBlockHTML(p, pdState.ml);
        $(".pdPriceRow", root)?.classList.toggle("hasWas", !!was);
        $("#buyBar [data-buy-size]", root).textContent = `${p.name} · ${sizeLabel(pdState.ml, p)}`;
        $("[data-note-slot]", root).innerHTML = pdState.ml === SAMPLE_ML ? sampleNoteHTML() : "";
        xpProduct(400);
      }
      return;
    }
    const qs = tx?.closest("[data-qty-step]");
    if (qs) {
      pdState.qty = Math.max(1, Math.min(SET.maxQty, pdState.qty + Number(qs.dataset.qtyStep)));
      $$("[data-qty]", root).forEach(o => (o.textContent = pdState.qty));
      xpProduct(400);
      return;
    }
    const add = tx?.closest("[data-add]");
    if (add) {
      addToCart(p.id, pdState.ml, pdState.qty);
      pdState.qty = 1;
      $$("[data-qty]", root).forEach(o => (o.textContent = "1"));
      xpProduct(400);
      $$("[data-add]", root).forEach(b => {
        b.dataset.html ||= b.innerHTML;
        b.innerHTML = `<span class="addMain">${glyph("check")}${t("cart.addedShort")}</span>`;
        b.classList.add("added");
      });
      setTimeout(() => $$("[data-add]", root).forEach(b => ((b.innerHTML = b.dataset.html || addBtnHTML()), b.classList.remove("added"))), 1400);
      openMiniCart({ added: `${p.name} · ${sizeLabel(pdState.ml, p)}` });
      return;
    }
    // „Rodyti dar N“ - išskleidžia likusias susietas prekes (švelniai), mygtukas dingsta
    const more = tx?.closest("[data-more-forms]");
    if (more) {
      const sec = more.closest(".pdForms");
      $$("[data-more-row]", sec).forEach(r => {
        r.hidden = false;
        r.classList.add("formIn");
      });
      more.remove();
      $("[data-more-row] :is(.formLink, .setItemGo)", sec)?.focus({ preventScroll: true });
      return;
    }
    // „Tas pats kvapas“: „+“ - kita forma (difuzorius, žvakė…) iškart į krepšelį, numatyta talpa
    const fa = tx?.closest("[data-form-add]");
    if (fa) {
      const x = BY_ID.get(fa.dataset.formAdd);
      if (!x || !inStock(x)) return;
      const ml = defaultMl(x);
      addToCart(x.id, ml, 1);
      // v72j: be mini krepšelio - žalia varnelė (pulsteli) ir eilutėje „Įdėta į krepšelį“
      const row = fa.closest(".pfItem");
      const sub = row && $("[data-pf-sub]", row);
      fa.classList.add("in");
      $(".pfIco", fa).innerHTML = glyph("check");
      replayClass(fa, "pop");
      if (sub) {
        clearTimeout(sub._t);
        sub.classList.add("pfDone");
        sub.textContent = t("cart.added");
        sub._t = setTimeout(() => (sub.classList.remove("pfDone"), (sub.textContent = sub.dataset.line || sizeLabel(ml, x))), 2200);
      }
    }
  });
}
// Dalintis - švari nuoroda į kvapo puslapį
async function shareProduct(id) {
  const p = BY_ID.get(id);
  const url = absUrl(BY_ID.has(id) ? productUrl(BY_ID.get(id)) : `kvepalai/${id}`);
  try {
    if (navigator.share) return await navigator.share({ title: `${p.name} - ${SET.shop}`, text: p.tagline, url });
    await navigator.clipboard.writeText(url);
    toast(t("pd.linkCopied"), { icon: "copy" });
  } catch (err) {
    if (err?.name !== "AbortError") toast(url, { icon: "share", ms: 5000 });
  }
}
document.addEventListener("click", e => {
  const b = e.target instanceof Element && e.target.closest("[data-share]");
  if (b) shareProduct(b.dataset.share);
});
document.addEventListener("click", e => {
  const b = e.target instanceof Element && e.target.closest("[data-scroll-to]");
  if (b) document.getElementById(b.dataset.scrollTo)?.scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth", block: "start" });
});
