// 17 - Nuolaidos (v40): atskiras skyrius admin/nuolaidos - visos parduotuvės nuolaidos ir marketingas (lentelė promotions).
//   admin/nuolaidos                 sąrašas: galioja dabar · suplanuotos · išjungtos · pasibaigusios (panaudojimai, kodai)
//   admin/nuolaidos/nauja[/<šab.>]  šablonai → forma (kvapo rinkinys, daugiau - pigiau, skirtingi kvapai, %, €, perki N,
//                                   dovana prie pirkinio, nemokamas pristatymas, nuolaidos kodas)
//   admin/nuolaidos/<id>            forma: užrašas pirkėjui (LT / EN), taisyklė pagal rūšį, kam taikoma, sąlygos
//                                   (kodas, datos, panaudojimų riba, krepšelio suma, sumuojama), kopijuoti, ištrinti
// Skaičiuoja supabase/functions/_shared/promo.js (tas pats kodas parduotuvėje ir serveryje - kainas tikrina serveris);
// peržiūra - VD.promoDesc (tas pats tekstas, kurį mato pirkėjas). Migracija 20261201100000_promotions.sql.
const promoState = { rows: [], at: 0, missing: false };
const PROMO_KIND_NAME = {
  tiers: "Pakopos pagal kiekį",
  bundle: "Perki N",
  percent: "Nuolaida %",
  amount: "Nuolaida €",
  gift: "Dovana prie pirkinio",
  ship: "Nemokamas pristatymas"
};
// Šablonai naujai nuolaidai: pavadinimas, pavyzdys, pradinė eilutė
const PROMO_TPL = [
  {
    id: "rinkinys",
    ico: "drop",
    name: "Kvapo rinkinys",
    line: "To paties kvapo formos: 2 - -5 %, 3 - -10 %, 4 - -15 %, 5 - -20 %",
    row: { kind: "tiers", name: "Kvapo rinkinys", label: "Kvapo rinkinys", i18n: { en: { label: "Scent set" } }, rule: { group: "scent", distinct: "product", tiers: [{ n: 2, pct: 5 }, { n: 3, pct: 10 }, { n: 4, pct: 15 }, { n: 5, pct: 20 }] } }
  },
  {
    id: "rinkinio-pristatymas",
    ico: "truck",
    name: "Nemokamas pristatymas rinkiniui",
    line: "Krepšelyje 3 to paties kvapo gaminiai - pristatymas nemokamas",
    row: { kind: "ship", name: "Nemokamas pristatymas rinkiniui", label: "Pristatymas rinkiniui", i18n: { en: { label: "Free delivery on sets" } }, rule: { setMin: 3 } }
  },
  {
    id: "kiekis",
    ico: "percent",
    name: "Daugiau - pigiau",
    line: "Perkant 2 prekes -5 %, 3 - -10 % (pasirinktai kategorijai)",
    row: { kind: "tiers", name: "Daugiau - pigiau", label: "Daugiau - pigiau", i18n: { en: { label: "Buy more, save more" } }, rule: { tiers: [{ n: 2, pct: 5 }, { n: 3, pct: 10 }] } }
  },
  {
    id: "skirtingi",
    ico: "spark",
    name: "Skirtingi kvapai",
    line: "Pvz. 3 skirtingų kvapų žvakės -15 %",
    row: { kind: "tiers", name: "3 skirtingų kvapų žvakės", label: "Žvakių trio", i18n: { en: { label: "Candle trio" } }, rule: { target: { types: ["zvakes"] }, distinct: "scent", tiers: [{ n: 3, pct: 15 }] } }
  },
  { id: "procentai", ico: "percent", name: "Nuolaida %", line: "Pvz. visiems difuzoriams -10 %", row: { kind: "percent", name: "Nuolaida", label: "Nuolaida", i18n: { en: { label: "Sale" } }, rule: { pct: 10 } } },
  { id: "suma", ico: "card", name: "Nuolaida €", line: "Pvz. -5 € nuo 40 € krepšelio", row: { kind: "amount", name: "-5 € nuo 40 €", label: "-5 € krepšeliui", min_total: 40, i18n: { en: { label: "€5 off" } }, rule: { amount: 5 } } },
  {
    id: "perki",
    ico: "box",
    name: "Perki N",
    line: "Perki 3 - pigiausia nemokamai, 2 už 20 €, 2 - 5 € pigiau",
    row: { kind: "bundle", name: "3 už 2", label: "3 už 2", i18n: { en: { label: "3 for 2" } }, rule: { n: 3, reward: "free" } }
  },
  {
    id: "dovana",
    ico: "gift",
    name: "Dovana prie pirkinio",
    line: "Pvz. žvakė + difuzorius - aliejus dovanų (kvapą renkasi pirkėjas)",
    row: { kind: "gift", name: "Aliejus dovanų", label: "Aliejus dovanų", i18n: { en: { label: "Free oil" } }, rule: { needs: ["zvakes", "difuzoriai"], choices: { types: ["aliejai"] }, qty: 1 } }
  },
  { id: "pristatymas", ico: "truck", name: "Nemokamas pristatymas", line: "Pvz. nuo 25 € arba savaitgalį", row: { kind: "ship", name: "Nemokamas pristatymas", label: "Nemokamas pristatymas", min_total: 25, i18n: { en: { label: "Free delivery" } }, rule: {} } },
  {
    id: "kodas",
    ico: "tag",
    name: "Nuolaidos kodas",
    line: "Pvz. VAIDORE10 - -10 % visam krepšeliui (pirkėjas įveda krepšelyje)",
    row: { kind: "percent", name: "Kodas VAIDORE10", label: "Nuolaidos kodas", code: "VAIDORE10", stack: true, i18n: { en: { label: "Promo code" } }, rule: { pct: 10 } }
  }
];
const promoIco = r => (r.kind === "tiers" && r.rule?.group === "scent" ? "drop" : r.kind === "ship" && r.rule?.setMin ? "truck" : r.code ? "tag" : { tiers: "percent", bundle: "box", percent: "percent", amount: "card", gift: "gift", ship: "truck" }[r.kind] || "tag");
const prTypeName = id => VD.TYPES.find(t => t.id === id)?.name || id;
// Aprašymas kaip parduotuvėje; skaičius ir „%“ / „€“ - nelaužomi
const prDesc = p => VD.promoDesc(p).replace(/(\d) (%|€)/g, "$1\u00a0$2");
const promoNorm = r => VD.normPromo({ ...r, used: r.used || 0 });

