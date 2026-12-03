// 31 - Kvapo rinkiniai (v40; vietoj v36 „Atrasti“ - „Pagal originalą“ ir „Kambarių gidas“ pašalinti, seni adresai nukreipiami):
//   rinkiniai            - visi rinkiniai: kortelė = viena bendra rinkinio nuotrauka, kvapas, originalas, kaina su nuolaida
//   rinkiniai/<kvapas>   - rinkinys: bendra nuotrauka (sudedama iš tikrų produktų nuotraukų), varnelės, pakopinė nuolaida
//                          (2 · 3 · 4 · 5 formos), kaina su perbraukta sena, „Į krepšelį“; prekė atsidaro su „‹ Atgal į rinkinį“
// Bendra nuotrauka: produktų nuotraukos (baltas fonas, ingredientai jau nuotraukoje) sudedamos viena šalia kitos su
// mix-blend-mode: multiply - baltas fonas susilieja, lieka vientisa studijinė kompozicija. Aukščiausios formos - centre,
// kitos - šonuose, šiek tiek toliau (mažesnės, aukščiau). Nuėmus varnelę produktas sklandžiai dingsta, kiti persitvarko
// (layoutStage). Veikia automatiškai visiems kvapams ir naujiems produktams - be atskirų nuotraukų.
// Nuolaidos - nuolaidų variklis (promo.js, 33-promo.js); kainas ir nuolaidas apmokant perskaičiuoja serveris.
// v68: šviesi „studija“ (be pilko stačiakampio), visa kompozicija telpa; nauda aiški visur - „Atskirai / Rinkinyje /
// Sutaupote“, pakopų juosta (2 · 3 · 4… gaminiai), nemokamas pristatymas rinkiniui (ship + rule.setMin); prekės puslapyje -
// rinkinio sudarymas vietoje (varnelės, suma, „Į krepšelį“), rinkinio puslapyje - nuotrauka ir sąrašas susieti (užvedus).
const DISCOVER = { rinkiniai: 1, rinkinys1: 1 };
const typeIx = p => TYPES.findIndex(tx => tx.id === typeOf(p));

// Kvapo rinkiniai: ne kvepalų prekės, sugrupuotos pagal bendrą kvapą; rinkinys - bent dvi formos
let setsMemo = { of: null, map: new Map() };
function SCENT_SETS() {
  if (setsMemo.of === PRODUCTS) return setsMemo.map;
  const by = new Map();
  for (const p of PRODUCTS) if (!isPerfume(p) && p.scent) (by.get(p.scent) || by.set(p.scent, []).get(p.scent)).push(p);
  const list = [];
  for (const [id, items] of by) {
    if (items.length < 2) continue;
    items.sort((a, b) => typeIx(a) - typeIx(b) || a.rank - b.rank);
    const s = SCENT_INFO.get(id) || {};
    const lead = items.find(x => x.inspiredImage) || items[0];
    list.push({
      id,
      items,
      name: L(s, "name") || id.toUpperCase(),
      inspired: inspiredOf(lead) || "",
      image: lead.inspiredImage || "",
      gender: lead.gender,
      family: lead.family,
      notes: items.find(x => x.notes?.top?.length || x.notes?.heart?.length)?.notes || lead.notes,
      tagline: L(lead, "tagline") || "",
      rank: Math.min(...items.map(x => x.rank))
    });
  }
  list.sort((a, b) => a.rank - b.rank);
  setsMemo = { of: PRODUCTS, map: new Map(list.map(s => [s.id, s])) };
  return setsMemo.map;
}
const formName = p => TYPE.get(typeOf(p))?.one || TYPE.get(typeOf(p))?.name || "";
const setHref = (s, p) => `${productUrl(p)}?rinkinys=${s.id}`;

// ── Pasirinkimai (atmintyje + sessionStorage: grįžus iš prekės puslapio varnelės išlieka) ──
const SET_PICKS_KEY = "vd_set_picks";
const setPicks = (() => {
  try {
    return new Map(Object.entries(JSON.parse(sessionStorage.getItem(SET_PICKS_KEY) || "{}")).map(([k, v]) => [k, new Set(v)]));
  } catch {
    return new Map();
  }
})();
function picksOf(s) {
  const all = s.items.filter(inStock).map(p => p.id);
  const got = setPicks.get(s.id);
  return got ? all.filter(id => got.has(id)) : all;
}
function savePicks(s, ids) {
  setPicks.set(s.id, new Set(ids));
  try {
    sessionStorage.setItem(SET_PICKS_KEY, JSON.stringify(Object.fromEntries([...setPicks].map(([k, v]) => [k, [...v]]))));
  } catch {}
}

