// 22 - Rinkos (v71): vaidore.lt (LT), vaidore.com (EU), vaidore.co.uk (UK), vaidore.pl (PL, v73) ir naujos - be programavimo.
// Lentelės: markets (rinka: domenas, kalbos, šalys, valiuta, PVM, kainų taisyklė, PASKELBTAS turinys content),
// market_drafts (JUODRAŠTIS - mato tik administratorius), market_products (prekės matomumas ir kainos rinkai), promotions.markets.
// Turinys - tie patys nustatymų raktai (MK_CONTENT_KEYS - market.js): pradžia (skaidrės, skyriai, plytelės, juosta, istorija),
// pristatymas, apmokėjimas, rekvizitai, teisiniai tekstai, SEO, laiškai. Esami redaktoriai (Vitrina, Nustatymai) dirba su
// pasirinkta rinka (?rinka=<kodas>, juosta viršuje): saugoma į juodraštį, „Paskelbti“ - juodraštis tampa matomas parduotuvėje.
// Bendri laukai (parduotuvės pavadinimas, mėginukų rinkinys…) tuose pačiuose ekranuose saugomi visoms rinkoms.
//   admin/rinkos                  rinkų sąrašas, „Nauja rinka“
//   admin/rinkos/<kodas>          rinka: būsena, skyriai, veiksmai (peržiūra, kopijuoti iš kitos, paskelbti)
//   admin/rinkos/<kodas>/<dalis>  bendra · pradzia · prekes · nuolaidos · pristatymas · apmokejimas · turinys · seo · marketingas
const MK_LS = "vaidore_admin_mk_v1";
const MKX = { ok: null, raw: [], list: [], drafts: {}, t: 0, p: null };
const MK_EDIT = new Set([...(VD.MK_CONTENT_KEYS || []), "i18n"]);
// Rinkos pasirinkimas rodomas tik ekranuose, kuriuose yra rinkos laukų
const MK_PAGE_KEYS = new Set([
  "vitrina:skaidres",
  "vitrina:skyriai",
  "vitrina:plyteles",
  "vitrina:juosta",
  "vitrina:istorija",
  "nustatymai:parduotuve",
  "nustatymai:pristatymas",
  "nustatymai:meginukai",
  "nustatymai:imone",
  "nustatymai:apmokejimas",
  "nustatymai:vertimai",
  "nustatymai:vertimai-pl"
]);
const MK_LANG = { lt: "Lietuvių", en: "English", pl: "Polski" };
const MK_CURRENCIES = [
  ["EUR", "EUR - euras (€)"],
  ["GBP", "GBP - svaras sterlingų (£)"],
  ["PLN", "PLN - Lenkijos zlotas (zł)"]
];
const MK_ROUND_NAME = { none: "Neapvalinti", 99: "Iki x,99", 49: "Iki x,49 / x,99", 0: "Iki sveiko skaičiaus" };
const MK_SIGN = { EUR: "€", GBP: "£", PLN: "zł" };
const MK_PARTS = [
  ["bendra", "Bendra", "gear", "gray", "Domenas, kalbos, šalys, valiuta, PVM"],
  ["pradzia", "Pradžios puslapis", "home", "orange", "Skaidrės, skyriai, plytelės, juosta"],
  ["prekes", "Prekės ir kainos", "tag", "purple", "Matomumas, kainos rinkai"],
  ["nuolaidos", "Nuolaidos", "percent", "red", "Kurios galioja šioje rinkoje, Omnibus"],
  ["pristatymas", "Pristatymas", "truck", "green", "Būdai, kainos, nemokamai nuo, terminai"],
  ["apmokejimas", "Apmokėjimas", "card", "indigo", "Stripe valiuta, PVM"],
  ["turinys", "Turinys ir teisė", "doc", "blue", "Sąlygos, privatumas, rekvizitai, poraštė"],
  ["seo", "SEO", "search", "teal", "Pavadinimas, aprašymas, nuotrauka dalijantis"],
  ["marketingas", "Marketingas ir laiškai", "megaphone", "pink", "GA4, Meta, Google Ads, laiškų siuntėjas"]
];
const MK_COUNTRY = cc => {
  try {
    return new Intl.DisplayNames(["lt-LT"], { type: "region" }).of(cc) || cc;
  } catch {
    return cc;
  }
};
const mkFmt = (v, cur = "EUR") => {
  try {
    return new Intl.NumberFormat("lt-LT", { style: "currency", currency: cur || "EUR" }).format(Number(v) || 0);
  } catch {
    return `${dec(v)} ${cur}`;
  }
};