async function loadPromos(force = false) {
  if (!force && promoState.rows.length && Date.now() - promoState.at < 30000) return promoState.rows;
  try {
    promoState.rows = (await sbRest("promotions?select=*&order=sort.asc,created_at.asc")) || [];
    promoState.missing = false;
  } catch (err) {
    if (!/promotions|does not exist|schema cache|404/i.test(String(err?.message || err))) throw err;
    promoState.rows = [];
    promoState.missing = true;
  }
  promoState.at = Date.now();
  return promoState.rows;
}
// Būsena sąrašui: grupė ir tekstas
function promoStatus(r) {
  const p = promoNorm(r);
  const now = Date.now();
  if (!p) return { g: "off", text: "Netinkama", tone: "" };
  if (!p.on) return { g: "off", text: "Išjungta", tone: "" };
  if (p.ends && now > p.ends) return { g: "ended", text: "Pasibaigė", tone: "" };
  if (p.limit != null && p.used >= p.limit) return { g: "ended", text: "Išnaudota", tone: "" };
  if (p.starts && now < p.starts) return { g: "soon", text: `Nuo ${fmtDate(p.starts)}`, tone: "amber" };
  return { g: "live", text: p.code ? "Su kodu" : "Galioja", tone: "green" };
}
const PROMO_GROUPS = [
  ["live", "Galioja dabar"],
  ["soon", "Suplanuotos"],
  ["off", "Išjungtos"],
  ["ended", "Pasibaigusios"]
];

async function renderPromos(main, param, seq) {
  if (isSplit()) {
    const { list, detail, fresh } = splitPanes(main, "promos");
    if (fresh) {
      list.innerHTML = promosListHTML(true);
      hydrateIcons(list);
      await loadPromos(true);
      if (stale(seq)) return;
      paintPromos();
    } else markCurrent(list, param ? `admin/nuolaidos/${param.split("/")[0]}` : "");
    if (!param) {
      detail.innerHTML = detailEmpty("percent", "Pasirinkite nuolaidą arba sukurkite naują");
      hydrateIcons(detail);
      return;
    }
    return renderPromoParam(detail, param, seq);
  }
  if (param) return renderPromoParam(main, param, seq);
  main.innerHTML = promosListHTML(true);
  hydrateIcons(main);
  await loadPromos(true);
  if (stale(seq)) return;
  paintPromos();
}
function renderPromoParam(box, param, seq) {
  const [a, b] = param.split("/");
  if (a === "nauja" && !b) return renderPromoTemplates(box);
  if (a === "nauja") return renderPromoEdit(box, "", seq, b);
  return renderPromoEdit(box, a, seq);
}
function promosListHTML(skeleton) {
  return pageHTML({
    title: "Nuolaidos",
    back: hubBack(),
    titleId: !isSplit() || !A.param,
    actions: barLink("plus", "Nauja nuolaida", "admin/nuolaidos/nauja"),
    body: `<div id="promoList">${skeleton ? loading(5) : ""}</div><p class="igFoot">Kainas su nuolaidomis apmokant perskaičiuoja serveris - pirkėjas visada moka tiek, kiek matė krepšelyje.</p>`
  });
}
function paintPromos() {
  const box = $("#promoList");
  if (!box) return;
  if (promoState.missing) {
    box.innerHTML = emptyBox("Nuolaidų lentelės dar nėra", "Reikia duomenų bazės migracijos 20261201100000_promotions.sql.");
    return;
  }
  const cur = isSplit() && A.sec === "nuolaidos" ? A.param.split("/")[0] : "";
  const rows = promoState.rows.map(r => ({ r, st: promoStatus(r) }));
  const html = PROMO_GROUPS.map(([g, head]) => {
    const list = rows.filter(x => x.st.g === g);
    if (!list.length) return "";
    return groupHTML(
      list
        .map(({ r, st }) => {
          const p = promoNorm(r);
          const used = r.used ? `${r.used}${p?.limit != null ? ` / ${p.limit}` : ""} ${r.used === 1 ? "kartą" : "k."}` : "";
          const sub = [PROMO_KIND_NAME[r.kind] || r.kind, r.code ? `kodas ${r.code}` : "", used ? `panaudota ${used}` : ""].filter(Boolean).join(" · ");
          return `<a class="axRow axRow2 prRow" href="admin/nuolaidos/${esc(r.id)}" data-nav data-promo-row="${esc(r.id)}"${cur === r.id ? ' aria-current="page"' : ""}><span class="axIco prIco" data-tone="${st.g === "live" ? "red" : st.g === "soon" ? "orange" : "gray"}">${glyph(promoIco(r))}</span><span class="axRowTxt"><b>${esc(
            r.label || r.name || PROMO_KIND_NAME[r.kind]
          )}</b><small>${esc(p ? prDesc(p) : sub)}</small><small class="prMeta">${esc(sub)}</small></span>${st.tone ? `<span class="axVal">${pillHTML(st.text, st.tone)}</span>` : `<span class="axVal admMuted">${esc(st.text)}</span>`}<span class="axChev">${glyph("chev-right")}</span></a>`;
        })
        .join(""),
      { head }
    );
  }).join("");
  box.innerHTML =
    html ||
    emptyBox(
      "Nuolaidų dar nėra",
      "Kvapo rinkiniai, kiekio pakopos, dovanos, nemokamas pristatymas, nuolaidų kodai.",
      `<a class="btn primary" href="admin/nuolaidos/nauja" data-nav>${glyph("plus")}Nauja nuolaida</a>`
    );
  hydrateIcons(box);
}