// ── Kainos su nuolaida (tas pats variklis kaip krepšelyje) ──
function setPrice(items) {
  const pc = priceCart(
    items.filter(inStock).map(p => promoLineOf({ id: p.id, ml: defaultMl(p), qty: 1 })),
    PROMOS(),
    { codes: promoCodes() }
  );
  return { full: pc.subtotal / 100, total: pc.total / 100, save: pc.discount / 100, pct: pc.subtotal ? Math.round((100 * pc.discount) / pc.subtotal) : 0, lines: pc.lines };
}
// Rinkinio pakopos (nuolaida „Kvapo rinkinys“ - kind tiers, group scent); be jos - be pakopų
const setTiersPromo = () => PROMOS().find(p => p.kind === "tiers" && p.rule.group === "scent" && promoLive(p, { codes: promoCodes() })) || null;
function maxSetPct(s) {
  const p = setTiersPromo();
  return p ? tierFor(p, s.items.filter(inStock).length)?.pct || 0 : 0;
}
// v68: nemokamas pristatymas rinkiniui - nuolaida „ship“ su rule.setMin (nuo N to paties kvapo gaminių)
const setShipPromo = () => PROMOS().find(p => p.kind === "ship" && p.rule.setMin >= 2 && promoLive(p, { codes: promoCodes() })) || null;
// Rinkinio nauda n gaminių: pakopos (tik pasiekiamos - iki turimų gaminių), dabartinė, kita, nemokamas pristatymas
function setGain(s, n = 0) {
  const tp = setTiersPromo();
  const sp = setShipPromo();
  const avail = s.items.filter(inStock).length;
  const tiers = tp ? tp.rule.tiers.filter(x => x.n <= avail) : [];
  const nx = tp ? nextTier(tp, n) : null;
  return { tiers, now: tp ? tierFor(tp, n) : null, next: nx && nx.n <= avail ? nx : null, ship: sp && sp.rule.setMin <= avail ? sp.rule.setMin : 0, max: tiers.length ? tiers[tiers.length - 1].pct : 0, avail };
}
// Žinutė po pakopomis: dabartinė nuolaida, kiek trūksta iki kitos (ir iki nemokamo pristatymo)
function setGainMsg(s, n) {
  const g = setGain(s, n);
  const ship = g.ship && n >= g.ship;
  const now = g.now ? `<b>${esc(t("set.tierNow", { pct: g.now.pct }))}</b>` : "";
  let next = "";
  if (g.next) next = esc(tn(g.ship && g.next.n === g.ship && !ship ? "set.tierNextShip" : "set.tierNext", g.next.n - n, { pct: g.next.pct }));
  else if (g.ship && !ship && n) next = esc(tn("set.shipNext", g.ship - n));
  else if (g.now) next = esc(t("set.tierMax"));
  return [now, next, ship ? `<span class="setShipOk">${glyph("truck")}${esc(t("set.freeShip"))}</span>` : ""].filter(Boolean).join('<i aria-hidden="true">·</i>');
}
// Pakopų juosta: taškai 2 · 3 · 4… su nuolaida, užpildas - iki pasiektos pakopos (live - rinkinio puslapyje / prekėje)
function setTrackHTML(s, { live = false } = {}) {
  const g = setGain(s);
  if (g.tiers.length < 2) return "";
  return `<div class="setTrack${live ? "" : " still"}" data-set-track style="--n:${g.tiers.length}"><span class="stRail" aria-hidden="true"><i class="stFill"></i></span><ol class="setLadder" aria-label="${esc(t("set.tiers"))}">${g.tiers
    .map(
      x =>
        `<li data-tier="${x.n}"><span class="stDot" aria-hidden="true">${x.n}</span><b><span class="sr">${esc(tn("set.items", x.n))}: </span>${esc(t("kit.off", { pct: x.pct }))}</b>${
          g.ship === x.n ? `<small class="stShip" title="${esc(t("set.freeShip"))}">${glyph("truck")}<span class="sr">${esc(t("set.freeShip"))}</span></small>` : ""
        }</li>`
    )
    .join("")}</ol></div>`;
}
function syncTrack(box, n) {
  const tr = $("[data-set-track]", box);
  if (!tr) return;
  const lis = $$("[data-tier]", tr);
  const now = setTiersPromo() && tierFor(setTiersPromo(), n);
  let k = -1;
  lis.forEach((li, i) => {
    const v = Number(li.dataset.tier);
    if (v <= n) k = i;
    li.classList.toggle("done", v <= n);
    li.classList.toggle("on", !!now && v === now.n);
  });
  const nx = lis.find(li => Number(li.dataset.tier) > n);
  lis.forEach(li => li.classList.toggle("next", li === nx));
  tr.style.setProperty("--f", lis.length > 1 ? String(Math.max(0, k) / (lis.length - 1)) : "0");
}
// Rinkinio privalumai (rinkinio puslapyje): nuolaida, pristatymas, vienas kvapas
function setPerksHTML(s) {
  const g = setGain(s);
  const rows = [
    g.max && ["tag", t("set.perkSave", { pct: g.max })],
    ["truck", g.ship ? t("set.perkShipSet", { n: g.ship }) : t("set.perkShip", { sum: eurShort(freeFrom()) })],
    ["drop", t("set.perkOne")]
  ].filter(Boolean);
  return `<ul class="setPerks">${rows.map(([ico, tx]) => `<li>${glyph(ico)}<span>${esc(nb(tx))}</span></li>`).join("")}</ul>`;
}
// Sumos keičiasi sklandžiai (skaičius „bėga“ iki naujos reikšmės); be judesio - iškart
function tweenMoney(el, to) {
  if (!el) return;
  const from = el.__v;
  el.__v = to;
  cancelAnimationFrame(el.__raf || 0);
  if (from == null || from === to || reduceMotion() || document.hidden) return void (el.textContent = eur(to));
  const t0 = performance.now();
  const step = now => {
    const k = Math.min(1, (now - t0) / 420);
    el.textContent = eur(from + (to - from) * (1 - (1 - k) ** 3));
    if (k < 1) el.__raf = requestAnimationFrame(step);
  };
  el.__raf = requestAnimationFrame(step);
}