// ── Duomenys ──────────────────────────────────────────
async function mkLoadAll(force = false) {
  if (!force && MKX.ok !== null && Date.now() - MKX.t < 20000) return MKX.list;
  if (MKX.p && !force) return MKX.p;
  MKX.p = (async () => {
    try {
      const [rows, drafts] = await Promise.all([sbRest("markets?select=*&order=sort.asc,code.asc"), sbRest("market_drafts?select=market,content,updated_at").catch(() => [])]);
      MKX.raw = rows || [];
      MKX.list = MKX.raw.map(VD.mkNorm).filter(Boolean);
      MKX.drafts = Object.fromEntries((drafts || []).map(d => [d.market, d]));
      MKX.ok = MKX.list.length > 0;
    } catch {
      // Be migracijos (lentelės markets nėra) - viskas kaip anksčiau, be rinkų
      Object.assign(MKX, { ok: false, raw: [], list: [], drafts: {} });
    }
    MKX.t = Date.now();
    MKX.p = null;
    return MKX.list;
  })();
  return MKX.p;
}
const mkMain = () => MKX.list.find(m => m.code === "eu" && m.active) || MKX.list.find(m => m.active) || MKX.list[0] || null;
const mkOf = code => MKX.list.find(m => m.code === code) || null;
const mkRawOf = code => MKX.raw.find(r => r.code === code) || null;
const mkContentOf = code => MKX.drafts[code]?.content || mkRawOf(code)?.content || {};
const mkCode = () => new URLSearchParams(location.search).get("rinka") || "";
// Ekrano rinka: ?rinka=… → paskutinė pasirinkta → pagrindinė (vaidore.com)
function mkTargetCode() {
  if (!MKX.ok || !MK_PAGE_KEYS.has(`${A.sec}:${A.param}`)) return "";
  let ls = "";
  try {
    ls = localStorage.getItem(MK_LS) || "";
  } catch {
    /* privatus režimas */
  }
  const q = mkCode();
  const code = [q, ls].find(c => c && mkOf(c)) || mkMain()?.code || "";
  if (q && q === code && q !== ls)
    try {
      localStorage.setItem(MK_LS, q);
    } catch {
      /* nieko */
    }
  return code;
}
// Nustatymai, kaip juos mato rinka (bendri + rinkos turinys; juodraštis, jei yra)
function mkView(S, code = mkTargetCode()) {
  if (!code) return S;
  const c = mkContentOf(code);
  const out = { ...S };
  for (const k of VD.MK_CONTENT_KEYS) if (c[k] !== undefined && c[k] !== null) out[k] = c[k];
  if (c.i18n) {
    out.i18n = { ...(S.i18n || {}) };
    for (const [l, o] of Object.entries(c.i18n)) out.i18n[l] = { ...(out.i18n[l] || {}), ...(o || {}) };
  }
  return out;
}
// Rinkos turinio pakeitimai → juodraštis (pirmas pakeitimas - nuo paskelbto turinio kopijos)
async function mkSaveDraft(code, patch) {
  await mkLoadAll(true);
  const content = { ...mkContentOf(code), ...patch };
  await sbRest("market_drafts", { method: "POST", body: { market: code, content }, prefer: "resolution=merge-duplicates,return=minimal" });
  MKX.drafts[code] = { market: code, content, updated_at: new Date().toISOString() };
  return content;
}
// saveSettingsPatch() rinkos ekrane: rinkos laukai - į juodraštį, bendri - į nustatymus (visoms rinkoms)
// v71b: iš zonų išvesti laukai (countries, shipping) rinkos ekrane - tik rinkai: anksčiau JK pristatymo išsaugojimas
// perrašydavo bendrus nustatymus (šalys tik GB, pristatymo terminai - JK), todėl kitur dingdavo paštomatai
const MK_ZONE_DERIVED = new Set(["countries", "shipping"]);
async function mkSavePatch(code, next) {
  const mine = {};
  const rest = {};
  for (const [k, v] of Object.entries(next || {})) {
    if (MK_ZONE_DERIVED.has(k) && next.zones !== undefined && !MK_EDIT.has(k)) continue;
    (MK_EDIT.has(k) ? mine : rest)[k] = v;
  }
  const [cur] = (await sbRest("settings?select=data&id=eq.1")) || [];
  let data = cur?.data || VD.SET;
  if (Object.keys(rest).length) {
    data = { ...data, ...rest };
    const saved = await sbRest("settings?id=eq.1", { method: "PATCH", body: { data }, prefer: "return=representation" });
    if (!saved?.length) throw new Error("Nustatymų įrašo nėra - paleiskite supabase/seed.sql");
  }
  if (Object.keys(mine).length) await mkSaveDraft(code, mine);
  mkPaintBar();
  return mkView({ ...VD.SET, ...data }, code);
}
// Veiksmas su mygtuku (busy) arba be jo (iš pranešimo „Paskelbti“)
const mkRun = (btn, fn) => (btn ? busy(btn, fn) : fn().catch(err => toast(errText(err), { icon: "info", ms: 4200 })));
async function mkPublish(code, btn) {
  const m = mkOf(code);
  const d = MKX.drafts[code];
  if (!m || !d) return;
  const ok = await askConfirm(`Juodraščio pakeitimai taps matomi ${m.domain}${m.active ? "" : " (rinka dar neįjungta - matysite peržiūroje)"}.`, { title: `Paskelbti - ${m.name}?`, ok: "Paskelbti" });
  if (!ok) return;
  await mkRun(btn, async () => {
    await sbRest(`markets?code=eq.${encodeURIComponent(code)}`, { method: "PATCH", body: { content: d.content, published_at: new Date().toISOString() } });
    await sbRest(`market_drafts?market=eq.${encodeURIComponent(code)}`, { method: "DELETE" });
    await mkLoadAll(true);
    mkPaintBar();
    await VD.refreshCatalog({ rerender: false }).catch(() => {});
    toast(`Paskelbta: ${m.domain}`, { icon: "check", action: "Atnaujinti svetainę", onAction: rebuildSite, ms: 6000 });
    if (A.sec === "rinkos") render(`rinkos/${code}`);
  });
}
async function mkDiscard(code, btn) {
  const m = mkOf(code);
  if (!MKX.drafts[code] || !(await askConfirm("Neskelbti pakeitimai bus ištrinti, liks paskelbtas turinys.", { title: `Atmesti juodraštį - ${m?.name || code}?`, ok: "Atmesti", danger: true }))) return;
  await mkRun(btn, async () => {
    await sbRest(`market_drafts?market=eq.${encodeURIComponent(code)}`, { method: "DELETE" });
    await mkLoadAll(true);
    toast("Juodraštis atmestas", { icon: "check" });
    render(A.path.replace(/^admin\/?/, ""));
  });
}
// Peržiūra parduotuvėje: tikrame domene - ?market=<kodas>&preview=1 (sesijos slapukas), juodraštis - &mk_draft=1
const mkPreviewHref = (code, draft = !!MKX.drafts[code]) => `./?market=${encodeURIComponent(code)}&preview=1${draft ? "&mk_draft=1" : ""}`;

// ── Rinkos juosta redaktoriuose (pageHTML → head) ─────
function mkHeadHTML() {
  const code = mkTargetCode();
  return code ? mkBarHTML(code) : "";
}
function mkBarHTML(code, seg = true) {
  const m = mkOf(code);
  if (!m) return "";
  const draft = MKX.drafts[code];
  const href = c => `${A.path}?rinka=${encodeURIComponent(c)}`;
  return `<div class="mkBar" data-mk-bar="${esc(code)}"${seg ? "" : " data-mk-noseg"}>
${seg ? `<nav class="axSeg mkSeg" aria-label="Rinka">${MKX.list.map(x => `<a href="${esc(href(x.code))}" data-nav role="tab" aria-selected="${x.code === code}">${esc(x.name)}</a>`).join("")}</nav>` : ""}
<div class="mkBarRow"><span class="mkBarDom">${glyph("globe")}<span>${esc(m.domain)}</span></span>${
    draft ? `<span class="mkState draft">Juodraštis - neskelbta</span>` : `<span class="mkState">Paskelbta</span>`
  }<span class="mkBarActs"><a class="mkBtn" href="${esc(mkPreviewHref(code))}" target="_blank" rel="noopener">${glyph("eye")}<span>Peržiūrėti</span></a>${
    draft ? `<button class="mkBtn primary" type="button" data-mk-publish="${esc(code)}">Paskelbti</button>` : ""
  }</span></div>
</div>`;
}
function mkPaintBar() {
  $$("[data-mk-bar]").forEach(el => {
    const code = el.dataset.mkBar;
    const tmp = document.createElement("div");
    tmp.innerHTML = mkBarHTML(code, !el.hasAttribute("data-mk-noseg"));
    if (tmp.firstElementChild) el.replaceWith(tmp.firstElementChild);
  });
  hydrateIcons($("#admMain") || document.body);
}
document.addEventListener("click", e => {
  const t = e.target instanceof Element ? e.target : null;
  const pub = t?.closest("[data-mk-publish]");
  if (pub) return mkPublish(pub.dataset.mkPublish, pub);
  const dis = t?.closest("[data-mk-discard]");
  if (dis) return mkDiscard(dis.dataset.mkDiscard, dis);
});

