// 31 - „Atrasti“ (v36, vietoj kvepalų mėginukų, atradimų rinkinio ir kvapo testo):
//   rinkiniai            - kvapo rinkiniai: vienas originalo kvapas visomis formomis (žvakė, difuzorius, aliejus, purškiklis…)
//   rinkiniai/<kvapas>   - vieno kvapo rinkinys: pasirenkamos formos (visos pažymėtos), suma ir „Į krepšelį“ vienu paspaudimu
//   originalai           - pagal mėgstamą kvepalą: prekės ženklai (kapsulės), paieška, originalai → kvapo rinkinys / prekė
//   kambariu-gidas       - kvapas kiekvienam kambariui: kambarys → tinkamos formos, kvapų nuotaika, mūsų pasirinkimai
// Duomenys - tik iš katalogo: bendras kvapas products.scent_id (p.scent), originalas p.inspired, šeima, lytis. Kainas
// tikrina serveris (į krepšelį dedamos įprastos prekės). Rodoma ir LT, ir EN (žodynas dc.*).
const DISCOVER_LINKS = [
  ["rinkiniai", "sets", "box"],
  ["originalai", "orig", "search"],
  ["kambariu-gidas", "rooms", "home"]
];
const DISCOVER = { rinkiniai: 1, rinkinys1: 1, originalai: 1, "kambariu-gidas": 1 };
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
      notes: lead.notes,
      tagline: L(lead, "tagline") || "",
      rank: Math.min(...items.map(x => x.rank))
    });
  }
  list.sort((a, b) => a.rank - b.rank);
  setsMemo = { of: PRODUCTS, map: new Map(list.map(s => [s.id, s])) };
  return setsMemo.map;
}
const setTotal = items => items.filter(inStock).reduce((sum, p) => sum + priceOf(p, defaultMl(p)), 0);
const formName = p => TYPE.get(typeOf(p))?.one || TYPE.get(typeOf(p))?.name || "";
// Produkto puslapyje (10-product.js, „Tas pats kvapas kitomis formomis“) - nuoroda į viso kvapo rinkinį
function setLinkHTML(p) {
  const s = p.scent && SCENT_SETS().get(p.scent);
  if (!s) return "";
  return `<a class="dcSetLink" href="rinkiniai/${esc(s.id)}" data-nav><span class="dcSetIco">${glyph("box")}</span><span class="dcSetTxt"><b>${t("dc.sets.full")}</b><small>${esc(tn("dc.forms", s.items.length))} · ${eur(setTotal(s.items))}</small></span>${glyph("chev-right")}</a>`;
}

// ── Bendros dalys ──
const dcHeadHTML = (title, sub, eyebrow = t("nav.discover")) =>
  `<header class="pageHead dcHead"><p class="dcEyebrow">${esc(eyebrow)}</p><h1>${esc(title)}</h1>${sub ? `<p class="pageSub">${esc(nb(sub))}</p>` : ""}</header>`;
const segHTML = (name, items, cur) =>
  `<div class="dcSeg" role="tablist">${items
    .map(([v, label]) => `<button type="button" role="tab" data-${name}="${esc(v)}" aria-selected="${v === cur}">${esc(label)}</button>`)
    .join("")}</div>`;
const genderItems = () => [
  ["all", t("dc.sets.all")],
  ["moterims", GENDER_NAME.moterims],
  ["vyrams", GENDER_NAME.vyrams],
  ["unisex", GENDER_NAME.unisex]
];
// Rinkinio kortelė: trys formų nuotraukos viena ant kitos, originalas, kvapas, formos ir suma
function setCardHTML(s) {
  const { brand, name } = splitInspired(s.inspired);
  const pics = s.items.slice(0, 3);
  return `<a class="dcCard" href="rinkiniai/${esc(s.id)}" data-nav data-gender="${esc(s.gender)}"><span class="dcStack" data-n="${pics.length}">${pics
    .map(p => `<span class="art${p.images?.length ? " hasPhoto" : ""}" style="--tint:${p.look.tint}">${artImg(p)}</span>`)
    .join("")}</span><span class="dcCardTxt">${brand ? `<small>${esc(brand)}</small>` : ""}<b>${esc(s.name)}</b>${name ? `<span class="dcCardOrig">${esc(name)}</span>` : ""}<span class="dcMeta">${esc(
    tn("dc.forms", s.items.length)
  )}<i aria-hidden="true">·</i><span class="money">${eur(setTotal(s.items))}</span></span></span></a>`;
}
const dcState = { gender: "all", brand: "all", room: "svetaine" };