// ── Bendra rinkinio nuotrauka ──
// Formos aukštis kompozicijoje: aukščiausios - centre
const SHOT_H = { "automobiliu-kvapai": 2, purskikliai: 5, difuzoriai: 4, "elektriniai-difuzoriai": 4, kvepalai: 3, zvakes: 3, aromalempos: 3, vaskai: 2, aliejai: 1 };
// k formų: dėžutės plotis (stage pločio dalis), žingsnis (dėžutės dalis)
const SHOT_W = [0, 0.62, 0.52, 0.46, 0.41, 0.38, 0.35, 0.32];
const SHOT_STEP = [0, 0, 0.66, 0.6, 0.55, 0.5, 0.48, 0.46];
// fit (v60, rinkinio pasiūlymas prekės puslapyje): visa kompozicija telpa į plotį - kraštinės formos nenukerpamos
function shotLayout(items, W, H, fit = false) {
  const k = items.length;
  if (!k) return new Map();
  const c0 = (k - 1) / 2;
  const span = 2 * c0 * (SHOT_STEP[k] || 0.44) + 1 - 0.08 * c0; // kompozicijos plotis dėžutės dalimis
  const box = fit ? Math.min((W * 1.02) / span, H * 0.84) : Math.min(W * (SHOT_W[k] || 0.3), H * 0.98); // 1,02 - baltos paraštės nuotraukose; v68 - daugiau oro viršuje
  const step = box * (SHOT_STEP[k] || 0.44);
  const slots = Array.from({ length: k }, (_, j) => j - (k - 1) / 2).sort((a, b) => Math.abs(a) - Math.abs(b) || b - a);
  const tall = [...items].sort((a, b) => (SHOT_H[typeOf(b)] || 3) - (SHOT_H[typeOf(a)] || 3) || typeIx(a) - typeIx(b));
  const out = new Map();
  tall.forEach((p, j) => {
    const c = slots[j];
    const size = box * (1 - 0.08 * Math.abs(c));
    out.set(p.id, { x: W / 2 + c * step - size / 2, y: H * (fit ? 0.54 : 0.52) - size / 2 - Math.abs(c) * 0.035 * H, size, z: 10 - Math.round(Math.abs(c) * 2) });
  });
  return out;
}
// v63: scenos dydis matuojamas po naršyklės išdėstymo (watchSize / measure, 01-util.js), išdėstymas - tik rašymas
const stageSize = stage => [stage.clientWidth || 800, stage.clientHeight || (stage.clientWidth || 800) / 1.6];
const layoutStage = (stage, picked) => measure(() => stageSize(stage), sz => placeStage(stage, picked, sz));
function placeStage(stage, picked, [W, H]) {
  const s = SCENT_SETS().get(stage.dataset.setStage);
  if (!s || !stage.isConnected) return;
  const on = s.items.filter(p => picked.includes(p.id));
  const pos = shotLayout(on, W, H, stage.hasAttribute("data-shot-fit"));
  $$(".setShot", stage).forEach(el => {
    const p = pos.get(el.dataset.shot);
    el.classList.toggle("off", !p);
    if (p) {
      el.style.setProperty("--x", `${p.x.toFixed(1)}px`);
      el.style.setProperty("--y", `${p.y.toFixed(1)}px`);
      el.style.setProperty("--s", `${p.size.toFixed(1)}px`);
      el.style.zIndex = p.z;
    }
  });
  stage.dataset.n = on.length;
  stage.classList.add("ready");
}
function bindStages(root = document) {
  $$("[data-set-stage]", root).forEach(st => {
    const s = SCENT_SETS().get(st.dataset.setStage);
    if (!s) return;
    if (!st.__picked) st.__picked = st.hasAttribute("data-all") ? s.items.map(p => p.id) : picksOf(s);
    // Pirmas išdėstymas - kai tik scena įgauna dydį, vėliau - pasikeitus dydžiui
    watchSize(
      st,
      () => stageSize(st),
      sz => placeStage(st, st.__picked || [], sz)
    );
  });
}
// v68: visa kompozicija visada telpa (fit) - kraštinės formos nenukerpamos
function setStageHTML(s, { all = false, eager = false, link = true, fit = true } = {}) {
  const shot = p => {
    const img = p.images?.[0] ? `<img ${imgAttrs(p.images[0], "(min-width: 1024px) 240px, 33vw")} alt="" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" />` : artSVG(p);
    return link
      ? `<a class="setShot" data-shot="${esc(p.id)}" href="${setHref(s, p)}" data-nav tabindex="-1" aria-hidden="true" title="${esc(formName(p))}">${img}</a>`
      : `<span class="setShot" data-shot="${esc(p.id)}" aria-hidden="true">${img}</span>`;
  };
  return `<div class="setStage" data-set-stage="${esc(s.id)}"${all ? " data-all" : ""}${fit ? " data-shot-fit" : ""} role="img" aria-label="${esc(t("set.stageAlt", { name: s.name, list: s.items.map(formName).join(", ") }))}">${s.items.map(shot).join("")}</div>`;
}