// ── Laukai su kalbų skirtukais (LT | EN) ──────────────
// value - { lt: "...", en: "..." }; langs - rinkos kalbos (numatytoji pirmoji)
function mkLangField(name, label, value, langs, { long = false, max = 300, ph = "", rows = 3 } = {}) {
  const v = value && typeof value === "object" ? value : {};
  const ctl = l =>
    long
      ? `<textarea name="${name}__${l}" rows="${rows}" maxlength="${max}" lang="${l}"${ph ? ` placeholder="${esc(ph)}"` : ""}${l === langs[0] ? "" : " hidden"}>${esc(v[l] || "")}</textarea>`
      : `<input name="${name}__${l}" maxlength="${max}" lang="${l}" value="${esc(v[l] || "")}"${ph ? ` placeholder="${esc(ph)}"` : ""}${l === langs[0] ? "" : " hidden"} />`;
  return `<div class="axField mkL" data-mk-l><div class="mkLHead"><span>${label}</span>${
    langs.length > 1
      ? `<span class="mkLTabs" role="tablist" aria-label="Kalba">${langs
          .map(l => `<button type="button" role="tab" data-mk-lt="${l}" aria-selected="${l === langs[0]}" title="${esc(MK_LANG[l] || l)}">${l.toUpperCase()}${String(v[l] || "").trim() ? "" : "<i></i>"}</button>`)
          .join("")}</span>`
      : ""
  }</div>${langs.map(ctl).join("")}</div>`;
}
const mkLangVal = (f, name, langs) => Object.fromEntries(langs.map(l => [l, String(f[`${name}__${l}`]?.value || "").trim()]).filter(([, v]) => v));
document.addEventListener("click", e => {
  const b = e.target instanceof Element && e.target.closest("[data-mk-lt]");
  if (!b) return;
  const box = b.closest("[data-mk-l]");
  $$("[data-mk-lt]", box).forEach(x => x.setAttribute("aria-selected", String(x === b)));
  $$("input[lang], textarea[lang]", box).forEach(x => (x.hidden = x.lang !== b.dataset.mkLt));
  $(`[lang="${b.dataset.mkLt}"]`, box)?.focus();
});
document.addEventListener("input", e => {
  const el = e.target instanceof Element && e.target.closest("[data-mk-l] [lang]");
  if (!el) return;
  const tab = $(`[data-mk-lt="${el.lang}"]`, el.closest("[data-mk-l]"));
  const dot = tab && $("i", tab);
  if (el.value.trim() && dot) dot.remove();
  else if (!el.value.trim() && tab && !dot) tab.insertAdjacentHTML("beforeend", "<i></i>");
});

// ── Sąrašas ───────────────────────────────────────────
const mkBadgeHTML = m => `<span class="mkCode" aria-hidden="true">${esc(m.code.toUpperCase())}</span>`;
const mkSub = m => [m.domain, m.currency, m.locales.map(l => l.toUpperCase()).join(" · "), m.countries.length ? (m.countries.length === 1 ? MK_COUNTRY(m.countries[0]) : `${m.countries.length} šalys`) : "Visos šalys"].join(" · ");
async function renderMarkets(main, param, seq) {
  const [code, part] = String(param || "").split("/");
  if (code === "nauja") return renderMarketNew(main, seq);
  if (code) return part ? renderMarketPart(main, code, part, seq) : renderMarket(main, code, seq);
  const paint = () =>
    pageHTML({
      title: "Rinkos",
      sub: "Kiekvienas domenas - sava rinka: kalbos, kainos, pristatymas ir turinys",
      back: hubBack(),
      cls: "axNarrow",
      body: !MKX.ok
        ? emptyBox("Rinkų dar nėra", "Pritaikykite duomenų bazės migraciją 20261205120000_markets.sql - tada čia atsiras vaidore.lt, vaidore.com ir vaidore.co.uk.")
        : `${groupHTML(
            MKX.list
              .map(m =>
                navRow({
                  href: `admin/rinkos/${m.code}`,
                  lead: mkBadgeHTML(m),
                  title: `${esc(m.name)}${MKX.drafts[m.code] ? ` <span class="mkDot" title="Yra neskelbtų pakeitimų"></span>` : ""}`,
                  sub: esc(mkSub(m)),
                  value: m.active ? `<span class="mkState">Įjungta</span>` : `<span class="mkState off">Išjungta</span>`
                })
              )
              .join(""),
            { head: "Rinkos", foot: "Rinka nustatoma tik pagal domeną. Išjungta rinka neindeksuojama ir nesiūloma pirkėjams, bet ją galima peržiūrėti." }
          )}${groupHTML(navRow({ href: "admin/rinkos/nauja", ico: "plus", tone: "black", title: "Nauja rinka", sub: "Pvz. vaidore.de - naujas domenas, šalys ir valiuta" }))}`
    });
  main.innerHTML = pageHTML({ title: "Rinkos", back: hubBack(), cls: "axNarrow", body: loading(3) });
  await mkLoadAll(true);
  if (stale(seq)) return;
  main.innerHTML = paint();
  hydrateIcons(main);
}

// ── Rinka ─────────────────────────────────────────────
async function renderMarket(main, code, seq) {
  main.innerHTML = pageHTML({ title: "Rinka", back: { href: "admin/rinkos", label: "Rinkos" }, cls: "axNarrow", body: loading(6) });
  await mkLoadAll(true);
  if (stale(seq)) return;
  const m = mkOf(code);
  if (!m) return navigate("admin/rinkos", { replace: true });
  const raw = mkRawOf(code);
  const draft = MKX.drafts[code];
  const c = mkContentOf(code);
  const sums = {
    bendra: mkSub(m),
    pradzia: `${(c.slides || []).filter(s => s.on !== false).length} skaidrės · ${(c.rails || []).filter(r => r.on !== false).length} skyriai`,
    prekes: m.pricing.rate === 1 && m.pricing.round === "none" ? "Bazinės kainos" : `Kursas ${dec(m.pricing.rate)} · ${MK_ROUND_NAME[m.pricing.round]}`,
    nuolaidos: "Pagal rinką",
    pristatymas: `${(c.zones || []).length} zonos${c.freeShippingFrom ? ` · nemokamai nuo ${mkFmt(c.freeShippingFrom, m.currency)}` : ""}`,
    apmokejimas: `${m.currency} · PVM ${dec(m.vat)} %${m.incl ? " kainose" : " pridedamas"}`,
    turinys: c.company?.name ? esc(c.company.name) : "Rekvizitai, teisiniai tekstai",
    seo: c.seo?.title ? "Nustatyta" : "Pagal numatytuosius",
    marketingas: c.mail?.fromName ? esc(c.mail.fromName) : "Laiškai, analitika"
  };
  main.innerHTML = pageHTML({
    title: m.name,
    sub: `<a class="axLink" href="https://${esc(m.domain)}" target="_blank" rel="noopener">${esc(m.domain)}</a>`,
    back: { href: "admin/rinkos", label: "Rinkos" },
    cls: "axNarrow",
    body: `<div class="mkHero">${mkBadgeHTML(m)}<div><b>${m.active ? "Įjungta" : "Išjungta"}${draft ? " · yra juodraštis" : ""}</b><small>${
      raw?.published_at ? `Paskelbta ${fmtDateTime(raw.published_at)}` : "Dar nepaskelbta"
    }${draft ? ` · juodraštis ${fmtDateTime(draft.updated_at)}` : ""}</small></div></div>
${groupHTML(MK_PARTS.map(([id, name, ico, tone]) => navRow({ href: `admin/rinkos/${code}/${id}`, ico, tone, title: name, sub: sums[id] })).join(""))}
${groupHTML(
  [
    navRow({ href: mkPreviewHref(code), ico: "eye", tone: "black", title: `Peržiūrėti kaip ${esc(m.domain)}`, sub: draft ? "Su juodraščio pakeitimais" : "Paskelbtas turinys", ext: true }),
    navRow({ button: true, attrs: `data-mk-copy="${esc(code)}"`, ico: "copy", tone: "gray", title: "Kopijuoti iš kitos rinkos", sub: "Turinys - į šios rinkos juodraštį" }),
    draft ? navRow({ button: true, attrs: `data-mk-publish="${esc(code)}"`, ico: "upload", tone: "green", title: "Paskelbti juodraštį", sub: "Pakeitimai taps matomi parduotuvėje" }) : "",
    draft ? `<button class="axRow danger" type="button" data-mk-discard="${esc(code)}"><span class="axRowTxt"><b>Atmesti juodraštį</b></span></button>` : ""
  ].join(""),
  { head: "Veiksmai", foot: "Vitrinos ir nustatymų pakeitimai šiai rinkai saugomi juodraštyje, kol jų nepaskelbiate." }
)}`
  });
  hydrateIcons(main);
  main.addEventListener("click", e => {
    const b = e.target instanceof Element && e.target.closest("[data-mk-copy]");
    if (b) mkCopyFrom(b.dataset.mkCopy, b);
  });
}
async function mkCopyFrom(code, btn) {
  const others = MKX.list.filter(x => x.code !== code);
  if (!others.length) return;
  const from = await actionSheet({
    title: "Kopijuoti iš kitos rinkos",
    text: "Skaidrės, skyriai, plytelės, juosta, pristatymas, apmokėjimas, rekvizitai, teisiniai tekstai, SEO ir laiškai - į šios rinkos juodraštį. Paskelbsite patys.",
    actions: others.map(x => ({ key: x.code, label: `${x.name} (${x.domain})`, ico: "copy" }))
  });
  if (!from) return;
  await mkRun(btn, async () => {
    const src = mkContentOf(from);
    const tgt = mkOf(code);
    const copy = JSON.parse(JSON.stringify(src));
    // Kitos valiutos rinka: pristatymo zonos ir kainos lieka šios rinkos (kitaip kainos būtų kitos valiutos)
    if (mkOf(from)?.currency !== tgt.currency) for (const k of ["zones", "freeShippingFrom", "gift"]) if (mkContentOf(code)[k] !== undefined) copy[k] = mkContentOf(code)[k];
    await sbRest("market_drafts", { method: "POST", body: { market: code, content: copy }, prefer: "resolution=merge-duplicates,return=minimal" });
    await mkLoadAll(true);
    toast(`Nukopijuota iš ${mkOf(from).name} - juodraštyje`, { icon: "check", action: "Paskelbti", onAction: () => mkPublish(code), ms: 6000 });
    render(`rinkos/${code}`);
  });
}