// ── Nauja nuolaida: šablonai ──
function renderPromoTemplates(box) {
  const back = isSplit() ? null : { href: "admin/nuolaidos", label: "Nuolaidos" };
  box.innerHTML = pageHTML({
    title: "Nauja nuolaida",
    back,
    sub: "Pasirinkite rūšį - viską galėsite pakeisti.",
    body: groupHTML(PROMO_TPL.map(x => navRow({ href: `admin/nuolaidos/nauja/${x.id}`, ico: x.ico, title: esc(x.name), sub: esc(x.line) })).join(""), { cls: "prTpl" }),
    cls: "axNarrow"
  });
  hydrateIcons(box);
}

// ── Nuolaidos forma ──
const PR_NEW = () => ({ on: true, kind: "percent", name: "", label: "", code: "", min_total: 0, starts_at: null, ends_at: null, usage_limit: null, used: 0, stack: false, sort: 0, rule: {}, i18n: {} });
// datetime-local ↔ ISO (vietos laikas)
const toLocalInput = iso => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const fromLocalInput = v => (v ? new Date(v).toISOString() : null);

async function renderPromoEdit(box, id, seq, tpl = "") {
  const isNew = !id;
  const back = isSplit() ? null : { href: "admin/nuolaidos", label: "Nuolaidos" };
  box.innerHTML = pageHTML({ title: isNew ? "Nauja nuolaida" : "Nuolaida", back, body: loading(6), cls: "axNarrow" });
  let x;
  if (isNew) {
    if (!promoState.at) await loadPromos();
    const t = PROMO_TPL.find(y => y.id === tpl) || PROMO_TPL[3];
    x = { ...PR_NEW(), ...JSON.parse(JSON.stringify(t.row)) };
    if (x.code && promoState.rows.some(r => (r.code || "").toUpperCase() === x.code)) x.code = "";
  } else {
    const rows = await sbRest(`promotions?select=*&id=eq.${encodeURIComponent(id)}`).catch(() => null);
    if (stale(seq)) return;
    x = rows?.[0];
    if (!x) {
      box.innerHTML = pageHTML({ title: "Nuolaida nerasta", back, body: emptyBox("Tokios nuolaidos nėra", "Galbūt ji ištrinta.", `<a class="btn primary" href="admin/nuolaidos" data-nav>Visos nuolaidos</a>`) });
      return;
    }
  }
  if (stale(seq)) return;
  const ed = { d: { ...x, rule: { ...(x.rule || {}) }, i18n: { ...(x.i18n || {}) } }, isNew, id: x.id || "" };
  box.innerHTML = pageHTML({
    title: isNew ? "Nauja nuolaida" : x.label || x.name || "Nuolaida",
    back,
    actions: saveBtn({ form: "promoForm", label: isNew ? "Sukurti" : "Išsaugoti", always: isNew }),
    body: `<form class="admForm" id="promoForm" novalidate></form>`,
    cls: "axNarrow"
  });
  hydrateIcons(box);
  const form = $("#promoForm", box);
  const paint = () => {
    form.innerHTML = promoFormHTML(ed);
    hydrateIcons(form);
  };
  paint();
  const preview = () => {
    const pv = $("#prPrev", form);
    if (pv) {
      pv.innerHTML = promoPreviewHTML(ed.d);
      hydrateIcons(pv);
    }
  };
  form.addEventListener("input", e => {
    A.dirty = true;
    if (e.target.matches("[data-pp-q]")) return promoPickResults(form, ed, e.target.dataset.ppQ, e.target.value);
    readPromo(form, ed);
    preview();
  });
  form.addEventListener("change", e => {
    A.dirty = true;
    readPromo(form, ed);
    // Rūšis, apdovanojimas, grupė - keičia formos laukus
    if (["kind", "r_reward", "r_group"].includes(e.target.name)) {
      if (e.target.name === "kind") ed.d.rule = promoKindRule(e.target.value, ed.d.rule);
      paint();
    } else preview();
  });
  form.addEventListener("click", e => {
    const t = e.target instanceof Element ? e.target : null;
    if (!t) return;
    const scope = t.closest("[data-pr-scope]");
    if (scope) {
      readPromo(form, ed);
      ed.scope = scope.dataset.prScope;
      if (ed.scope === "all") ed.d.rule = { ...ed.d.rule, target: {} };
      A.dirty = true;
      return paint();
    }
    if (t.closest("[data-tier-add]")) {
      readPromo(form, ed);
      const tiers = ed.d.rule.tiers || [];
      const last = tiers[tiers.length - 1] || { n: 1, pct: 0 };
      ed.d.rule.tiers = [...tiers, { n: last.n + 1, pct: Math.min(100, last.pct + 5) }];
      A.dirty = true;
      return paint();
    }
    const rm = t.closest("[data-tier-rm]");
    if (rm) {
      readPromo(form, ed);
      ed.d.rule.tiers = (ed.d.rule.tiers || []).filter((_, i) => i !== Number(rm.dataset.tierRm));
      A.dirty = true;
      return paint();
    }
    const pick = t.closest("[data-pp-add]");
    if (pick) {
      readPromo(form, ed);
      const key = pick.dataset.ppAdd;
      const ids = promoPickIds(ed.d, key);
      if (!ids.includes(pick.dataset.id)) setPromoPickIds(ed.d, key, [...ids, pick.dataset.id]);
      A.dirty = true;
      paint();
      $(`[data-pp-q="${key}"]`, form)?.focus();
      return;
    }
    const prm = t.closest("[data-pp-rm]");
    if (prm) {
      readPromo(form, ed);
      setPromoPickIds(ed.d, prm.dataset.ppRm, promoPickIds(ed.d, prm.dataset.ppRm).filter(v => v !== prm.dataset.id));
      A.dirty = true;
      return paint();
    }
    if (t.closest("[data-promo-copy]")) return copyPromo(ed);
    if (t.closest("[data-promo-del]")) return deletePromo(ed);
  });
  form.addEventListener("submit", e => {
    e.preventDefault();
    busy($('.axSave[form="promoForm"]', box), () => savePromo(ed, form));
  });
}
// Pakeitus rūšį - pradinės tos rūšies reikšmės (kam taikoma - lieka)
// v68: Rinkodara → „Kvapo rinkiniai“ - rinkinio nuolaida (pakopos) ir nemokamas pristatymas rinkiniui: būsena, greitas
// kelias į nuolaidą arba jos sukūrimas iš šablono (18-hubs.js)
function setHubHTML(rows) {
  if (!rows) return "";
  const tiers = rows.find(r => r.kind === "tiers" && r.rule?.group === "scent");
  const ship = rows.find(r => r.kind === "ship" && Number(r.rule?.setMin) >= 2);
  const pill = r => {
    const st = promoStatus(r);
    return pillHTML(st.text, st.tone);
  };
  const add = (href, title, sub) => `<a class="axRow axAddRow" href="${href}" data-nav>${glyph("plus")}<span class="axRowTxt"><b>${esc(title)}</b><small>${esc(sub)}</small></span></a>`;
  const tierRow = tiers
    ? navRow({ href: `admin/nuolaidos/${esc(tiers.id)}`, ico: "drop", tone: "red", title: esc(tiers.label || "Kvapo rinkinys"), sub: esc((tiers.rule?.tiers || []).map(x => `${x.n} - -${x.pct} %`).join(" · ")), value: pill(tiers) })
    : add("admin/nuolaidos/nauja/rinkinys", "Rinkinio nuolaida", "Kuo daugiau to paties kvapo gaminių - tuo didesnė nuolaida");
  const shipRow = ship
    ? navRow({ href: `admin/nuolaidos/${esc(ship.id)}`, ico: "truck", tone: "red", title: esc(ship.label || "Pristatymas rinkiniui"), sub: esc(`Nemokamas, kai krepšelyje ${ship.rule.setMin} to paties kvapo gaminiai`), value: pill(ship) })
    : add("admin/nuolaidos/nauja/rinkinio-pristatymas", "Nemokamas pristatymas rinkiniui", "Pvz. nuo 3 to paties kvapo gaminių");
  return groupHTML(`${tierRow}${shipRow}`, { head: "Kvapo rinkiniai", foot: "Rodoma rinkinių puslapiuose, prekės puslapio rinkinyje ir krepšelyje. Išjungus - rinkiniai lieka, tik be nuolaidos." });
}
function promoKindRule(kind, old = {}) {
  const target = old.target || {};
  if (kind === "tiers") return { target, tiers: old.tiers?.length ? old.tiers : [{ n: 2, pct: 5 }, { n: 3, pct: 10 }] };
  if (kind === "bundle") return { target, n: old.n || 3, reward: "free" };
  if (kind === "percent") return { target, pct: old.pct || 10 };
  if (kind === "amount") return { target, amount: old.amount || 5 };
  if (kind === "gift") return { needs: old.needs || ["zvakes"], choices: old.choices || { types: ["aliejai"] }, qty: 1 };
  return { target };
}
const hasTarget = t => !!t && ["types", "cats", "scents", "products", "exclude"].some(k => t[k]?.length);
function promoPickIds(d, key) {
  const r = d.rule || {};
  if (key === "products") return r.target?.products || [];
  if (key === "exclude") return r.target?.exclude || [];
  if (key === "gift") return r.choices?.products || [];
  return [];
}
function setPromoPickIds(d, key, ids) {
  const r = (d.rule ||= {});
  if (key === "gift") r.choices = { ...(r.choices || {}), products: ids };
  else r.target = { ...(r.target || {}), [key]: ids };
}
// Prekių pasirinkimas: pasirinktos + paieška
function promoPickHTML(key, ids, ph) {
  const prods = ids.map(id => VD.CAT.products.find(p => p.id === id) || { id, name: id, look: {}, images: [] });
  return `<div class="prPick" data-pp="${key}">${prods
    .map(
      p => `<div class="axRow prPicked">${thumb(p)}<span class="axRowTxt"><b>${esc(p.name)}</b><small>${esc(prTypeName(p.type || "kvepalai"))}</small></span><button class="roundBtn" type="button" data-pp-rm="${key}" data-id="${esc(p.id)}" aria-label="Pašalinti ${esc(
        p.name
      )}">${glyph("x")}</button></div>`
    )
    .join("")}${searchHTML(`pp-${key}`, ph, "", ph).replace('type="search"', `type="search" data-pp-q="${key}"`)}<div class="prPickRes" data-pp-res="${key}" hidden></div></div>`;
}
function promoPickResults(form, ed, key, q) {
  const box = $(`[data-pp-res="${key}"]`, form);
  if (!box) return;
  const f = fold(q.trim());
  const have = new Set(promoPickIds(ed.d, key));
  const hits = f ? VD.CAT.products.filter(p => !have.has(p.id) && fold([p.name, p.inspired || "", prTypeName(p.type || "kvepalai")].join(" ")).includes(f)).slice(0, 8) : [];
  box.hidden = !f;
  box.innerHTML = hits.length
    ? hits.map(p => `<button class="axRow" type="button" data-pp-add="${key}" data-id="${esc(p.id)}">${thumb(p)}<span class="axRowTxt"><b>${esc(p.name)}</b><small>${esc(prTypeName(p.type || "kvepalai"))}</small></span><span class="axAddIco">${glyph("plus")}</span></button>`).join("")
    : `<p class="axRowNote">Nieko nerasta</p>`;
  hydrateIcons(box);
}
const prChips = (name, items, on) => `<div class="admChipList">${items.map(([v, l]) => chipCheck(name, v, on.includes(v), l)).join("")}</div>`;
const typeItems = () => VD.TYPES.map(t => [t.id, t.name]);
const prNum = (name, label, value, { unit = "", ph = "", mode = "decimal" } = {}) =>
  fieldHTML(label, `<span class="prUnit"><input name="${name}" inputmode="${mode}" value="${esc(value == null ? "" : dec(value))}" placeholder="${esc(ph)}" />${unit ? `<i>${esc(unit)}</i>` : ""}</span>`);
const prSwitch = (name, label, on) => `<label class="axField axSwitchRow"><span>${label}</span><input type="checkbox" name="${name}" class="admSwitchInp"${attr(on, "checked")} /></label>`;
const prOpt = (v, label, cur) => `<option value="${esc(v)}"${sel(String(cur ?? "") === String(v))}>${esc(label)}</option>`;

function promoPreviewHTML(d) {
  const p = promoNorm(d);
  if (!p) return "";
  const st = promoStatus(d);
  const label = d.label || d.name || PROMO_KIND_NAME[d.kind];
  return `<ul class="promoNotes prPrevNote"><li><div><span class="promoIco" aria-hidden="true">${glyph(p.kind === "gift" ? "gift" : "tag")}</span><span><b>${esc(label)}</b><small>${esc(prDesc(p))}</small></span></div></li></ul><p class="prPrevMeta">${pillHTML(
    st.text,
    st.tone
  )}${p.code ? `<span class="prCode">${esc(p.code)}</span>` : ""}${!d.id ? "" : `<span>Panaudota ${d.used || 0}${p.limit != null ? ` iš ${p.limit}` : ""}</span>`}</p>`;
}
function promoFormHTML(ed) {
  const d = ed.d;
  const r = d.rule || {};
  const kind = d.kind;
  const isSet = kind === "tiers" && r.group === "scent";
  if (ed.scope == null) ed.scope = hasTarget(r.target) ? "some" : "all";
  const tg = r.target || {};
  const scents = (VD.CAT.scents || []).filter(s => s.name).map(s => [s.id, s.name]).sort((a, b) => a[1].localeCompare(b[1], "lt"));
  const cats = (VD.CAT.categories || []).map(c => [c.id, c.name]);
  // Taisyklė pagal rūšį
  let rule = "";
  if (kind === "tiers") {
    const tiers = r.tiers || [];
    rule = `${groupHTML(
      `${prSwitch("r_group", "Kvapo rinkinys - to paties kvapo formos", isSet)}${
        isSet
          ? ""
          : fieldHTML(
              "Skaičiuoti",
              `<select name="r_distinct">${prOpt("", "Visus vienetus", r.distinct)}${prOpt("product", "Skirtingas prekes", r.distinct)}${prOpt("scent", "Skirtingus kvapus", r.distinct)}</select>`
            )
      }`,
      { head: "Taisyklė", foot: isSet ? "Kiekvienas kvapo rinkinys skaičiuojamas atskirai: kuo daugiau skirtingų to paties kvapo formų krepšelyje, tuo didesnė nuolaida joms." : "" }
    )}