// ── Rinkinio kortelė (sąrašas, pradžia, kiti rinkiniai) ──
// v68: kaina - „Atskirai“ perbraukta, rinkinio kaina, auksinis „Sutaupote X €“; ženkliukas „-N %“ ant nuotraukos
function setCardHTML(s) {
  const lead = s.items.find(x => x.inspiredImage) || s.items[0];
  const pr = setPrice(s.items);
  const max = maxSetPct(s);
  const n = s.items.filter(inStock).length;
  return `<a class="setCard" href="rinkiniai/${esc(s.id)}" data-nav data-gender="${esc(s.gender)}"><span class="setCardArt">${setStageHTML(s, { all: true, link: false })}${
    max ? `<span class="setCardBadge setCardSave" aria-label="${esc(t("set.upTo", { pct: max }))}">${esc(t("kit.off", { pct: max }))}</span>` : ""
  }</span><span class="setCardTxt">${inspiredOf(lead) ? `<span class="setCardInsp">${inspiredHTML(lead, "card")}</span>` : ""}<b class="setCardName">${esc(s.name)}</b><span class="setCardMeta">${esc(tn("dc.forms", n))}</span><span class="setCardPrice">${pr.save ? `<s class="money" aria-label="${esc(t("set.alone"))}">${eur(pr.full)}</s>` : ""}<b class="money">${eur(pr.total)}</b></span>${
    pr.save ? `<span class="setCardGain">${esc(t("set.gain", { sum: eur(pr.save) }))}</span>` : ""
  }</span></a>`;
}
// Prekės puslapyje (10-product.js) - kvapo rinkinys (v68, vietoj v60 juodo satino bloko): iškart po pirkimu, formų sąrašo
// vietoje - rinkinio sudarymas vietoje, kaip „dažnai perkama kartu“: antraštė „X kvapo rinkinys“ + „iki -N %“, šviesi
// studijinė nuotrauka (reaguoja į varneles), gaminiai su varnelėmis ir kaina su nuolaida, suma („Atskirai“ perbraukta,
// rinkinio kaina, „Sutaupote“), kiek trūksta iki kitos pakopos, „Į krepšelį“ ir „Peržiūrėti rinkinį“. Pasirinkimai bendri
// su rinkinio puslapiu (setPicks). Rodomas, kai turimi bent 2 gaminiai (kvepalų puslapyje - ne).
function setLinkHTML(p) {
  const s = p.scent && SCENT_SETS().get(p.scent);
  if (!s) return "";
  const items = s.items.filter(inStock);
  if (items.length < 2) return "";
  const g = setGain(s);
  const lead = t(items.some(x => typeOf(x) === "automobiliu-kvapai") ? "kit.leadCar" : "kit.lead");
  return `<section class="pdKit" data-set="${esc(s.id)}" aria-labelledby="pdKitH"><div class="kitHead"><h2 class="pdLabel pbT" id="pdKitH">${esc(t("kit.title", { name: s.name }))}</h2>${
    g.max ? `<span class="kitChip">${esc(t("set.upTo", { pct: g.max }))}</span>` : ""
  }</div><p class="kitLead">${esc(nb(lead))}</p><div class="kitCard"><div class="kitStage">${setStageHTML(s, { link: false })}</div>${setTrackHTML(s, { live: true })}<p class="setTierMsg kitMsg" data-set-msg aria-live="polite"></p><ul class="setItems kitItems">${s.items
    .filter(inStock)
    .map(x => setItemHTML(s, x, { me: x.id === p.id, kit: true }))
    .join("")}</ul><div class="setBar kitBar"><div class="setSum"><small data-set-count></small><span class="setTotal"><s class="money" data-set-full></s><b class="money" data-set-total></b></span><span class="setSave" data-set-save></span></div><button class="btn primary setAdd" type="button" data-set-add>${glyph(
    "bag"
  )}<span>${t("dc.sets.add")}</span></button></div><a class="kitMore dcSetLink" href="rinkiniai/${esc(s.id)}" data-nav>${esc(t("kit.cta"))}${glyph("chev-right")}</a></div></section>`;
}
// Prekės puslapis, atidarytas iš rinkinio (?rinkinys=<kvapas>): „‹ Atgal į rinkinį“ ir varnelė „Rinkinyje“
function setBackHTML(p) {
  const id = urlParams().get("rinkinys");
  const s = id && SCENT_SETS().get(id);
  if (!s || !s.items.includes(p)) return "";
  const on = picksOf(s).includes(p.id);
  return `<div class="setBack"><a class="setBackLink" href="rinkiniai/${esc(s.id)}" data-nav data-set-back>${glyph("chev-left")}<span>${esc(t("set.back", { name: s.name }))}</span></a>${
    inStock(p)
      ? `<label class="setBackPick"><input type="checkbox" data-set-toggle="${esc(s.id)}" value="${esc(p.id)}"${on ? " checked" : ""} /><span class="setBox" aria-hidden="true">${glyph("check")}</span><span>${t("set.inSet")}</span></label>`
      : ""
  }</div>`;
}