// ── Nauja rinka ───────────────────────────────────────
async function renderMarketNew(main, seq) {
  await mkLoadAll();
  if (stale(seq)) return;
  main.innerHTML = pageHTML({
    title: "Nauja rinka",
    back: { href: "admin/rinkos", label: "Rinkos" },
    actions: saveBtn({ form: "mkNew", label: "Sukurti", always: true }),
    cls: "axNarrow",
    body: `<form class="admForm" id="mkNew" novalidate><p class="formErr axErr" role="alert" hidden></p>
${groupHTML(
  `${sfld("code", "Kodas", "", { ph: "de", max: 8 })}${sfld("name", "Pavadinimas", "", { ph: "Deutschland", max: 60 })}${sfld("domain", "Domenas", "", { ph: "vaidore.de", max: 80 })}`,
  { foot: "Kodas - mažosiomis raidėmis (pvz. de), vėliau nekeičiamas. Domenas - be https:// ir www." }
)}
${groupHTML(
  `${fieldHTML("Numatytoji kalba", `<select name="locale">${Object.entries(MK_LANG).map(([k, v]) => `<option value="${k}"${sel(k === "en")}>${v}</option>`).join("")}</select>`)}${fieldHTML(
    "Valiuta",
    `<select name="currency">${MK_CURRENCIES.map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select>`
  )}${fieldHTML("Turinys iš", `<select name="from">${MKX.list.map(x => `<option value="${esc(x.code)}"${sel(x.code === mkMain()?.code)}>${esc(x.name)}</option>`).join("")}</select>`)}`,
  { foot: "Nauja rinka sukuriama išjungta - sutvarkykite, peržiūrėkite ir įjunkite, kai domenas nukreiptas į Vercel." }
)}
</form>`
  });
  hydrateIcons(main);
  const form = $("#mkNew", main);
  form.addEventListener("submit", e => {
    e.preventDefault();
    busy($('.axSave[form="mkNew"]', main), async () => {
      const f = form.elements;
      const code = f.code.value.trim().toLowerCase();
      const domain = f.domain.value.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");
      const errors = [
        !/^[a-z]{2,8}$/.test(code) && "Kodas - 2-8 lotyniškos raidės",
        mkOf(code) && "Tokia rinka jau yra",
        !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain) && "Patikrinkite domeną",
        MKX.list.some(x => x.domain === domain) && "Šis domenas jau naudojamas"
      ].filter(Boolean);
      showFormErr(form, errors);
      if (errors.length) return;
      const locale = f.locale.value;
      const src = mkRawOf(f.from.value);
      await sbRest("markets", {
        method: "POST",
        body: {
          code,
          name: f.name.value.trim() || code.toUpperCase(),
          domain,
          active: false,
          sort: MKX.list.length + 1,
          default_locale: locale,
          locales: [locale, ...["lt", "en"].filter(l => l !== locale)],
          currency: f.currency.value,
          countries: [],
          vat_rate: 21,
          prices_incl_vat: true,
          pricing: { rate: 1, round: "none" },
          content: src?.content || {}
        }
      });
      await mkLoadAll(true);
      toast("Rinka sukurta (išjungta)", { icon: "check" });
      navigate(`admin/rinkos/${code}/bendra`, { replace: true });
    });
  });
}

// ── Rinkos dalys ──────────────────────────────────────
async function renderMarketPart(main, code, part, seq) {
  const P = MK_PARTS.find(x => x[0] === part);
  const back = { href: `admin/rinkos/${code}`, label: "Rinka" };
  if (!P) return navigate(`admin/rinkos/${code}`, { replace: true });
  main.innerHTML = pageHTML({ title: P[1], back, cls: "axNarrow", body: loading(5) });
  await mkLoadAll(true);
  if (stale(seq)) return;
  const m = mkOf(code);
  if (!m) return navigate("admin/rinkos", { replace: true });
  back.label = m.name;
  const fn = { bendra: mkGeneral, pradzia: mkHome, prekes: mkProducts, nuolaidos: mkPromos, pristatymas: mkShipping, apmokejimas: mkPayments, turinys: mkContent, seo: mkSeo, marketingas: mkMarketing }[part];
  return fn(main, m, seq, { title: P[1], back });
}
// Rinkos turinio forma: laukai → patch → juodraštis
function mkContentPage(main, m, { title, back, sub = "", html, read }) {
  const code = m.code;
  main.innerHTML = pageHTML({
    title,
    sub,
    back,
    actions: saveBtn({ form: "mkForm" }),
    head: mkBarHTML(code, false),
    cls: "axNarrow",
    body: `<form class="admForm admSettings" id="mkForm" novalidate><p class="formErr axErr" role="alert" hidden></p>${html(mkContentOf(code))}</form>`
  });
  hydrateIcons(main);
  const form = $("#mkForm", main);
  form.addEventListener("input", () => (A.dirty = true));
  form.addEventListener("change", () => (A.dirty = true));
  form.addEventListener("submit", e => {
    e.preventDefault();
    busy($('.axSave[form="mkForm"]', main), async () => {
      const { patch, errors = [] } = read(form.elements, mkContentOf(code), form);
      showFormErr(form, errors);
      if (errors.length) return;
      await mkSaveDraft(code, patch);
      A.dirty = false;
      mkPaintBar();
      toast(`Išsaugota juodraštyje - ${m.domain}`, { icon: "check", action: "Paskelbti", onAction: () => mkPublish(code), ms: 5200 });
    });
  });
  return form;
}