// ── Kvapo rinkiniai ──
function setsHTML() {
  const sets = [...SCENT_SETS().values()];
  return `${dcHeadHTML(t("dc.sets.name"), t("dc.sets.sub"))}
${segHTML("dc-gender", genderItems(), dcState.gender)}
<div class="dcGrid" id="dcSets">${sets.map(setCardHTML).join("")}</div>
<p class="dcEmpty" id="dcSetsNone" hidden>${t("dc.sets.noneGender")}</p>
${dcCrossHTML("rinkiniai")}`;
}
function applySetsGender() {
  const g = dcState.gender;
  let n = 0;
  $$("#dcSets .dcCard").forEach(c => {
    const on = forGender({ gender: c.dataset.gender }, g);
    c.hidden = !on;
    n += on;
  });
  const none = $("#dcSetsNone");
  if (none) none.hidden = n > 0;
  $$("[data-dc-gender]").forEach(b => b.setAttribute("aria-selected", String(b.dataset.dcGender === g)));
}

// ── Vieno kvapo rinkinys ──
function setPageHTML(s) {
  const { brand, name } = splitInspired(s.inspired);
  const fam = familyName(s.family);
  const chips = [s.gender === "unisex" ? t("pd.unisex") : GENDER_NAME[s.gender], fam, tn("dc.forms", s.items.length)].filter(Boolean);
  const row = (lab, list) => (list?.length ? `<div><dt>${lab}</dt><dd>${list.map(n => esc(noteName(n))).join(" · ")}</dd></div>` : "");
  const notes = s.notes ? `${row(t("notes.top"), s.notes.top)}${row(t("notes.heart"), s.notes.heart)}${row(t("notes.base"), s.notes.base)}` : "";
  const more = [...SCENT_SETS().values()].filter(x => x.id !== s.id).sort((a, b) => (b.family === s.family) - (a.family === s.family) || (b.gender === s.gender) - (a.gender === s.gender) || a.rank - b.rank).slice(0, 8);
  return `<nav class="dcCrumbs" aria-label="${t("dc.crumbs")}"><a href="rinkiniai" data-nav>${glyph("chev-left")}${t("dc.sets.name")}</a></nav>
<article class="dcSet" data-set="${esc(s.id)}">
<header class="dcSetHead">${
    s.image ? `<span class="dcOrigPh"><img src="${esc(s.image)}" alt="${esc(s.inspired)}" width="96" height="96" decoding="async" /></span>` : `<span class="dcOrigPh dcMono" aria-hidden="true">${esc((brand || s.name).slice(0, 1))}</span>`
  }<div class="dcSetTitle"><p class="dcEyebrow">${esc(t("dc.sets.single"))}</p><h1>${esc(s.name)}</h1>${
    s.inspired ? `<p class="dcInsp">${esc(t("dc.inspired", { name: [brand, name].filter(Boolean).join(" ") }))}</p>` : ""
  }</div>${s.tagline ? `<p class="dcLead">${esc(s.tagline)}</p>` : ""}<ul class="dcChips">${chips.map(c => `<li>${esc(c)}</li>`).join("")}</ul></header>
<section class="dcPick" aria-labelledby="dcPickH"><h2 id="dcPickH">${t("dc.sets.pick")}</h2><p class="dcHint">${esc(t("dc.sets.pickHint"))}</p>
<ul class="dcForms">${s.items
    .map(p => {
      const sold = !inStock(p);
      const ml = defaultMl(p);
      return `<li class="dcForm${sold ? " sold" : ""}"><label class="dcFormPick"><input type="checkbox" data-set-pick="${esc(p.id)}"${sold ? " disabled" : " checked"} /><span class="art${
        p.images?.length ? " hasPhoto" : ""
      }" style="--tint:${p.look.tint}">${artImg(p)}</span><span class="dcFormTxt"><b>${esc(formName(p))}</b><small>${esc(sizeLabel(ml, p))}</small><span class="money">${
        sold ? t("common.soldOut") : eur(priceOf(p, ml))
      }</span></span><span class="dcTick" aria-hidden="true">${glyph("check")}</span></label><a class="dcFormGo" href="${productUrl(p)}" data-nav aria-label="${esc(t("dc.sets.view", { name: L(p, "name") }))}">${glyph("chev-right")}</a></li>`;
    })
    .join("")}</ul>
<div class="dcBar"><span class="dcSum"><small data-set-count></small><b class="money" data-set-total></b></span><button class="btn primary" type="button" data-set-add>${glyph("bag")}<span>${t("dc.sets.add")}</span></button></div>
</section>
${notes ? `<section class="dcNotes"><h2>${t("pd.scentNotes")}</h2><dl class="dcNoteList">${notes}</dl></section>` : ""}
</article>
${more.length ? `<section class="hsec dcMore">${bandHTML(t("dc.sets.more"), t("dc.sets.moreLine"), "rinkiniai")}<div class="wrap">${railHTML(more.map(setCardHTML).join(""))}</div></section>` : ""}`;
}
function syncSetPick() {
  const box = $(".dcSet");
  if (!box) return;
  const picked = $$("[data-set-pick]", box).filter(i => i.checked).map(i => BY_ID.get(i.dataset.setPick));
  $("[data-set-count]", box).textContent = picked.length ? t("dc.sets.selected", { n: picked.length }) : t("dc.sets.none");
  $("[data-set-total]", box).textContent = eur(picked.reduce((sum, p) => sum + priceOf(p, defaultMl(p)), 0));
  $("[data-set-add]", box).disabled = !picked.length;
}