// ── Visi rinkiniai ──
const dcState = { gender: "all" };
const genderItems = () => [
  ["all", t("dc.sets.all")],
  ["moterims", GENDER_NAME.moterims],
  ["vyrams", GENDER_NAME.vyrams],
  ["unisex", GENDER_NAME.unisex]
];
// v68: pakopos - ta pati juosta kaip rinkinyje (2 · 3 · 4… gaminiai), ramiai, be užpildo
function tiersNoteHTML() {
  const p = setTiersPromo();
  if (!p || !p.rule.tiers.length) return "";
  // Didžiausias rinkinys - kiek pakopų iš viso pasiekiama
  const big = [...SCENT_SETS().values()].sort((a, b) => b.items.filter(inStock).length - a.items.filter(inStock).length)[0];
  const tr = big ? setTrackHTML(big) : "";
  return tr ? `<div class="setsTrack">${tr}${setShipPromo() ? `<p class="setsShip">${glyph("truck")}<span>${esc(t("set.perkShipSet", { n: setShipPromo().rule.setMin }))}</span></p>` : ""}</div>` : "";
}
function setsHTML() {
  const sets = [...SCENT_SETS().values()];
  return `<header class="setsHead"><p class="setEyebrow">${esc(t("set.eyebrow"))}</p><h1>${esc(t("dc.sets.name"))}</h1><p class="setsSub">${esc(nb(t("set.sub")))}</p>${tiersNoteHTML()}</header>
<div class="dcSeg setsSeg" role="tablist">${genderItems()
    .map(([v, label]) => `<button type="button" role="tab" data-dc-gender="${esc(v)}" aria-selected="${v === dcState.gender}">${esc(label)}</button>`)
    .join("")}</div>
<div class="setGrid" id="dcSets">${sets.map(setCardHTML).join("")}</div>
<p class="dcEmpty" id="dcSetsNone" hidden>${t("dc.sets.noneGender")}</p>`;
}
function applySetsGender() {
  const g = dcState.gender;
  let n = 0;
  $$("#dcSets .setCard").forEach(c => {
    const on = forGender({ gender: c.dataset.gender }, g);
    c.hidden = !on;
    n += on;
  });
  const none = $("#dcSetsNone");
  if (none) none.hidden = n > 0;
  $$("[data-dc-gender]").forEach(b => b.setAttribute("aria-selected", String(b.dataset.dcGender === g)));
  bindStages($("#dcSets") || document);
}