<h2 class="igHead">Pakopos</h2><div class="ig prTiers">${tiers
      .map(
        (x, i) =>
          `<div class="prTier" data-tier="${i}"><span class="prTierN"><input name="t_n_${i}" inputmode="numeric" value="${esc(x.n)}" aria-label="Kiekis" /><i>${isSet ? "formos" : "vnt."}</i></span><span class="prTierArrow" aria-hidden="true">→</span><span class="prTierP"><b>-</b><input name="t_pct_${i}" inputmode="decimal" value="${esc(
            dec(x.pct)
          )}" aria-label="Nuolaida, %" /><i>%</i></span><button class="roundBtn" type="button" data-tier-rm="${i}" aria-label="Pašalinti pakopą"${attr(tiers.length < 2, "disabled")}>${glyph("x")}</button></div>`
      )
      .join("")}<button class="axRow axAddRow" type="button" data-tier-add>${glyph("plus")}<span class="axRowTxt"><b>Pridėti pakopą</b></span></button></div><p class="igFoot">Taikoma didžiausia pasiekta pakopa.</p>`;
  } else if (kind === "bundle") {
    rule = groupHTML(
      `${prNum("r_n", "Kiek prekių grupėje", r.n || 3, { unit: "vnt.", mode: "numeric" })}${fieldHTML(
        "Skaičiuoti",
        `<select name="r_distinct">${prOpt("", "Bet kurias", r.distinct)}${prOpt("product", "Skirtingas prekes", r.distinct)}${prOpt("scent", "Skirtingus kvapus", r.distinct)}</select>`
      )}${fieldHTML(
        "Nauda",
        `<select name="r_reward">${prOpt("free", "Pigiausia - nemokamai", r.reward)}${prOpt("pct", "Grupei - % nuolaida", r.reward)}${prOpt("amount", "Grupei - € pigiau", r.reward)}${prOpt("price", "Grupė už fiksuotą kainą", r.reward)}</select>`
      )}${(r.reward || "free") === "free" ? "" : prNum("r_value", r.reward === "pct" ? "Nuolaida" : r.reward === "price" ? "Grupės kaina" : "Pigiau", r.value, { unit: r.reward === "pct" ? "%" : "€" })}`,
      { head: "Taisyklė", foot: "Kartojasi: 6 prekės - dvi grupės. Pigiausios prekės parenkamos automatiškai." }
    );
  } else if (kind === "percent") {
    rule = groupHTML(`${prNum("r_pct", "Nuolaida", r.pct, { unit: "%" })}${prNum("r_minQty", "Nuo kiekio", r.minQty || "", { unit: "vnt.", ph: "1", mode: "numeric" })}`, { head: "Taisyklė" });
  } else if (kind === "amount") {
    rule = groupHTML(`${prNum("r_amount", "Nuolaida", r.amount, { unit: "€" })}${prNum("r_minQty", "Nuo kiekio", r.minQty || "", { unit: "vnt.", ph: "1", mode: "numeric" })}`, {
      head: "Taisyklė",
      foot: "Suma paskirstoma tinkamoms prekėms proporcingai jų kainai."
    });
  } else if (kind === "gift") {
    rule = `<h2 class="igHead">Reikia nupirkti</h2><div class="ig"><div class="admChecks">${prChips("needs", typeItems(), r.needs || [])}</div></div><p class="igFoot">Kiekvienos pažymėtos kategorijos - bent po vieną prekę.</p>