// ── Pagal mėgstamą kvepalą ──
function originals() {
  const by = new Map();
  for (const p of PRODUCTS) {
    if (isPerfume(p)) continue;
    const insp = inspiredOf(p);
    if (!insp) continue;
    const key = fold(insp);
    const o = by.get(key) || { insp, items: [], image: "", scent: p.scent };
    o.items.push(p);
    if (!o.image && p.inspiredImage) o.image = p.inspiredImage;
    by.set(key, o);
  }
  return [...by.values()]
    .map(o => ({ ...o, ...splitInspired(o.insp), set: o.scent && SCENT_SETS().get(o.scent) }))
    .sort((a, b) => a.brand.localeCompare(b.brand, LANG) || a.name.localeCompare(b.name, LANG));
}
function origHTML() {
  const list = originals();
  const brands = [...new Set(list.map(o => o.brand).filter(Boolean))];
  const groups = brands.map(b => [b, list.filter(o => o.brand === b)]);
  const rowHTML = o => {
    const href = o.set ? `rinkiniai/${o.set.id}` : productUrl(o.items[0]);
    const scentName = o.set?.name || L(o.items[0], "name");
    const from = Math.min(...o.items.map(p => minPrice(p)));
    return `<li><a class="dcOrigRow" href="${href}" data-nav data-q="${esc(fold(`${o.brand} ${o.name} ${scentName}`))}">${
      o.image ? `<span class="dcOrigPh"><img src="${esc(o.image)}" alt="" width="56" height="56" loading="lazy" decoding="async" /></span>` : `<span class="dcOrigPh dcMono" aria-hidden="true">${esc(o.brand.slice(0, 1))}</span>`
    }<span class="dcOrigTxt"><b>${esc(o.name)}</b><small>${esc(scentName)} · ${esc(tn("dc.forms", o.items.length))}</small><span class="dcFrom money">${esc(t("dc.from", { price: eur(from) }))}</span></span>${glyph("chev-right")}</a></li>`;
  };
  return `${dcHeadHTML(t("dc.orig.name"), t("dc.orig.sub"))}
<form class="search dcSearch" role="search" data-dc-search><span aria-hidden="true">${glyph("search")}</span><input type="search" name="q" placeholder="${esc(t("dc.orig.ph"))}" autocomplete="off" enterkeyhint="search" aria-label="${esc(
    t("dc.orig.name")
  )}" /></form>
<div class="dcBrands" role="tablist" aria-label="${t("dc.orig.brands")}">${[["all", t("dc.sets.all")], ...brands.map(b => [b, b])]
    .map(([v, label]) => `<button type="button" role="tab" data-dc-brand="${esc(v)}" aria-selected="${v === dcState.brand}">${esc(label)}</button>`)
    .join("")}</div>
<div class="dcOrigs">${groups.map(([b, os]) => `<section class="dcBrandSec" data-brand="${esc(b)}"><h2>${esc(b)}</h2><ul class="dcOrigList">${os.map(rowHTML).join("")}</ul></section>`).join("")}</div>
<p class="dcEmpty" id="dcOrigNone" hidden>${t("dc.orig.none")} <a class="linkBtn" href="visos-prekes" data-nav>${t("shop.all.title")}</a></p>
${dcCrossHTML("originalai")}`;
}
function applyOrigFilter() {
  const q = fold(($("[data-dc-search] input")?.value || "").trim());
  const b = dcState.brand;
  let n = 0;
  $$(".dcBrandSec").forEach(sec => {
    let k = 0;
    $$(".dcOrigRow", sec).forEach(r => {
      const on = (b === "all" || sec.dataset.brand === b) && (!q || r.dataset.q.includes(q));
      r.parentElement.hidden = !on;
      k += on;
    });
    sec.hidden = !k;
    n += k;
  });
  $("#dcOrigNone").hidden = n > 0;
  $$("[data-dc-brand]").forEach(x => x.setAttribute("aria-selected", String(x.dataset.dcBrand === b)));
}