// Rinkinio gaminio eilutė (rinkinio puslapis ir prekės puslapio rinkinys): varnelė, nuotrauka, gaminys, talpa, kaina
// su nuolaida (perskaičiuojama - syncSetPick). me - dabartinė prekė (prekės puslapyje - „Ši prekė“, be nuorodos).
function setItemHTML(s, p, { me = false, kit = false } = {}) {
  const sold = !inStock(p);
  const ml = defaultMl(p);
  const picked = picksOf(s);
  const inner = `<span class="setThumb">${artImg(p)}</span><span class="setItemTxt"><b>${esc(formName(p))}</b><small>${esc(sold ? t("common.soldOut") : sizeLabel(ml, p))}${
    me ? ` · ${esc(t("kit.this"))}` : ""
  }</small></span><span class="setItemPrice" data-set-price="${esc(p.id)}">${sold ? "" : `<b class="money">${eur(priceOf(p, ml))}</b>`}</span>`;
  return `<li class="setItem${sold ? " sold" : ""}${me ? " me" : ""}" data-set-item="${esc(p.id)}"><label class="setCheck" aria-label="${esc(t("set.pickAria", { name: formName(p) }))}"><input type="checkbox" data-set-pick="${esc(p.id)}"${
    sold ? " disabled" : picked.includes(p.id) ? " checked" : ""
  } /><span class="setBox" aria-hidden="true">${glyph("check")}</span></label>${
    me ? `<span class="setItemGo">${inner}</span>` : `<a class="setItemGo" href="${kit ? productUrl(p) : setHref(s, p)}" data-nav>${inner}${glyph("chev-right")}</a>`
  }</li>`;
}