// a) Bendra - rinkos įrašas (veikia iškart, ne juodraštis)
function mkGeneral(main, m, seq, { title, back }) {
  const raw = mkRawOf(m.code);
  const ccAll = [...new Set([...(VD.SET.zones || []).flatMap(z => z.countries || []), ...m.countries])].sort((a, b) => MK_COUNTRY(a).localeCompare(MK_COUNTRY(b), "lt"));
  main.innerHTML = pageHTML({
    title,
    back,
    actions: saveBtn({ form: "mkGen" }),
    cls: "axNarrow",
    body: `<form class="admForm admSettings" id="mkGen" novalidate><p class="formErr axErr" role="alert" hidden></p>
${groupHTML(`${sswitch("active", "Įjungta", m.active)}`, {
  foot: "Įjungta - domenas indeksuojamas, įtraukiamas į hreflang ir siūlomas tos šalies pirkėjams. Išjungta - matoma tik peržiūroje. Pakeitus - „Atnaujinti svetainę“."
})}
${groupHTML(
  `${sfld("name", "Pavadinimas", m.name, { max: 60 })}${sfld("domain", "Domenas", m.domain, { max: 80 })}${sfld("aliases", "Kiti domenai", m.aliases.join(", "), { max: 300, ph: "nebūtina, kableliais" })}`,
  { head: "Domenas", foot: "Rinka atpažįstama tik pagal domeną. www. ir http:// nukreipiami į pagrindinį adresą automatiškai." }
)}
${groupHTML(
  `${fieldHTML("Numatytoji kalba", `<select name="locale">${Object.entries(MK_LANG).map(([k, v]) => `<option value="${k}"${sel(k === m.locale)}>${v}</option>`).join("")}</select>`)}${Object.entries(MK_LANG)
    .map(([k, v]) => sswitch(`lang_${k}`, `${v} kalba`, m.locales.includes(k)))
    .join("")}`,
  { head: "Kalbos", foot: "Numatytoji kalba - be priešdėlio adrese (vaidore.co.uk/candles), kitos - su priešdėliu (vaidore.co.uk/lt/zvakes). Trūkstamas vertimas - rodomas numatytąja kalba." }
)}
<h2 class="igHead">Šalys</h2><div class="ig"><div class="admChipList mkCc">${ccAll.map(cc => chipCheck("cc", cc, m.countries.includes(cc), `${cc} · ${MK_COUNTRY(cc)}`)).join("")}</div></div>
<p class="igFoot">Nepažymėta nė viena - visos šalys, kurioms nustatytas pristatymas. Pirkėjui iš pažymėtos šalies kituose domenuose pasiūloma pereiti čia.</p>
${groupHTML(
  `${fieldHTML("Valiuta", `<select name="currency">${MK_CURRENCIES.map(([k, v]) => `<option value="${k}"${sel(k === m.currency)}>${v}</option>`).join("")}</select>`)}${sfld("vat", "PVM tarifas, %", dec(m.vat), { mode: "decimal", max: 6 })}${sswitch(
    "incl",
    "Kainos su PVM",
    m.incl
  )}${sfld("region", "hreflang šalis", raw?.region || "", { max: 2, ph: m.countries.length === 1 ? m.countries[0] : "pvz. GB" })}`,
  { head: "Valiuta ir mokesčiai", foot: "hreflang šalis - lt-LT, en-GB; tuščia kelių šalių rinkai (vaidore.com - en)." }
)}
${groupHTML(`${sfld("sort", "Eilė", raw?.sort ?? m.sort, { mode: "numeric", max: 4 })}`)}
</form>`
  });
  hydrateIcons(main);
  const form = $("#mkGen", main);
  form.addEventListener("input", () => (A.dirty = true));
  form.addEventListener("change", () => (A.dirty = true));
  form.addEventListener("submit", e => {
    e.preventDefault();
    busy($('.axSave[form="mkGen"]', main), async () => {
      const f = form.elements;
      const domain = f.domain.value.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");
      const locale = f.locale.value;
      const locales = [locale, ...Object.keys(MK_LANG).filter(l => l !== locale && f[`lang_${l}`].checked)];
      const vat = num(f.vat.value);
      const region = f.region.value.trim().toUpperCase();
      const errors = [
        !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain) && "Patikrinkite domeną",
        MKX.list.some(x => x.code !== m.code && x.domain === domain) && "Šis domenas jau naudojamas kitoje rinkoje",
        !(vat >= 0 && vat < 100) && "PVM tarifas - 0-99",
        region && !/^[A-Z]{2}$/.test(region) && "hreflang šalis - dvi raidės (GB, LT)"
      ].filter(Boolean);
      showFormErr(form, errors);
      if (errors.length) return;
      const body = {
        active: f.active.checked,
        name: f.name.value.trim() || m.name,
        domain,
        aliases: list(f.aliases.value).map(x => x.toLowerCase().replace(/^www\./, "")),
        default_locale: locale,
        locales,
        countries: $$('input[name="cc"]:checked', form).map(i => i.value),
        currency: f.currency.value,
        vat_rate: vat,
        prices_incl_vat: f.incl.checked,
        region,
        sort: Math.round(num(f.sort.value) || 0)
      };
      await sbRest(`markets?code=eq.${encodeURIComponent(m.code)}`, { method: "PATCH", body });
      await mkLoadAll(true);
      A.dirty = false;
      toast("Rinka išsaugota", { icon: "check", action: "Atnaujinti svetainę", onAction: rebuildSite, ms: 5200 });
    });
  });
}