// ── Kvapas kiekvienam kambariui ──
const KITCHEN_ICO =
  '<path d="M4 11h16v2.5a6 6 0 0 1-6 6h-4a6 6 0 0 1-6-6V11z"/><path d="M2.5 11h19M9 7.5c-.6-.8.6-1.6 0-2.4M12 7.5c-.6-.8.6-1.6 0-2.4M15 7.5c-.6-.8.6-1.6 0-2.4"/>';
const ROOMS = [
  { id: "svetaine", ico: "sofa", types: ["difuzoriai", "zvakes", "vaskai", "aromalempos"], fams: ["medienos", "ambros", "gurmaniski"] },
  { id: "miegamasis", ico: "bed", types: ["purskikliai", "zvakes", "aliejai"], fams: ["geliu", "ambros"] },
  { id: "vonia", ico: "bath", types: ["difuzoriai", "purskikliai"], fams: ["sviezi", "geliu"] },
  { id: "virtuve", ico: "kitchen", types: ["purskikliai", "vaskai", "zvakes"], fams: ["sviezi", "gurmaniski"] },
  { id: "darbo", ico: "laptop", types: ["elektriniai-difuzoriai", "aliejai", "difuzoriai"], fams: ["sviezi", "medienos"] },
  { id: "prieskambaris", ico: "door", types: ["difuzoriai", "purskikliai"], fams: ["sviezi", "medienos", "geliu"] }
];
const roomIco = k => (k === "kitchen" ? `<svg class="sIco" viewBox="0 0 24 24" aria-hidden="true">${KITCHEN_ICO}</svg>` : storyIco(k));
function roomPicks(r) {
  const inTypes = PRODUCTS.filter(p => r.types.includes(typeOf(p)) && inStock(p));
  const order = (a, b) => r.types.indexOf(typeOf(a)) - r.types.indexOf(typeOf(b)) || a.rank - b.rank;
  const best = inTypes.filter(p => r.fams.includes(p.family)).sort(order);
  // Po vieną kiekvienos formos pirmiausia - kad pasirinkimuose būtų visos tinkamos formos
  const seen = new Set();
  const first = best.filter(p => !seen.has(typeOf(p)) && seen.add(typeOf(p)));
  const rest = [...best, ...inTypes.sort(order)].filter((p, i, a) => !first.includes(p) && a.indexOf(p) === i);
  return [...first, ...rest].slice(0, 8);
}
function roomPanelHTML(r) {
  const types = r.types.filter(id => PRODUCTS.some(p => typeOf(p) === id));
  const fams = r.fams.filter(id => FAMILY.has(id));
  const picks = roomPicks(r);
  const all = `visos-prekes?tipas=${types.join(",")}`;
  return `<div class="dcRoomHead"><span class="dcRoomIco">${roomIco(r.ico)}</span><div><h2>${t(`dc.room.${r.id}`)}</h2><p>${esc(nb(t(`dc.room.${r.id}.tip`)))}</p></div></div>
<div class="dcFits">
<section><h3>${t("dc.rooms.formats")}</h3><ul class="dcFitList">${types
    .map(id => `<li><a href="${id}" data-nav><b>${esc(TYPE.get(id).name)}</b><small>${esc(t(`dc.why.${id}`))}</small>${glyph("chev-right")}</a></li>`)
    .join("")}</ul></section>
${fams.length ? `<section><h3>${t("dc.rooms.families")}</h3><ul class="dcChips dcFamChips">${fams.map(id => `<li><a href="visos-prekes?seima=${id}&tipas=${types.join(",")}" data-nav>${esc(familyName(id))}</a></li>`).join("")}</ul></section>` : ""}
</div>
${picks.length ? `<section class="hsec dcPicks">${bandHTML(t("dc.rooms.picks"), t(`dc.room.${r.id}`), all)}<div class="wrap">${railHTML(picks.map(p => cardHTML(p, { heart: false, top: true })).join(""))}</div></section>` : ""}`;
}
function roomsHTML() {
  const r = ROOMS.find(x => x.id === dcState.room) || ROOMS[0];
  return `${dcHeadHTML(t("dc.rooms.name"), t("dc.rooms.sub"))}
<div class="dcRooms" role="tablist" aria-label="${t("dc.rooms.name")}">${ROOMS.map(
    x => `<button type="button" role="tab" data-dc-room="${x.id}" aria-selected="${x.id === r.id}"><span class="dcRoomIco">${roomIco(x.ico)}</span><span>${esc(t(`dc.room.${x.id}`))}</span></button>`
  ).join("")}</div>
<div class="dcRoom" id="dcRoom" aria-live="polite">${roomPanelHTML(r)}</div>
${dcCrossHTML("kambariu-gidas")}`;
}
function setRoom(id, { push = false } = {}) {
  const r = ROOMS.find(x => x.id === id);
  if (!r) return;
  dcState.room = id;
  $$("[data-dc-room]").forEach(b => b.setAttribute("aria-selected", String(b.dataset.dcRoom === id)));
  const box = $("#dcRoom");
  box.innerHTML = roomPanelHTML(r);
  bindRails(box);
  const url = absUrl(`kambariu-gidas?kambarys=${id}`);
  if (push && url !== location.href) history.replaceState(history.state, "", url);
}