// ── Vienas rinkinys ──
// v54: virš nuotraukos - kvapo PAVADINIMAS, po juo mažas „Kvapo rinkinys“ ir originalas (kapsulė, kaip prekės puslapyje);
// natos - tas pats blokas kaip prekės puslapyje (Viršutinės · Širdies · Bazinės, notesBlockHTML - 28-story.js)
function setPageHTML(s) {
  const picked = picksOf(s);
  const lead = s.items.find(x => x.inspiredImage) || s.items[0];
  const np = s.items.find(x => x.notes?.top?.length || x.notes?.heart?.length) || lead;
  const notesBlock = notesBlockHTML(np, pdpOf(typeOf(np)));
  const more = [...SCENT_SETS().values()]
    .filter(x => x.id !== s.id)
    .sort((a, b) => (b.family === s.family) - (a.family === s.family) || (b.gender === s.gender) - (a.gender === s.gender) || a.rank - b.rank)
    .slice(0, 8);
  const g = setGain(s);
  return `<article class="setPage" data-set="${esc(s.id)}">
<nav class="setCrumbs" aria-label="${t("dc.crumbs")}"><a href="rinkiniai" data-nav>${glyph("chev-left")}<span>${t("dc.sets.name")}</span></a></nav>
<header class="setHead pdHead"><h1 class="pdH1 setTitle">${esc(s.name)}</h1><p class="setEyebrow">${esc(t("dc.sets.single"))}</p>${
    inspiredOf(lead) ? `<p class="pdInsp">${inspiredHTML(lead, "pd")}</p>` : ""
  }</header>
<div class="setHero">${setStageHTML(s, { eager: true })}</div>
<div class="setPanel">
${setPerksHTML(s)}
${g.tiers.length || g.ship ? `<div class="setTiers">${setTrackHTML(s, { live: true })}<p class="setTierMsg" data-set-msg aria-live="polite"></p></div>` : ""}
<section class="setPick" aria-labelledby="setPickH"><h2 id="setPickH" class="setH2">${t("set.pick")}</h2>
<ul class="setItems">${s.items.map(p => setItemHTML(s, p)).join("")}</ul></section>
<div class="setBar" data-set-bar><div class="setSum"><small data-set-count></small><span class="setTotal"><s class="money" data-set-full></s><b class="money" data-set-total></b></span><span class="setSave" data-set-save></span></div><button class="btn primary setAdd" type="button" data-set-add>${glyph("bag")}<span>${t(
    "dc.sets.add"
  )}</span></button></div>
${notesBlock ? `<div class="setNotes">${notesBlock}</div>` : ""}
</div>
</article>
${more.length ? `<section class="hsec setMore">${bandHTML(t("dc.sets.more"), t("dc.sets.moreLine"), "rinkiniai")}<div class="wrap"><div class="setRail">${more.map(setCardHTML).join("")}</div></div></section>` : ""}`;
}
// Rinkinio puslapis ir prekės puslapio rinkinys ([data-set]): varnelės → nuotrauka, kainos, suma, pakopos, žinutė
function syncSetPick(box, { animate = true } = {}) {
  if (!box) return;
  const s = SCENT_SETS().get(box.dataset.set);
  if (!s) return;
  const ids = $$("[data-set-pick]", box)
    .filter(i => i.checked)
    .map(i => i.dataset.setPick);
  savePicks(s, ids);
  const picked = ids.map(id => BY_ID.get(id)).filter(Boolean);
  const pr = setPrice(picked);
  const stage = $("[data-set-stage]", box);
  if (stage) {
    stage.__picked = ids;
    stage.classList.toggle("still", !animate);
    layoutStage(stage, ids);
  }
  const anim = el => (animate ? tweenMoney(el, pr.total) : ((el.__v = pr.total), (el.textContent = eur(pr.total))));
  $("[data-set-count]", box).textContent = picked.length ? tn("set.selected", picked.length) : t("dc.sets.none");
  $("[data-set-full]", box).textContent = pr.save ? eur(pr.full) : "";
  anim($("[data-set-total]", box));
  const save = $("[data-set-save]", box);
  save.textContent = pr.save ? t("set.save", { sum: eur(pr.save), pct: pr.pct }) : "";
  if (pr.save && animate && save.__had !== pr.pct) replayClass(save, "pop");
  save.__had = pr.pct;
  $("[data-set-add]", box).disabled = !picked.length;
  // Kiekvieno gaminio kaina (su nuolaida - pagal dabartinį pasirinkimą)
  for (const p of s.items) {
    const el = $(`[data-set-price="${CSS.escape(p.id)}"]`, box);
    if (!el || !inStock(p)) continue;
    const ml = defaultMl(p);
    const line = pr.lines.find(l => l.key === `${p.id}:${ml}`);
    el.innerHTML = line?.disc ? `<s class="money">${eur(priceOf(p, ml))}</s><b class="money">${eur(line.total / 100)}</b>` : `<b class="money">${eur(priceOf(p, ml))}</b>`;
    el.closest(".setItem").classList.toggle("off", !ids.includes(p.id));
  }
  syncTrack(box, picked.length);
  const msg = $("[data-set-msg]", box);
  if (msg) msg.innerHTML = picked.length ? setGainMsg(s, picked.length) : "";
}