<h2 class="igHead">Dovana</h2><div class="ig"><div class="admChecks"><span>Kategorija</span>${prChips("ch_types", typeItems(), r.choices?.types || [])}</div>${prNum("r_qty", "Kiek dovanų", r.qty || 1, {
      unit: "vnt.",
      mode: "numeric"
    })}</div>
<h2 class="igHead">Arba tik šios prekės</h2>${promoPickHTML("gift", r.choices?.products || [], "Rasti prekę dovanai")}<p class="igFoot">Dovaną (ir jos kvapą) pirkėjas pasirenka krepšelyje - ji kainuoja 0 €.</p>`;
  } else
    // v68: „Nemokamas pristatymas rinkiniui“ - tik kai krepšelyje yra N skirtingų to paties kvapo gaminių
    rule = `${groupHTML(prNum("r_setMin", "Tik rinkiniui: nuo", r.setMin || "", { unit: "gamin.", ph: "Bet koks krepšelis", mode: "numeric" }), {
      head: "Taisyklė",
      foot: r.setMin
        ? `Pristatymas nemokamas, kai krepšelyje yra bent ${r.setMin} skirtingi to paties kvapo gaminiai (pvz. žvakė, difuzorius ir purškiklis JADORE). Parduotuvėje rodoma rinkinių puslapiuose, prekės puslapio rinkinyje ir krepšelyje.`
        : `Pristatymas nemokamas, kai krepšelyje yra tinkamų prekių${d.min_total ? " ir pasiekta minimali suma" : ""}. Įrašius skaičių - tik kvapo rinkiniui.`
    })}`;
  const target =
    kind === "gift"
      ? ""
      : `<h2 class="igHead">Kam taikoma</h2><div class="axSeg prScope" role="tablist"><button type="button" role="tab" data-pr-scope="all" aria-selected="${ed.scope === "all"}">Visoms prekėms</button><button type="button" role="tab" data-pr-scope="some" aria-selected="${
          ed.scope === "some"
        }">Pasirinktoms</button></div>${
          ed.scope === "some"
            ? `<div class="ig"><div class="admChecks"><span>Kategorijos</span>${prChips("tg_types", typeItems(), tg.types || [])}</div>${
                cats.length ? `<div class="admChecks"><span>Kolekcijos</span>${prChips("tg_cats", cats, tg.cats || [])}</div>` : ""
              }${scents.length ? `<div class="admChecks"><span>Kvapai</span>${prChips("tg_scents", scents, tg.scents || [])}</div>` : ""}</div>
<h2 class="igHead">Tik šios prekės</h2>${promoPickHTML("products", tg.products || [], "Rasti prekę")}
<h2 class="igHead">Išskyrus</h2>${promoPickHTML("exclude", tg.exclude || [], "Rasti prekę")}<p class="igFoot">Pažymėtos sąlygos taikomos kartu (pvz. „Žvakės“ + kvapas „JADORE“).</p>`
            : ""
        }`;
  return `<p class="formErr axErr" role="alert" hidden></p>