// Kiti du „Atrasti“ būdai - puslapio apačioje (vienas kelias veda į kitą)
function dcCrossHTML(cur) {
  const others = DISCOVER_LINKS.filter(([href]) => href !== cur);
  return `<section class="dcCross"><h2>${t("dc.cross")}</h2><div class="dcCrossList">${others
    .map(([href, k, ico]) => `<a href="${href}" data-nav><span class="dcCrossIco">${glyph(ico)}</span><span><b>${t(`dc.${k}.name`)}</b><small>${esc(t(`dc.home.${k}`))}</small></span>${glyph("chev-right")}</a>`)
    .join("")}</div></section>`;
}

// Pradžios puslapis (be kvepalų): „Atrasti“ - trys didelės kortelės su tikromis nuotraukomis
function discoverHomeHTML() {
  const sets = [...SCENT_SETS().values()];
  if (!sets.length) return "";
  const s0 = sets[0];
  const origs = originals().filter(o => o.image).slice(0, 3);
  const room = roomPicks(ROOMS[0]).slice(0, 3);
  const art = p => `<span class="art${p.images?.length ? " hasPhoto" : ""}" style="--tint:${p.look.tint}">${artImg(p)}</span>`;
  const card = (href, k, pics) =>
    `<a class="dcHomeCard" href="${href}" data-nav><span class="dcStack" data-n="${pics.length}">${pics.join("")}</span><span class="dcHomeTxt"><b>${t(`dc.${k}.name`)}</b><small>${esc(
      nb(t(`dc.home.${k}`))
    )}</small><span class="dcGo">${t("dc.open")}${glyph("chev-right")}</span></span></a>`;
  return `${bandHTML(t("nav.discover"), t("dc.home.line"), "")}<div class="wrap"><div class="dcHomeGrid">${card("rinkiniai", "sets", s0.items.slice(0, 3).map(art))}${card(
    "originalai",
    "orig",
    origs.map(o => `<span class="art dcOrigArt"><img src="${esc(o.image)}" alt="" loading="lazy" decoding="async" /></span>`)
  )}${card("kambariu-gidas", "rooms", room.map(art))}</div></div>`;
}