// b) Pradžia - esami redaktoriai šiai rinkai
function mkHome(main, m, seq, { title, back }) {
  const c = mkContentOf(m.code);
  const q = `?rinka=${encodeURIComponent(m.code)}`;
  const n = (arr, one, few, many) => plural((arr || []).filter(x => x && x.on !== false).length, one, few, many);
  main.innerHTML = pageHTML({
    title,
    back,
    head: mkBarHTML(m.code, false),
    cls: "axNarrow",
    body: `${groupHTML(
      [
        navRow({ href: `admin/vitrina/skaidres${q}`, ico: "image", tone: "orange", title: "Skaidrės", sub: `${n(c.slides, "skaidrė", "skaidrės", "skaidrių")} · nuotraukos telefonui ir kompiuteriui, tekstai, nuorodos, rodymo laikas` }),
        navRow({ href: `admin/vitrina/skyriai${q}`, ico: "grid", tone: "indigo", title: "Skyriai su produktais", sub: `${n(c.rails, "skyrius", "skyriai", "skyrių")} · rekomenduojamos prekės` }),
        navRow({ href: `admin/vitrina/plyteles${q}`, ico: "tiles", tone: "teal", title: "Plytelės", sub: `${n(c.tiles, "plytelė", "plytelės", "plytelių")} · rekomenduojamos kategorijos` }),
        navRow({ href: `admin/vitrina/juosta${q}`, ico: "megaphone", tone: "red", title: "Juosta virš header'io", sub: `${n(c.topbar?.items, "žinutė", "žinutės", "žinučių")} · akcijų juosta` }),
        navRow({ href: `admin/vitrina/istorija${q}`, ico: "doc", tone: "brown", title: "Mūsų istorija", sub: c.story?.text ? esc(c.story.title || "Rodoma") : "Nerodoma" }),
        (m.locales || []).includes("en") || !(m.locales || []).length
          ? navRow({ href: `admin/nustatymai/vertimai${q}`, ico: "globe", tone: "teal", title: "Tekstai anglų kalba", sub: "Skaidrių, skyrių ir juostos vertimai šiai rinkai" })
          : "",
        (m.locales || []).includes("pl") ? navRow({ href: `admin/nustatymai/vertimai-pl${q}`, ico: "globe", tone: "teal", title: "Tekstai lenkų kalba", sub: "Skaidrių, skyrių ir juostos vertimai šiai rinkai" }) : ""
      ].join(""),
      { foot: "Eilę keiskite tempdami ⋮⋮. Pakeitimai - šios rinkos juodraštyje, kol nepaskelbsite." }
    )}`
  });
  hydrateIcons(main);
}

// c) Prekės - matomumas ir kainos rinkai (market_products), kainų taisyklė (markets.pricing)
async function mkProducts(main, m, seq, { title, back }) {
  const [products, rows] = await Promise.all([
    sbRest("products?select=id,name,type,sizes,sample,visible,stock,images,look&order=rank.asc"),
    sbRest(`market_products?market=eq.${encodeURIComponent(m.code)}&select=product_id,hidden,prices`).catch(() => [])
  ]);
  if (stale(seq)) return;
  const ov = new Map((rows || []).map(r => [r.product_id, r]));
  const st = { q: "", changed: new Set() };
  const unit = s => (s.unit === "g" ? "g" : s.unit === "vnt" ? "vnt." : "ml");
  const rowHTML = p => {
    const o = ov.get(p.id) || {};
    const pr = o.prices || {};
    const auto = VD.mkSizes(p.sizes || [], m, null);
    return `<div class="mkProd${o.hidden ? " off" : ""}" data-mk-prod="${esc(p.id)}" data-q="${esc(fold(`${p.name} ${p.id}`))}">
<div class="mkProdHead">${thumb(p)}<span class="axRowTxt"><b>${esc(p.name)}</b><small>${esc(VD.TYPES.find(t => t.id === p.type)?.one || p.type || "")}${p.visible === false ? " · paslėpta visur" : ""}</small></span><label class="mkProdOn"><span class="sr">Rodoma rinkoje</span><input type="checkbox" class="admSwitchInp" data-mk-vis${attr(!o.hidden, "checked")} /></label></div>
<div class="mkProdSizes">${(p.sizes || [])
      .map((s, i) => {
        const v = pr[String(Number(s.ml))]?.price;
        return `<label class="mkPrice"><span>${esc(String(s.ml))} ${unit(s)}</span><input inputmode="decimal" data-mk-ml="${esc(String(Number(s.ml)))}" value="${v ? esc(dec(v)) : ""}" placeholder="${esc(dec(auto[i]?.price ?? ""))}" aria-label="Kaina ${esc(String(s.ml))} ${unit(s)}" /><i>${MK_SIGN[m.currency] || m.currency}</i></label>`;
      })
      .join("")}</div></div>`;
  };
  main.innerHTML = pageHTML({
    title,
    back,
    actions: saveBtn({ form: "mkProdForm" }),
    tools: searchHTML("mkProdQ", "Prekės pavadinimas", "", "Paieška prekėse"),
    cls: "axNarrow",
    body: `<form class="admForm" id="mkProdForm" novalidate><p class="formErr axErr" role="alert" hidden></p>
${groupHTML(
  `${sfld("rate", `Kursas (1 € = ? ${m.currency})`, dec(m.pricing.rate), { mode: "decimal", max: 8 })}${fieldHTML(
    "Apvalinimas",
    `<select name="round">${VD.MK_ROUNDS.map(k => `<option value="${k}"${sel(k === m.pricing.round)}>${MK_ROUND_NAME[k]}</option>`).join("")}</select>`
  )}`,
  { head: "Automatinės kainos", foot: "Kaina rinkai = bazinė kaina (€) × kursas, suapvalinta. Įrašyta kaina žemiau - pirmenybė. Kursas veikia iškart (ne juodraštis)." }
)}
<h2 class="igHead">Prekės</h2><div class="mkProds" id="mkProds">${products.map(rowHTML).join("")}</div>
<p class="igFoot">Išjungta prekė šioje rinkoje nerodoma ir neparduodama. Tuščias kainos laukas - automatinė kaina (rodoma pilkai). Likučiai - bendri visoms rinkoms.</p>
</form>`
  });
  hydrateIcons(main);
  const form = $("#mkProdForm", main);
  $("#mkProdQ", main).addEventListener("input", e => {
    const q = fold(e.target.value.trim());
    $$("[data-mk-prod]", form).forEach(el => (el.hidden = !!q && !el.dataset.q.includes(q)));
  });
  const mark = e => {
    const row = e.target.closest("[data-mk-prod]");
    if (row) st.changed.add(row.dataset.mkProd);
    if (e.target.matches("[data-mk-vis]")) row.classList.toggle("off", !e.target.checked);
    A.dirty = true;
  };
  form.addEventListener("input", mark);
  form.addEventListener("change", mark);
  form.addEventListener("submit", e => {
    e.preventDefault();
    busy($('.axSave[form="mkProdForm"]', main), async () => {
      const f = form.elements;
      const rate = num(f.rate.value);
      const errors = [!(rate > 0 && rate < 1000) && "Kursas - teigiamas skaičius"];
      const out = [];
      for (const id of st.changed) {
        const row = $(`[data-mk-prod="${CSS.escape(id)}"]`, form);
        const prices = {};
        for (const inp of $$("[data-mk-ml]", row)) {
          const v = inp.value.trim();
          if (!v) continue;
          const n = num(v);
          if (!(n > 0)) errors.push(`${products.find(p => p.id === id)?.name}: kaina - teigiamas skaičius`);
          else prices[inp.dataset.mkMl] = { price: Math.round(n * 100) / 100 };
        }
        out.push({ market: m.code, product_id: id, hidden: !$("[data-mk-vis]", row).checked, prices });
      }
      const errs = errors.filter(Boolean);
      showFormErr(form, errs);
      if (errs.length) return;
      const round = f.round.value;
      if (rate !== m.pricing.rate || round !== m.pricing.round) await sbRest(`markets?code=eq.${encodeURIComponent(m.code)}`, { method: "PATCH", body: { pricing: { rate, round } } });
      if (out.length) await sbRest("market_products?on_conflict=market,product_id", { method: "POST", body: out, prefer: "resolution=merge-duplicates,return=minimal" });
      st.changed.clear();
      await mkLoadAll(true);
      await catalogChanged(`${m.name}: kainos ir matomumas išsaugoti`);
    });
  });
}