<div class="prPrev" id="prPrev">${promoPreviewHTML(d)}</div>
${groupHTML(
  `${prSwitch("on", "Įjungta", d.on !== false)}${fieldHTML("Rūšis", `<select name="kind">${Object.entries(PROMO_KIND_NAME).map(([v, l]) => prOpt(v, l, kind)).join("")}</select>`)}${fieldHTML(
    "Užrašas",
    `<input name="label" maxlength="40" value="${esc(d.label || "")}" placeholder="Kvapo rinkinys" />`
  )}${fieldHTML("Užrašas EN", `<input name="label_en" maxlength="40" value="${esc(d.i18n?.en?.label || "")}" placeholder="Scent set" />`)}${fieldHTML(
    "Vidinis pavadinimas",
    `<input name="name" maxlength="80" value="${esc(d.name || "")}" placeholder="Nebūtina" />`
  )}`,
  { head: "Nuolaida", foot: "Užrašą pirkėjas mato prekės puslapyje, krepšelyje ir Stripe sąskaitoje. Aprašymas sudaromas automatiškai." }
)}
${rule}
${target}
${groupHTML(
  `${fieldHTML("Kodas", `<input name="code" maxlength="40" value="${esc(d.code || "")}" placeholder="Be kodo - visiems" autocapitalize="characters" autocomplete="off" spellcheck="false" />`)}${prNum(
    "min_total",
    "Krepšelis nuo",
    d.min_total || "",
    { unit: "€", ph: "0" }
  )}${fieldHTML("Pradžia", `<input type="datetime-local" name="starts_at" value="${esc(toLocalInput(d.starts_at))}" />`)}${fieldHTML(
    "Pabaiga",
    `<input type="datetime-local" name="ends_at" value="${esc(toLocalInput(d.ends_at))}" />`
  )}${prNum("usage_limit", "Panaudojimų riba", d.usage_limit ?? "", { unit: "k.", ph: "Neribota", mode: "numeric" })}${prSwitch("stack", "Sumuojama su kitomis", !!d.stack)}`,
  {
    head: "Sąlygos",
    foot: "Su kodu nuolaida galioja tik jį įvedus krepšelyje. Kiekvienai prekei taikoma viena naudingiausia nuolaida; „Sumuojama“ - taikoma papildomai (pvz. kodas). Riba - apmokėtų užsakymų skaičius."
  }
)}
${
  ed.isNew
    ? ""
    : groupHTML(
        `<button class="axRow" type="button" data-promo-copy><span class="axRowTxt"><b class="axLink">Kopijuoti</b></span></button><button class="axRow danger" type="button" data-promo-del><span class="axRowTxt"><b>Ištrinti nuolaidą</b></span></button>`
      )
}`;
}
// Formos laukai → ed.d (tik esami formoje laukai)
function readPromo(form, ed) {
  const d = ed.d;
  const f = form.elements;
  const val = n => (f[n] ? f[n].value : undefined);
  const chips = n => $$(`input[name="${n}"]:checked`, form).map(i => i.value);
  const has = n => !!$(`input[name="${n}"]`, form);
  if (f.on) d.on = f.on.checked;
  if (f.kind) d.kind = val("kind");
  if (f.label) d.label = val("label").trim();
  if (f.label_en) d.i18n = { ...(d.i18n || {}), en: { ...(d.i18n?.en || {}), label: val("label_en").trim() } };
  if (f.name) d.name = val("name").trim();
  if (f.code) d.code = val("code").trim().toUpperCase().replace(/\s+/g, "");
  if (f.min_total) d.min_total = num(val("min_total")) || 0;
  if (f.starts_at) d.starts_at = fromLocalInput(val("starts_at"));
  if (f.ends_at) d.ends_at = fromLocalInput(val("ends_at"));
  if (f.usage_limit) d.usage_limit = val("usage_limit").trim() === "" ? null : Math.max(0, Math.round(num(val("usage_limit")) || 0));
  if (f.stack) d.stack = f.stack.checked;
  const r = (d.rule = { ...(d.rule || {}) });
  if (f.r_group) r.group = f.r_group.checked ? "scent" : "";
  if (r.group === "scent") r.distinct = "product";
  else if (f.r_distinct) r.distinct = val("r_distinct");
  const tierRows = $$("[data-tier]", form);
  if (tierRows.length) r.tiers = tierRows.map(row => ({ n: Math.max(1, Math.round(num($('input[name^="t_n_"]', row).value) || 1)), pct: Math.min(100, Math.max(0, num($('input[name^="t_pct_"]', row).value) || 0)) }));
  if (f.r_n) r.n = Math.max(2, Math.round(num(val("r_n")) || 2));
  if (f.r_reward) r.reward = val("r_reward");
  if (f.r_value) r.value = num(val("r_value")) || 0;
  if (f.r_pct) r.pct = Math.min(100, Math.max(0, num(val("r_pct")) || 0));
  if (f.r_amount) r.amount = num(val("r_amount")) || 0;
  if (f.r_minQty) r.minQty = Math.max(0, Math.round(num(val("r_minQty")) || 0));
  if (f.r_qty) r.qty = Math.max(1, Math.round(num(val("r_qty")) || 1));
  if (f.r_setMin) r.setMin = Math.max(0, Math.round(num(val("r_setMin")) || 0));
  if (has("needs")) r.needs = chips("needs");
  if (has("ch_types")) r.choices = { ...(r.choices || {}), types: chips("ch_types") };
  if (has("tg_types")) r.target = { ...(r.target || {}), types: chips("tg_types"), cats: chips("tg_cats"), scents: chips("tg_scents") };
  return d;
}
// Į bazę - tik tos rūšies taisyklės laukai, be tuščių sąrašų
function promoRowOut(d) {
  const r = d.rule || {};
  const tg = Object.fromEntries(Object.entries(r.target || {}).filter(([, v]) => Array.isArray(v) && v.length));
  const keep = {
    tiers: { target: tg, group: r.group || "", distinct: r.group === "scent" ? "product" : r.distinct || "", tiers: (r.tiers || []).filter(x => x.pct > 0).sort((a, b) => a.n - b.n) },
    bundle: { target: tg, n: r.n || 3, distinct: r.distinct || "", reward: r.reward || "free", value: r.value || 0 },
    percent: { target: tg, pct: r.pct || 0, minQty: r.minQty || 0 },
    amount: { target: tg, amount: r.amount || 0, minQty: r.minQty || 0 },
    gift: { needs: r.needs || [], choices: { types: r.choices?.types || [], products: r.choices?.products || [] }, qty: r.qty || 1 },
    ship: r.setMin ? { target: tg, setMin: r.setMin } : { target: tg }
  }[d.kind];
  const en = (d.i18n?.en?.label || "").trim();
  const i18n = { ...(d.i18n || {}) };
  if (en) i18n.en = { ...(i18n.en || {}), label: en };
  else if (i18n.en) {
    const { label, ...rest } = i18n.en;
    if (Object.keys(rest).length) i18n.en = rest;
    else delete i18n.en;
  }
  return {
    on: d.on !== false,
    kind: d.kind,
    name: d.name || d.label || PROMO_KIND_NAME[d.kind],
    label: d.label || "",
    code: d.code || null,
    min_total: d.min_total || 0,
    starts_at: d.starts_at || null,
    ends_at: d.ends_at || null,
    usage_limit: d.usage_limit ?? null,
    stack: !!d.stack,
    rule: keep || {},
    i18n
  };
}
function promoErrors(d, row) {
  const e = [];
  const r = row.rule;
  if (!row.label) e.push("Įrašykite užrašą pirkėjui");
  if (d.kind === "tiers" && !r.tiers.length) e.push("Pridėkite bent vieną pakopą su nuolaida");
  if (d.kind === "tiers" && new Set(r.tiers.map(x => x.n)).size !== r.tiers.length) e.push("Pakopų kiekiai neturi kartotis");
  if (d.kind === "percent" && !(r.pct > 0)) e.push("Įrašykite nuolaidą procentais (1-100)");
  if (d.kind === "amount" && !(r.amount > 0)) e.push("Įrašykite nuolaidos sumą eurais");
  if (d.kind === "bundle" && r.reward !== "free" && !(r.value > 0)) e.push("Įrašykite grupės naudą (%, € arba kainą)");
  if (d.kind === "bundle" && r.reward === "pct" && r.value > 100) e.push("Nuolaida - ne daugiau 100 %");
  if (d.kind === "gift" && !r.needs.length) e.push("Pažymėkite, ką reikia nupirkti");
  if (d.kind === "ship" && r.setMin === 1) e.push("Rinkinys - nuo 2 gaminių (arba palikite tuščią - bet koks krepšelis)");
  if (d.kind === "gift" && !r.choices.types.length && !r.choices.products.length) e.push("Pasirinkite dovaną - kategoriją arba prekes");
  if (row.code && !/^[A-Z0-9_-]{3,40}$/.test(row.code)) e.push("Kodas - 3-40 raidžių, skaičių, „-“ arba „_“ (be tarpų ir lietuviškų raidžių)");
  if (row.code && promoState.rows.some(x => x.id !== d.id && (x.code || "").toUpperCase() === row.code)) e.push("Toks kodas jau naudojamas kitoje nuolaidoje");
  if (row.starts_at && row.ends_at && row.ends_at <= row.starts_at) e.push("Pabaiga turi būti vėliau nei pradžia");
  return e;
}
async function savePromo(ed, form) {
  const seq0 = A.seq;
  readPromo(form, ed);
  const row = promoRowOut(ed.d);
  const errors = promoErrors(ed.d, row);
  showFormErr(form, errors);
  if (errors.length) return;
  if (ed.isNew) {
    const [saved] = (await sbRest("promotions", { method: "POST", body: { ...row, sort: promoState.rows.length + 1 }, prefer: "return=representation" })) || [];
    if (saved) promoState.rows = [...promoState.rows, saved];
    paintPromos();
    await catalogChanged("Nuolaida sukurta");
    if (saved) return navigate(`admin/nuolaidos/${saved.id}`, { replace: true });
    return;
  }
  await sbRest(`promotions?id=eq.${encodeURIComponent(ed.id)}`, { method: "PATCH", body: row });
  const i = promoState.rows.findIndex(r => r.id === ed.id);
  if (i >= 0) promoState.rows[i] = { ...promoState.rows[i], ...row };
  paintPromos();
  await catalogChanged("Nuolaida išsaugota");
  if (!stale(seq0)) render(`nuolaidos/${ed.id}`);
}
async function copyPromo(ed) {
  if (A.dirty && !(await askConfirm("Neišsaugoti pakeitimai nebus nukopijuoti.", { title: "Kopijuoti nuolaidą?", ok: "Kopijuoti" }))) return;
  try {
    const src = promoState.rows.find(r => r.id === ed.id) || ed.d;
    const row = { ...promoRowOut({ ...src, rule: src.rule || {}, i18n: src.i18n || {} }), on: false, code: null, name: `${src.name || src.label} (kopija)`, sort: promoState.rows.length + 1 };
    const [saved] = (await sbRest("promotions", { method: "POST", body: row, prefer: "return=representation" })) || [];
    if (!saved) return;
    promoState.rows = [...promoState.rows, saved];
    A.dirty = false;
    paintPromos();
    toast("Nukopijuota - kopija išjungta, kol jos neįjungsite", { icon: "check", ms: 3600 });
    navigate(`admin/nuolaidos/${saved.id}`);
  } catch (err) {
    toast(errText(err), { icon: "info", ms: 4200 });
  }
}
async function deletePromo(ed) {
  const used = ed.d.used || 0;
  const ok = await askConfirm(
    `„${ed.d.label || ed.d.name}“ bus ištrinta - parduotuvėje nebegalios.${used ? " Jau apmokėtiems užsakymams tai neturi įtakos. Jei norite tik sustabdyti - išjunkite." : ""}`,
    { title: "Ištrinti nuolaidą?", ok: "Ištrinti", danger: true }
  );
  if (!ok) return;
  try {
    await sbRest(`promotions?id=eq.${encodeURIComponent(ed.id)}`, { method: "DELETE" });
    promoState.rows = promoState.rows.filter(r => r.id !== ed.id);
    A.dirty = false;
    paintPromos();
    await catalogChanged("Nuolaida ištrinta");
    navigate("admin/nuolaidos", { replace: true });
  } catch (err) {
    toast(errText(err), { icon: "info", ms: 4200 });
  }
}