function renderDiscover(kind, id) {
  const root = $("#infoRoot");
  if (kind === "rinkiniai") root.innerHTML = setsHTML();
  if (kind === "rinkinys1") root.innerHTML = setPageHTML(SCENT_SETS().get(id));
  if (kind === "originalai") root.innerHTML = origHTML();
  if (kind === "kambariu-gidas") {
    const want = urlParams().get("kambarys");
    if (ROOMS.some(r => r.id === want)) dcState.room = want;
    root.innerHTML = roomsHTML();
  }
  if (kind === "rinkiniai") applySetsGender();
  if (kind === "originalai") applyOrigFilter();
  if (kind === "rinkinys1") syncSetPick();
  bindRails(root);
  const s = kind === "rinkinys1" && SCENT_SETS().get(id);
  document.title = `${s ? `${s.name} - ${t("dc.sets.single")}` : t({ rinkiniai: "dc.sets.name", originalai: "dc.orig.name", "kambariu-gidas": "dc.rooms.name" }[kind])} | ${SET.shop}`;
}
document.addEventListener("click", e => {
  const tx = e.target instanceof Element ? e.target : null;
  if (!tx || ui.view !== "info") return;
  const g = tx.closest("[data-dc-gender]");
  if (g) return (dcState.gender = g.dataset.dcGender), applySetsGender();
  const b = tx.closest("[data-dc-brand]");
  if (b) {
    dcState.brand = b.dataset.dcBrand;
    applyOrigFilter();
    return b.scrollIntoView({ block: "nearest", inline: "center", behavior: reduceMotion() ? "auto" : "smooth" });
  }
  const r = tx.closest("[data-dc-room]");
  if (r) return setRoom(r.dataset.dcRoom, { push: true });
  const add = tx.closest("[data-set-add]");
  if (add) {
    const box = add.closest(".dcSet");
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
  if (e.target instanceof Element && e.target.matches("[data-set-pick]")) syncSetPick();
});
document.addEventListener("input", e => {
  if (e.target instanceof Element && e.target.closest("[data-dc-search]")) applyOrigFilter();
});
document.addEventListener("submit", e => {
  if (e.target instanceof Element && e.target.matches("[data-dc-search]")) {
    e.preventDefault();
    $("[data-dc-search] input")?.blur();
  }
});