// v68: rinkinio nuotrauka ir sąrašas susieti - užvedus ant gaminio eilutės, nuotraukoje jis iškyla, kiti pritemsta (ir atvirkščiai)
let setHl = null;
function setHighlight(box, id) {
  if (setHl && setHl !== box) setHighlight(setHl, "");
  setHl = id ? box : null;
  if (box.__hl === id) return;
  box.__hl = id;
  $$(".setShot", box).forEach(x => x.classList.toggle("hl", !!id && x.dataset.shot === id));
  $$("[data-set-stage]", box).forEach(st => st.classList.toggle("hasHl", !!id && !!$(`.setShot[data-shot="${CSS.escape(id)}"]:not(.off)`, st)));
  $$("[data-set-item]", box).forEach(r => r.classList.toggle("hl", r.dataset.setItem === id));
}
document.addEventListener("pointerover", e => {
  if (e.pointerType !== "mouse") return;
  const tx = e.target instanceof Element ? e.target : null;
  const box = tx?.closest(".setPage, .pdKit");
  if (!box) return setHl && setHighlight(setHl, "");
  const el = tx.closest("[data-set-item], .setShot");
  setHighlight(box, el ? el.dataset.setItem || el.dataset.shot : "");
});

// Pradžios puslapis (be kvepalų): kvapo rinkiniai - didelės kortelės su bendra nuotrauka (slenkama eilė)
function discoverHomeHTML() {
  const sets = [...SCENT_SETS().values()];
  if (!sets.length) return "";
  return `${bandHTML(t("dc.sets.name"), t("set.homeLine"), "rinkiniai")}<div class="wrap"><div class="setRail">${sets.slice(0, 10).map(setCardHTML).join("")}</div></div>`;
}

function renderDiscover(kind, id) {
  const root = $("#infoRoot");
  if (kind === "rinkiniai") root.innerHTML = setsHTML();
  if (kind === "rinkinys1") root.innerHTML = setPageHTML(SCENT_SETS().get(id));
  if (kind === "rinkiniai") applySetsGender();
  if (kind === "rinkinys1") syncSetPick($(".setPage", root), { animate: false });
  bindStages(root);
  bindRails(root);
  const s = kind === "rinkinys1" && SCENT_SETS().get(id);
  document.title = `${s ? `${s.name} - ${t("dc.sets.single")}` : t("dc.sets.name")} | ${SET.shop}`;
}
document.addEventListener("click", e => {
  const tx = e.target instanceof Element ? e.target : null;
  if (!tx) return;
  if (ui.view === "info") {
    const g = tx.closest("[data-dc-gender]");
    if (g) return (dcState.gender = g.dataset.dcGender), applySetsGender();
  }
  const add = tx.closest("[data-set-add]");
  if (add) {
    const box = add.closest("[data-set]");
    const s = SCENT_SETS().get(box.dataset.set);
    const picked = $$("[data-set-pick]", box)
      .filter(i => i.checked)
      .map(i => BY_ID.get(i.dataset.setPick))
      .filter(p => p && inStock(p));
    if (!picked.length) return;
    picked.forEach(p => addToCart(p.id, defaultMl(p), 1));
    openMiniCart({ added: t("dc.sets.added", { name: s.name, n: picked.length }) });
  }
});
document.addEventListener("change", e => {
  const el = e.target instanceof Element ? e.target : null;
  if (!el) return;
  if (el.matches("[data-set-pick]")) syncSetPick(el.closest("[data-set]"));
  // Prekės puslapyje, atidarytame iš rinkinio: varnelė „Rinkinyje“
  if (el.matches("[data-set-toggle]")) {
    const s = SCENT_SETS().get(el.dataset.setToggle);
    if (!s) return;
    const cur = new Set(picksOf(s));
    if (el.checked) cur.add(el.value);
    else cur.delete(el.value);
    savePicks(s, [...cur]);
  }
});
