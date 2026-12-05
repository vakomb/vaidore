// 31 - Kvapo rinkiniai (v40; vietoj v36 „Atrasti“ - „Pagal originalą“ ir „Kambarių gidas“ pašalinti, seni adresai nukreipiami):
//   rinkiniai            - visi rinkiniai: kortelė = viena bendra rinkinio nuotrauka, kvapas, originalas, kaina su nuolaida
//   rinkiniai/<kvapas>   - rinkinys: bendra nuotrauka (sudedama iš tikrų produktų nuotraukų), varnelės, pakopinė nuolaida
//                          (2 · 3 · 4 · 5 formos), kaina su perbraukta sena, „Į krepšelį“; prekė atsidaro su „‹ Atgal į rinkinį“
// Bendra nuotrauka: produktų nuotraukos (baltas fonas, ingredientai jau nuotraukoje) sudedamos viena šalia kitos su
// mix-blend-mode: multiply - baltas fonas susilieja, lieka vientisa studijinė kompozicija. Aukščiausios formos - centre,
// kitos - šonuose, šiek tiek toliau (mažesnės, aukščiau). Nuėmus varnelę produktas sklandžiai dingsta, kiti persitvarko
// (layoutStage). Veikia automatiškai visiems kvapams ir naujiems produktams - be atskirų nuotraukų.
// Nuolaidos - nuolaidų variklis (promo.js, 33-promo.js); kainas ir nuolaidas apmokant perskaičiuoja serveris.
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
    { codes: promoCodes(), market: MARKET.code }
  );
  return { full: pc.subtotal / 100, total: pc.total / 100, save: pc.discount / 100, pct: pc.subtotal ? Math.round((100 * pc.discount) / pc.subtotal) : 0, lines: pc.lines };
}
// Rinkinio pakopos (nuolaida „Kvapo rinkinys“ - kind tiers, group scent); be jos - be pakopų
const setTiersPromo = () => PROMOS().find(p => p.kind === "tiers" && p.rule.group === "scent" && promoLive(p, { codes: promoCodes() })) || null;
function maxSetPct(s) {
  const p = setTiersPromo();
  return p ? tierFor(p, s.items.filter(inStock).length)?.pct || 0 : 0;
}