// d) Nuolaidos - kurios galioja šioje rinkoje (promotions.markets); Omnibus - automatiškai
async function mkPromos(main, m, seq, { title, back }) {
  const rows = (await sbRest("promotions?select=*&order=sort.asc,created_at.asc").catch(() => [])) || [];
  if (stale(seq)) return;
  const here = p => !Array.isArray(p.markets) || !p.markets.length || p.markets.includes(m.code);
  const where = p => (!Array.isArray(p.markets) || !p.markets.length ? "Visose rinkose" : `Tik: ${p.markets.map(c => mkOf(c)?.name || c).join(", ")}`);
  main.innerHTML = pageHTML({
    title,
    back,
    cls: "axNarrow",
    body: `${groupHTML(
      rows.length
        ? rows
            .map(p =>
              navRow({
                href: `admin/nuolaidos/${p.id}`,
                ico: "percent",
                tone: here(p) && p.on ? "red" : "gray",
                title: esc(p.label || p.name || "Nuolaida"),
                sub: `${esc(where(p))}${p.code ? ` · kodas ${esc(p.code)}` : ""}${p.on ? "" : " · išjungta"}`,
                value: here(p) ? `<span class="mkState">Galioja</span>` : `<span class="mkState off">Ne</span>`
              })
            )
            .join("")
        : `<p class="axRowNote">Nuolaidų nėra.</p>`,
      { head: "Nuolaidos", foot: "Rinkas nuolaidai pasirinkite jos formoje („Rinkos“). Nepažymėta - galioja visose. Suma eurais kitos valiutos rinkoje taikoma tuo pačiu skaičiumi (pvz. 5 → 5 £)." }
    )}${groupHTML(navRow({ href: `admin/nuolaidos/nauja?rinka=${encodeURIComponent(m.code)}`, ico: "plus", tone: "black", title: "Nauja nuolaida šiai rinkai" }))}${groupHTML(
      `<div class="axRowNote">Prie akcijos kainos parduotuvė rodo mažiausią tos prekės kainą šioje rinkoje per 30 dienų iki akcijos (Omnibus direktyva). Istorija kaupiama automatiškai, kai keičiasi kainos.</div>`,
      { head: "Mažiausia kaina per 30 d." }
    )}`
  });
  hydrateIcons(main);
}

// e) Pristatymas - zonos (esamas redaktorius šiai rinkai) + pastaba (pvz. JK - muitai ir mokesčiai sumokėti, DDP)
function mkShipping(main, m, seq, { title, back }) {
  const form = mkContentPage(main, m, {
    title,
    back,
    html: c => `${groupHTML(
      navRow({
        href: `admin/nustatymai/pristatymas?rinka=${encodeURIComponent(m.code)}`,
        ico: "truck",
        tone: "green",
        title: "Būdai, kainos ir terminai",
        sub: `${(c.zones || []).length} zonos${c.freeShippingFrom ? ` · nemokamai nuo ${mkFmt(c.freeShippingFrom, m.currency)}` : ""}${c.dispatch ? ` · išsiunčiame ${esc(c.dispatch)}` : ""}`
      }),
      { foot: `Kainos - ${m.currency}. Šalys už rinkos ribų nerodomos.` }
    )}
${groupHTML(mkLangField("shipNote", "Pastaba krepšelyje", c.shipNote, m.locales, { long: true, max: 400, ph: m.currency === "GBP" ? "Muitai ir importo PVM jau įskaičiuoti (DDP) - papildomai nieko nemokėsite." : "" }), {
  head: "Pristatymo pastaba",
  foot: "Rodoma krepšelyje prie pristatymo. JK - patogu nurodyti, kad muitai ir mokesčiai sumokėti (DDP)."
})}`,
    read: f => ({ patch: { shipNote: mkLangVal(f, "shipNote", m.locales) } })
  });
  return form;
}

// f) Apmokėjimas
function mkPayments(main, m, seq, { title, back }) {
  main.innerHTML = pageHTML({
    title,
    back,
    head: mkBarHTML(m.code, false),
    cls: "axNarrow",
    body: `${groupHTML(
      [
        navRow({ href: `admin/rinkos/${m.code}/bendra`, ico: "card", tone: "indigo", title: "Valiuta ir PVM", sub: `${m.currency} · PVM ${dec(m.vat)} % · ${m.incl ? "kainos su PVM" : "PVM pridedamas"}` }),
        navRow({ href: `admin/nustatymai/apmokejimas?rinka=${encodeURIComponent(m.code)}`, ico: "receipt", tone: "orange", title: "Stripe nustatymai", sub: "Stripe Tax, sąskaita, PVM kodas, sąlygų langelis" })
      ].join(""),
      { foot: "Stripe apmokėjimo puslapis sukuriamas rinkos valiuta ir kalba. Mokėjimo būdai (kortelės, Apple Pay, Google Pay, Klarna…) įjungiami Stripe skydelyje - Stripe pats rodo tik tinkamus tai valiutai ir šaliai." }
    )}`
  });
  hydrateIcons(main);
}

// g) Turinys ir teisė - sąlygos, privatumas (pilnas tekstas pagal kalbą), rekvizitai, poraštės nuorodos
function mkContent(main, m, seq, { title, back }) {
  const L = m.locales;
  const legal = (c, slug, name) =>
    `${mkLangField(`t_${slug}`, `${name} - pavadinimas`, { lt: c.legal?.[slug]?.title_lt, en: c.legal?.[slug]?.title_en }, L, { max: 120 })}${mkLangField(`l_${slug}`, `${name} - tekstas`, c.legal?.[slug], L, {
      long: true,
      max: 60000,
      rows: 8,
      ph: "Tuščia - numatytasis tekstas su rekvizitais ir pristatymo sąlygomis"
    })}`;
  const links = c => (Array.isArray(c.menu?.footer) ? c.menu.footer : []);
  mkContentPage(main, m, {
    title,
    back,
    html: c => `${groupHTML(navRow({ href: `admin/nustatymai/imone?rinka=${encodeURIComponent(m.code)}`, ico: "doc", tone: "blue", title: "Įmonės rekvizitai ir kontaktai", sub: c.company?.name ? esc(c.company.name) : "" }))}
${groupHTML(legal(c, "salygos", "Pirkimo sąlygos ir grąžinimas"), { head: "Pirkimo sąlygos", foot: "Paragrafai - tuščia eilutė, antraštė - eilutė su „## “. Grąžinimo tvarka - šiame tekste." })}
${groupHTML(legal(c, "privatumas", "Privatumo politika"), { head: "Privatumas ir slapukai" })}
<h2 class="igHead">Poraštės nuorodos</h2><div class="ig" id="mkLinks">${[...links(c), {}, {}]
      .slice(0, Math.max(2, links(c).length + 1))
      .map((x, i) => `${mkLangField(`fl${i}`, `Nuoroda ${i + 1}`, x.label, L, { max: 60 })}${sfld(`flh${i}`, "Adresas", x.href || "", { max: 200, ph: "pagalba arba https://…" })}`)
      .join("")}</div><p class="igFoot">Rodoma poraštės apačioje šalia sąlygų ir privatumo. Tuščia - nerodoma.</p>`,
    read: f => {
      const lg = slug => {
        const t = mkLangVal(f, `t_${slug}`, L);
        return { ...mkLangVal(f, `l_${slug}`, L), ...Object.fromEntries(Object.entries(t).map(([k, v]) => [`title_${k}`, v])) };
      };
      const foot = [];
      for (let i = 0; f[`flh${i}`]; i++) {
        const href = f[`flh${i}`].value.trim().replace(/^\/+(?!\/)/, "");
        const label = mkLangVal(f, `fl${i}`, L);
        if (href && Object.keys(label).length) foot.push({ href, label });
      }
      return { patch: { legal: { salygos: lg("salygos"), privatumas: lg("privatumas") }, menu: { ...(mkContentOf(m.code).menu || {}), footer: foot } } };
    }
  });
}