// ── Bendra rinkinio nuotrauka ──
// Formos aukštis kompozicijoje: aukščiausios - centre
const SHOT_H = { "automobiliu-kvapai": 2, purskikliai: 5, difuzoriai: 4, "elektriniai-difuzoriai": 4, kvepalai: 3, zvakes: 3, aromalempos: 3, vaskai: 2, aliejai: 1 };
// k formų: dėžutės plotis (stage pločio dalis), žingsnis (dėžutės dalis)
const SHOT_W = [0, 0.62, 0.52, 0.46, 0.41, 0.38, 0.35, 0.32];
const SHOT_STEP = [0, 0, 0.66, 0.6, 0.55, 0.5, 0.48, 0.46];
// fit (v60, rinkinio pasiūlymas prekės puslapyje): visa kompozicija telpa į plotį - kraštinės formos nenukerpamos
// v72n: fit scenos aukštis - pagal visų rinkinio gaminių kompoziciją (be tuščių tarpų viršuje ir apačioje); santykis
// nepriklauso nuo pločio, todėl nustatomas iškart HTML (aspect-ratio) ir nesikeičia nuėmus varnelę
const shotSpan = k => 2 * ((k - 1) / 2) * (SHOT_STEP[k] || 0.44) + 1 - 0.04 * (k - 1); // kompozicijos plotis dėžutės dalimis
const fitBox = k => Math.min(1.06 / shotSpan(k), 0.6); // 1,06 - baltos paraštės nuotraukose
const fitRatio = k => fitBox(Math.max(k, 1)) * 0.96;
function shotLayout(items, W, H, fit = false, tight = false) {
  const k = items.length;
  if (!k) return new Map();
  const span = shotSpan(k);
  const box = tight ? Math.min(W * fitBox(k), H / 0.96) : fit ? Math.min((W * 1.06) / span, H * 0.92) : Math.min(W * (SHOT_W[k] || 0.3), H * 0.98);
  const step = box * (SHOT_STEP[k] || 0.44);
  const slots = Array.from({ length: k }, (_, j) => j - (k - 1) / 2).sort((a, b) => Math.abs(a) - Math.abs(b) || b - a);
  const tall = [...items].sort((a, b) => (SHOT_H[typeOf(b)] || 3) - (SHOT_H[typeOf(a)] || 3) || typeIx(a) - typeIx(b));
  const out = new Map();
  tall.forEach((p, j) => {
    const c = slots[j];
    const size = box * (1 - 0.08 * Math.abs(c));
    const y = tight ? H / 2 - size / 2 - Math.abs(c) * 0.03 * box : H * 0.52 - size / 2 - Math.abs(c) * 0.035 * H;
    out.set(p.id, { x: W / 2 + c * step - size / 2, y, size, z: 10 - Math.round(Math.abs(c) * 2) });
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
  const pos = shotLayout(on, W, H, stage.hasAttribute("data-shot-fit"), stage.hasAttribute("data-shot-tight"));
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
function setStageHTML(s, { all = false, eager = false, link = true, fit = false, tight = false } = {}) {
  const shot = p => {
    const img = p.images?.[0] ? `<img ${imgAttrs(p.images[0], "(min-width: 1024px) 240px, 33vw")} alt="" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" />` : artSVG(p);
    return link
      ? `<a class="setShot" data-shot="${esc(p.id)}" href="${setHref(s, p)}" data-nav tabindex="-1" aria-hidden="true" title="${esc(formName(p))}">${img}</a>`
      : `<span class="setShot" data-shot="${esc(p.id)}" aria-hidden="true">${img}</span>`;
  };
  return `<div class="setStage" data-set-stage="${esc(s.id)}"${all ? " data-all" : ""}${tight ? ` data-shot-fit data-shot-tight style="aspect-ratio:1 / ${fitRatio(s.items.length).toFixed(3)}"` : fit ? " data-shot-fit" : ""} role="img" aria-label="${esc(t("set.stageAlt", { name: s.name, list: s.items.map(formName).join(", ") }))}">${s.items.map(shot).join("")}</div>`;
}

// ── Rinkinio kortelė (sąrašas, pradžia, kiti rinkiniai) ──
function setCardHTML(s) {
  const lead = s.items.find(x => x.inspiredImage) || s.items[0];
  const pr = setPrice(s.items);
  const max = maxSetPct(s);
  const n = s.items.filter(inStock).length;
  return `<a class="setCard" href="rinkiniai/${esc(s.id)}" data-nav data-gender="${esc(s.gender)}">${setStageHTML(s, { all: true, link: false })}<span class="setCardTxt">${
    inspiredOf(lead) ? `<span class="setCardInsp">${inspiredHTML(lead, "card")}</span>` : ""
  }<b class="setCardName">${esc(s.name)}</b><span class="setCardMeta">${esc(tn("dc.forms", n))}${max ? `<i aria-hidden="true">·</i><span class="setCardSave">${esc(t("set.upTo", { pct: max }))}</span>` : ""}</span><span class="setCardPrice">${
    pr.save ? `<s class="money">${eur(pr.full)}</s>` : ""
  }<b class="money">${eur(pr.total)}</b></span></span></a>`;
}
// Prekės puslapyje (10-product.js) - viso kvapo rinkinio pasiūlymas (v60): atskiras blokas po straipsniu, ne sąrašo
// eilutė. Viršuje - bendra studijinė nuotrauka (visi gaminiai kartu), apačioje - juodas satinas su auksinėmis linijomis
// (kaip skyrių juostos): „Kvapo rinkinys“, kvapo pavadinimas, vienas sakinys, kas įeina (varnelė, gaminys, talpa), kaina (su nuolaida -
// sena perbraukta, „-N %“ - prie „Kvapo rinkinys“) ir „Peržiūrėti rinkinį“. Visur ta pati sandara: nuotrauka viršuje (kompozicija telpa visa -
// data-shot-fit), satinas apačioje; kompiuteryje - per visą turinio plotį (kaip natų blokas), panoraminė nuotrauka, apačioje
// kairėje pavadinimas, dešinėje - kas įeina, eilutėje žemiau - kaina ir mygtukas. Rodomas, kai turimi bent 2 gaminiai.
function setLinkHTML(p) {
  const s = p.scent && SCENT_SETS().get(p.scent);
  if (!s) return "";
  const items = s.items.filter(inStock);
  if (items.length < 2) return "";
  const pr = setPrice(items);
  const count = tn("kit.all", items.length);
  const lead = t(items.some(x => typeOf(x) === "automobiliu-kvapai") ? "kit.leadCar" : "kit.lead");
  const aria = `${t("dc.sets.single")} ${s.name}. ${count}, ${eur(pr.total)}. ${t("kit.cta")}`;
  // v72o: „Aromato rinkinys“, pavadinimas ir sakinys - virš nuotraukos, centre (atskiros antraštės virš bloko nebėra)
  return `<section class="pdKit"><a class="pdKitIn dcSetLink" href="rinkiniai/${esc(s.id)}" data-nav aria-label="${esc(aria)}"><span class="pdKitIntro"><span class="pdKitEye">${esc(t("dc.sets.single"))}${
    pr.save ? `<em>${esc(t("kit.off", { pct: pr.pct }))}</em>` : ""
  }</span><span class="pdKitName" role="heading" aria-level="2">${esc(s.name)}</span><span class="pdKitLead">${esc(nb(lead))}</span></span><span class="pdKitStage">${setStageHTML(s, {
    all: true,
    link: false,
    tight: true
  })}</span><span class="pdKitBody"><span class="pdKitList">${items
    .map(x => `<span class="pdKitLi">${glyph("check")}<span>${esc(formName(x))}</span><small>${esc(sizeLabel(defaultMl(x), x))}</small></span>`)
    .join("")}</span><span class="pdKitFoot"><span class="pdKitPrice"><small>${esc(count)}</small><span class="pdKitSum">${
    pr.save ? `<s class="money">${eur(pr.full)}</s>` : ""
  }<b class="money">${eur(pr.total)}</b></span></span><span class="pdKitCta">${esc(t("kit.cta"))}${glyph("arrow-right")}</span></span></span></a></section>`;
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
function tiersNoteHTML() {
  const p = setTiersPromo();
  if (!p) return "";
  return `<ol class="setLadder setLadderSm" aria-label="${esc(t("set.tiers"))}">${p.rule.tiers
    .map(x => `<li><b>${esc(tn("set.items", x.n))}</b><span>-${x.pct} %</span></li>`)
    .join("")}</ol>`;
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
  const pr = setPrice(s.items);
  const item = p => {
    const sold = !inStock(p);
    const ml = defaultMl(p);
    const line = pr.lines.find(l => l.key === `${p.id}:${ml}`);
    return `<li class="setItem${sold ? " sold" : ""}" data-set-item="${esc(p.id)}"><label class="setCheck" aria-label="${esc(t("set.pickAria", { name: formName(p) }))}"><input type="checkbox" data-set-pick="${esc(p.id)}"${
      sold ? " disabled" : picked.includes(p.id) ? " checked" : ""
    } /><span class="setBox" aria-hidden="true">${glyph("check")}</span></label><a class="setItemGo" href="${setHref(s, p)}" data-nav><span class="setThumb">${artImg(p)}</span><span class="setItemTxt"><b>${esc(formName(p))}</b><small>${esc(
      sold ? t("common.soldOut") : sizeLabel(ml, p)
    )}</small></span><span class="setItemPrice" data-set-price="${esc(p.id)}">${sold ? "" : `${line?.disc ? `<s class="money">${eur(priceOf(p, ml))}</s>` : ""}<b class="money">${eur((line?.total ?? priceOf(p, ml) * 100) / 100)}</b>`}</span>${glyph(
      "chev-right"
    )}</a></li>`;
  };
  const p0 = setTiersPromo();
  const n = s.items.filter(inStock).length;
  const tiers = p0 ? p0.rule.tiers.filter(x => x.n <= n) : [];
  return `<article class="setPage" data-set="${esc(s.id)}">
<nav class="setCrumbs" aria-label="${t("dc.crumbs")}"><a href="rinkiniai" data-nav>${glyph("chev-left")}<span>${t("dc.sets.name")}</span></a></nav>
<header class="setHead pdHead"><p class="setEyebrow">${esc(t("dc.sets.single"))}</p><h1 class="pdH1 setTitle">${esc(s.name)}</h1>${
    inspiredOf(lead) ? `<p class="pdInsp">${inspiredHTML(lead, "pd")}</p>` : ""
  }</header>
<div class="setHero">${setStageHTML(s, { eager: true, tight: true })}</div>
<div class="setPanel">
${
  tiers.length
    ? `<div class="setTiers"><ol class="setLadder" aria-label="${esc(t("set.tiers"))}">${tiers
        .map(x => `<li data-tier="${x.n}"><b>${esc(tn("set.items", x.n))}</b><span>-${x.pct} %</span></li>`)
        .join("")}</ol><p class="setTierMsg" data-set-msg aria-live="polite"></p></div>`
    : ""
}
<section class="setPick" aria-labelledby="setPickH"><h2 id="setPickH" class="setH2">${t("set.pick")}</h2>
<ul class="setItems">${s.items.map(item).join("")}</ul></section>
<div class="setBar" data-set-bar><div class="setSum"><small data-set-count></small><span class="setTotal"><s class="money" data-set-full></s><b class="money" data-set-total></b></span><span class="setSave" data-set-save></span></div><button class="btn primary setAdd" type="button" data-set-add>${glyph("bag")}<span>${t(
    "dc.sets.add"
  )}</span></button></div>
${notesBlock ? `<div class="setNotes">${notesBlock}</div>` : ""}
</div>
</article>
${more.length ? `<section class="hsec setMore">${bandHTML(t("dc.sets.more"), t("dc.sets.moreLine"), "rinkiniai")}<div class="wrap"><div class="setRail">${more.map(setCardHTML).join("")}</div></div></section>` : ""}`;
}
function syncSetPick({ animate = true } = {}) {
  const box = $(".setPage");
  if (!box) return;
  const s = SCENT_SETS().get(box.dataset.set);
  const ids = $$("[data-set-pick]", box)
    .filter(i => i.checked)
    .map(i => i.dataset.setPick);
  savePicks(s, ids);
  const picked = ids.map(id => BY_ID.get(id));
  const pr = setPrice(picked);
  const stage = $(".setHero [data-set-stage]", box);
  if (stage) {
    stage.__picked = ids;
    stage.classList.toggle("still", !animate);
    layoutStage(stage, ids);
  }
  $("[data-set-count]", box).textContent = picked.length ? tn("set.selected", picked.length) : t("dc.sets.none");
  $("[data-set-full]", box).textContent = pr.save ? eur(pr.full) : "";
  $("[data-set-total]", box).textContent = eur(pr.total);
  $("[data-set-save]", box).textContent = pr.save ? t("set.save", { sum: eur(pr.save), pct: pr.pct }) : "";
  $("[data-set-add]", box).disabled = !picked.length;
  // Kiekvienos formos kaina (su nuolaida - pagal dabartinį pasirinkimą)
  for (const p of s.items) {
    const el = $(`[data-set-price="${CSS.escape(p.id)}"]`, box);
    if (!el || !inStock(p)) continue;
    const ml = defaultMl(p);
    const line = pr.lines.find(l => l.key === `${p.id}:${ml}`);
    el.innerHTML = line?.disc ? `<s class="money">${eur(priceOf(p, ml))}</s><b class="money">${eur(line.total / 100)}</b>` : `<b class="money">${eur(priceOf(p, ml))}</b>`;
    el.closest(".setItem").classList.toggle("off", !ids.includes(p.id));
  }
  // Pakopos: pasiekta - juoda, kita - kontūrinė; žinutė - dabartinė nuolaida ir kiek trūksta iki kitos
  const promo = setTiersPromo();
  const msg = $("[data-set-msg]", box);
  if (promo && msg) {
    const now = tierFor(promo, picked.length);
    const nx = nextTier(promo, picked.length);
    const avail = s.items.filter(inStock).length;
    $$("[data-tier]", box).forEach(li => {
      const n = Number(li.dataset.tier);
      li.classList.toggle("on", !!now && n === now.n);
      li.classList.toggle("done", n <= picked.length);
      li.classList.toggle("next", !!nx && n === nx.n);
    });
    msg.innerHTML = [
      now ? `<b>${esc(t("set.tierNow", { pct: now.pct }))}</b>` : "",
      nx && nx.n <= avail ? esc(tn("set.tierNext", nx.n - picked.length, { pct: nx.pct })) : now ? esc(t("set.tierMax")) : ""
    ]
      .filter(Boolean)
      .join(" · ");
  }
}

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
  if (kind === "rinkinys1") syncSetPick({ animate: false });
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
    const box = add.closest(".setPage");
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
  if (el.matches("[data-set-pick]")) syncSetPick();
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