// h) SEO - pradžios puslapio pavadinimas, aprašymas, nuotrauka dalijantis (1200 × 630) kiekviena kalba
function mkSeo(main, m, seq, { title, back }) {
  const L = m.locales;
  const og = { ...(mkContentOf(m.code).seo?.og || {}) };
  const ogHTML = () =>
    L.map(
      l =>
        `<div class="mkOg"><span>${esc(MK_LANG[l])}</span>${og[l] ? `<img src="${esc(og[l])}" alt="" />` : `<i>${glyph("image")}</i>`}<label class="axLink">${og[l] ? "Pakeisti" : "Įkelti"}<input type="file" accept="image/*" hidden data-mk-og="${l}" /></label>${
          og[l] ? `<button type="button" class="axLink danger" data-mk-og-rm="${l}">Pašalinti</button>` : ""
        }</div>`
    ).join("");
  const form = mkContentPage(main, m, {
    title,
    back,
    html: c => `${groupHTML(
      `${mkLangField("st", "Pavadinimas (title)", c.seo?.title, L, { max: 70, ph: "Vaidore - kvapai namams" })}${mkLangField("sd", "Aprašymas (description)", c.seo?.desc, L, { long: true, max: 160, rows: 3 })}`,
      { head: "Pradžios puslapis", foot: "Pavadinimas iki 60 ženklų, aprašymas iki 155. Tuščia - numatytieji. Kitų puslapių pavadinimai sudaromi automatiškai." }
    )}<h2 class="igHead">Nuotrauka dalijantis</h2><div class="ig mkOgs" id="mkOgs">${ogHTML()}</div><p class="igFoot">1200 × 630, JPG. Rodoma Facebook, Messenger, WhatsApp, LinkedIn.</p>`,
    read: f => ({ patch: { seo: { ...(mkContentOf(m.code).seo || {}), title: mkLangVal(f, "st", L), desc: mkLangVal(f, "sd", L), og: { ...og } } } })
  });
  form.addEventListener("change", async e => {
    const inp = e.target.closest("[data-mk-og]");
    if (!inp) return;
    const file = inp.files[0];
    inp.value = "";
    if (!file) return;
    const lab = inp.closest("label");
    lab.classList.add("loading");
    try {
      [og[inp.dataset.mkOg]] = await uploadImages([file], `og/${m.code}`, 1200);
      $("#mkOgs", form).innerHTML = ogHTML();
      hydrateIcons(form);
      A.dirty = true;
    } catch (err) {
      toast(errText(err), { icon: "info" });
    } finally {
      lab.classList.remove("loading");
    }
  });
  form.addEventListener("click", e => {
    const b = e.target instanceof Element && e.target.closest("[data-mk-og-rm]");
    if (!b) return;
    delete og[b.dataset.mkOgRm];
    $("#mkOgs", form).innerHTML = ogHTML();
    hydrateIcons(form);
    A.dirty = true;
  });
}

// i) Marketingas - analitika (augimo įrankiai, atskiras skyrius) ir laiškai (siuntėjo vardas, pastaba patvirtinimo laiške)
function mkMarketing(main, m, seq, { title, back }) {
  const L = m.locales;
  mkContentPage(main, m, {
    title,
    back,
    html: c => `${groupHTML(
      SECTIONS.augimas
        ? navRow({ href: `admin/augimas?rinka=${encodeURIComponent(m.code)}`, ico: "chart", tone: "orange", title: "Augimo įrankiai", sub: "GA4, Meta Pixel, Google Ads ir kt. - kurie įjungti šiame domene" })
        : navRow({ href: "admin/nustatymai/matavimas", ico: "chart", tone: "orange", title: "Lankytojų matavimas", sub: "Plausible, Vercel Web Analytics - be slapukų, visuose domenuose" }),
      { head: "Analitika ir reklama", foot: SECTIONS.augimas ? "" : "Reklamos žymos (GA4, Meta Pixel, Google Ads) kiekvienai rinkai - augimo įrankiuose; jos įjungiamos tik su slapukų sutikimu." }
    )}
${groupHTML(
  `${sfld("fromName", "Siuntėjo vardas", c.mail?.fromName || "", { max: 60, ph: "Vaidore" })}${sfld("replyTo", "Atsakymai į", c.mail?.replyTo || "", { type: "email", max: 120, ph: "nebūtina" })}${mkLangField("mailNote", "Pastaba patvirtinimo laiške", c.mail?.note, L, {
    long: true,
    max: 600,
    ph: "Pvz. pristatome per 2-4 d. d., muitai įskaičiuoti."
  })}`,
  { head: "Laiškai pirkėjams", foot: "Siuntimo adresas - patvirtintas domenas (Resend). Pastaba - patvirtinimo laiško pabaigoje, pirkėjo kalba." }
)}`,
    read: f => {
      const replyTo = f.replyTo.value.trim();
      return {
        patch: { mail: { ...(mkContentOf(m.code).mail || {}), fromName: f.fromName.value.trim(), replyTo, note: mkLangVal(f, "mailNote", L) } },
        errors: [replyTo && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(replyTo) && "Patikrinkite el. pašto adresą"].filter(Boolean)
      };
    }
  });
}

// ── Užsakymų ir statistikos filtras pagal rinką ───────
const mkTagHTML = o => (MKX.list.length > 1 ? `<span class="mkTag">${esc(String(o.market || "eu").toUpperCase())}</span>` : "");
function mkFilterHTML(cur, attrName, counts = null) {
  if (MKX.list.length < 2) return "";
  return segHTML([["", "Visos", counts ? counts[""] : null], ...MKX.list.map(m => [m.code, m.code.toUpperCase(), counts ? counts[m.code] || 0 : null])], cur, attrName);
}
// Suma eurais (statistikai „Visos“): kitos valiutos užsakymas - pagal rinkos kursą (apytiksliai)
function mkEurCents(o) {
  const cur = String(o.currency || "EUR").toUpperCase();
  if (cur === "EUR") return o.amount_total || 0;
  const m = mkOf(o.market) || MKX.list.find(x => x.currency === cur);
  return Math.round((o.amount_total || 0) / (m?.pricing.rate || 1));
}
