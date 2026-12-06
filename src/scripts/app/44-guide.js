// 44 - Kvapų gidas (v76, „kvapu-gidas“ - EN „scent-guide“, PL „przewodnik-zapachow“): visi VAIDORE kvapai ir juos
// įkvėpę originalai vienoje vietoje. Duomenys - tik iš katalogo (prekės su bendru kvapu p.scent, kvapų lentelė scents):
// administravime pridėtas kvapas gide atsiranda pats. Kvapo pobūdis (Gaivūs ir vaisiniai / Sumedėję ir aštrūs / Saldūs ir
// ambriniai) - scents.accords (administravime „Kvapai“ → kvapas → „Kvapų gidas“); be jo - pagal kvapo šeimą (GD_FAM).
// Paieška vienu lauku (VAIDORE pavadinimas, originalas, prekės ženklas, natos, šeima; be diakritikų ir didžiųjų raidžių),
// filtrų kapsulės (lytis + pobūdis, derinamos tarpusavyje ir su paieška), būsena adrese (?q=…&f=men,woody) - nuoroda
// dalijama. Dizainas - kaip prekės puslapio rinkinio blokas (.pdKit*, 14-discover.css): „GIDAS“ antraštėlė didžiosiomis,
// didelis plonas pavadinimas, plonos linijos, juodos kapsulės. Stiliai - 20-guide.css, reikšmės - 01-tokens.css (--gd-*).
const GD_ACC = ["fresh", "woody", "sweet"];
// Be scents.accords - pagal kvapo šeimą (gėlių kvapai - dažniausiai vaisiniai-gėlių, todėl „Gaivūs ir vaisiniai“)
const GD_FAM = { sviezi: ["fresh"], geliu: ["fresh"], medienos: ["woody"], ambros: ["sweet"], gurmaniski: ["sweet"] };
// Adreso f reikšmės - nepriklauso nuo kalbos (nuoroda veikia ir kitoje kalboje)
const GD_GENDER = { men: "vyrams", women: "moterims", unisex: "unisex" };
const GD_PILLS = [
  ["men", "gender"],
  ["women", "gender"],
  ["unisex", "gender"],
  ["fresh", "acc"],
  ["woody", "acc"],
  ["sweet", "acc"]
];
const GD_POPULAR = ["Aventus", "Baccarat Rouge 540", "Sauvage", "J'adore", "Black Opium", "Good Girl"];
// Paieškos raktas: be diakritikų, „ł“ → „l“, skyrybos ženklai - tarpai („J'adore“ → „j adore“)
const gdFold = s =>
  fold(s)
    .replace(/ł/g, "l")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const gdWords = q => gdFold(q).split(" ").filter(Boolean);

let gdMemo = { of: null, list: [] };
function GUIDE() {
  if (gdMemo.of === PRODUCTS) return gdMemo.list;
  const by = new Map();
  for (const p of PRODUCTS) {
    if (!TYPE.get(typeOf(p))?.scented || isDevice(p)) continue;
    const key = p.scent || (p.inspired ? `o-${gdFold(p.inspired).replace(/ /g, "-")}` : "");
    if (key) (by.get(key) || by.set(key, []).get(key)).push(p);
  }
  const sets = SCENT_SETS();
  const list = [...by].map(([id, items]) => {
    items.sort((a, b) => typeIx(a) - typeIx(b) || a.rank - b.rank);
    const s = SCENT_INFO.get(id) || {};
    const lead = items.find(x => inspImg(x)) || items.find(x => x.inspired) || items[0];
    const np = items.find(x => x.notes?.top?.length || x.notes?.heart?.length) || lead;
    const own = (Array.isArray(s.accords) ? s.accords : []).filter(a => GD_ACC.includes(a));
    const acc = own.length ? own : GD_FAM[lead.family] || [];
    const insp = inspiredOf(lead);
    const { brand, name: orig } = splitInspired(insp);
    const name = L(s, "name") || (p => (p.scent ? p.scent.toUpperCase() : L(p, "name")))(lead);
    const forms = [...new Set(items.map(formName))];
    const allNotes = [...np.notes.top, ...np.notes.heart, ...np.notes.base].filter(Boolean);
    const buy = items.find(inStock) || items[0];
    const ix = gdFold(
      [name, insp, brand, orig, `${brand}${orig}`.replace(/\W+/g, ""), orig.replace(/\W+/g, ""), familyName(lead.family), ...allNotes, ...allNotes.map(noteName), ...forms].join(" ")
    );
    return {
      id,
      name,
      lead,
      items,
      gender: lead.gender,
      family: lead.family,
      acc,
      insp,
      brand,
      orig,
      notes: mainNotes(np, 3),
      forms,
      href: sets.has(id) ? `rinkiniai/${id}` : productUrl(buy),
      ix,
      nameF: gdFold(name),
      origF: gdFold(orig),
      brandF: gdFold(brand),
      rank: Math.min(...items.map(x => x.rank ?? 999))
    };
  });
  list.sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name));
  gdMemo = { of: PRODUCTS, list };
  return list;
}

// ── Būsena (adresas: ?q=…&f=men,woody) ──
const gd = { q: "", gender: "", acc: "", t: 0 };
function gdFromUrl() {
  const ps = urlParams();
  gd.q = (ps.get("q") || "").slice(0, 80);
  const f = (ps.get("f") || "").split(",");
  gd.gender = f.find(x => GD_GENDER[x]) || "";
  gd.acc = f.find(x => GD_ACC.includes(x)) || "";
}
function gdQuery() {
  const ps = new URLSearchParams();
  if (gd.q.trim()) ps.set("q", gd.q.trim());
  const f = [gd.gender, gd.acc].filter(Boolean).join(",");
  if (f) ps.set("f", f);
  const s = ps.toString();
  return s ? `?${s}` : "";
}
const gdSync = () => history.replaceState(history.state, "", absUrl(`kvapu-gidas${gdQuery()}`));

// Atitikimas ir svarba: pavadinimo / originalo pradžia - aukščiau nei natos
function gdScore(x, words) {
  if (!words.length) return 1;
  let sc = 0;
  for (const w of words) {
    if (!x.ix.includes(w)) return 0;
    sc += x.nameF.startsWith(w) || x.origF.startsWith(w) ? 6 : x.origF.includes(w) || x.nameF.includes(w) ? 4 : x.brandF.includes(w) ? 3 : 1;
  }
  return sc;
}
const gdPass = (x, { gender = gd.gender, acc = gd.acc } = {}) => (!gender || forGender(x, GD_GENDER[gender])) && (!acc || x.acc.includes(acc));
function gdResults(over = {}) {
  const words = gdWords(gd.q);
  return GUIDE()
    .map(x => [x, gdScore(x, words)])
    .filter(([x, sc]) => sc > 0 && gdPass(x, over))
    .sort((a, b) => b[1] - a[1] || a[0].rank - b[0].rank)
    .map(([x]) => x);
}

// Paryškinimas: rasti žodžiai - <mark> (palyginimas be diakritikų, rodomas originalus tekstas)
function gdMark(text, words) {
  const s = String(text || "");
  if (!words.length) return esc(s);
  const map = [];
  let f = "";
  [...s].forEach((ch, i) => {
    const c = fold(ch).replace(/ł/g, "l");
    for (const k of c) {
      f += /[a-z0-9]/.test(k) ? k : " ";
      map.push(i);
    }
  });
  const chars = [...s];
  const on = new Array(chars.length).fill(false);
  for (const w of words)
    for (let at = f.indexOf(w); at >= 0; at = f.indexOf(w, at + 1)) for (let j = at; j < at + w.length; j++) on[map[j]] = true;
  let out = "";
  let open = false;
  chars.forEach((ch, i) => {
    if (on[i] && !open) (out += "<mark>"), (open = true);
    if (!on[i] && open) (out += "</mark>"), (open = false);
    out += esc(ch);
  });
  return open ? `${out}</mark>` : out;
}
// „Gal turėjote omenyje …?“ - artimiausias originalas / pavadinimas (Levenšteino atstumas iki 2)
function gdLev(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}
function gdSuggest(q) {
  const w = gdFold(q);
  if (w.length < 3) return "";
  let best = null;
  for (const x of GUIDE())
    for (const cand of [x.orig, x.name, x.brand].filter(Boolean)) {
      const words = gdFold(cand).split(" ");
      for (const part of [gdFold(cand), ...words]) {
        const d = gdLev(w, part.slice(0, Math.max(w.length, 3)));
        if (d <= (w.length > 5 ? 2 : 1) && (!best || d < best.d)) best = { d, text: part === gdFold(cand) ? cand : cand.split(/\s+/).find(y => gdFold(y) === part) || cand };
      }
    }
  return best?.text || "";
}

// ── Piešimas ──
const gdBottle = x => {
  const src = inspImg(x.lead);
  return src
    ? `<img class="gdOrig" ${imgAttrs(src, "(min-width: 1024px) 136px, 112px")} alt="" width="120" height="120" loading="lazy" decoding="async" />`
    : `<span class="gdOwn">${artImg(x.lead, { sizes: "(min-width: 1024px) 136px, 112px" })}</span>`;
};
// Natos: trys apvalios tikrų ingredientų nuotraukos (persidengia, kaip programėlėje) ir pavadinimai vienoje eilutėje
function gdNotesHTML(x, words) {
  if (!x.notes.length) return "";
  const pics = x.notes
    .map(n => {
      const img = noteImg(n);
      return img ? `<img src="${esc(img)}" alt="" width="34" height="34" loading="lazy" decoding="async" />` : `<i>${esc(noteName(n).trim().charAt(0).toUpperCase())}</i>`;
    })
    .join("");
  const names = x.notes.map(n => `<span data-gd-t="${esc(noteName(n))}">${gdMark(noteName(n), words)}</span>`).join('<i class="gdDot">·</i>');
  return `<span class="gdPics" aria-hidden="true">${pics}</span><span class="gdNoteTxt">${names}</span>`;
}
function gdInspHTML(x, words) {
  if (!x.insp) return "";
  return `<span class="gdInsp"><span class="inspPre">${esc(t("insp.pre"))}&nbsp;</span>${x.brand ? `<b class="inspBrand" data-gd-t="${esc(x.brand)}">${gdMark(x.brand, words)}</b> ` : ""}<b class="inspName" data-gd-t="${esc(x.orig)}">${gdMark(x.orig, words)}</b></span>`;
}
function gdCardHTML(x) {
  const fam = [familyName(x.family), GENDER_NAME[x.gender]].filter(Boolean).join(" · ");
  const aria = [x.name, x.insp ? inspText(x.insp) : "", fam, x.notes.map(noteName).join(", "), tn("dc.forms", x.items.length), t("gd.cta")].filter(Boolean).join(". ");
  return `<li class="gdItem" data-gd="${esc(x.id)}"><a class="gdCard" href="${esc(x.href)}" data-nav aria-label="${esc(aria)}"><span class="gdArt" aria-hidden="true">${gdBottle(x)}</span><span class="gdTop"><span class="gdFam">${esc(fam)}</span><span class="gdName" data-gd-t="${esc(x.name)}">${esc(x.name)}</span>${gdInspHTML(x, [])}</span><span class="gdNotes">${gdNotesHTML(x, [])}</span><span class="gdFoot"><span class="gdForms">${esc(tn("dc.forms", x.items.length))}</span><span class="gdCta"><span>${esc(t("gd.cta"))}</span>${glyph("arrow-right")}</span></span></a></li>`;
}
function gdPillsHTML() {
  return `<button class="gdPill" type="button" data-gd-f="" aria-pressed="true"><span>${esc(t("gd.f.all"))}</span><small data-gd-n></small></button>${GD_PILLS.map(
    ([f, g], i) => `${g === "acc" && GD_PILLS[i - 1]?.[1] !== "acc" ? '<span class="gdSep" aria-hidden="true"></span>' : ""}<button class="gdPill" type="button" data-gd-f="${f}" aria-pressed="false"><span>${esc(t(`gd.f.${f}`))}</span><small data-gd-n></small></button>`
  ).join("")}`;
}
function guideHTML() {
  return `<article class="gd">
<header class="gdHead"><p class="gdEye">${esc(t("gd.eyebrow"))}</p><h1 class="gdH1">${esc(t("gd.title"))}</h1><p class="gdLead">${esc(nb(t("gd.lead")))}</p></header>
<div class="gdSentinel" aria-hidden="true"></div>
<div class="gdBar"><form class="gdSearch" role="search" data-gd-form><span class="gdSIco" aria-hidden="true">${glyph("search")}</span><input id="gdQ" type="search" name="q" maxlength="80" placeholder="${esc(t("gd.ph"))}" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" aria-label="${esc(t("gd.searchAria"))}" aria-controls="gdList" /><button class="gdClear" type="button" data-gd-clear aria-label="${esc(t("gd.clear"))}" hidden>${glyph("x")}</button><kbd class="gdKbd" aria-hidden="true">/</kbd></form>
<div class="gdPills" role="group" aria-label="${esc(t("gd.filters"))}">${gdPillsHTML()}</div></div>
<p class="gdCount" id="gdCount" aria-live="polite"></p>
<ol class="gdList" id="gdList">${GUIDE().map(gdCardHTML).join("")}</ol>
<div class="gdEmpty" id="gdEmpty" hidden><p class="gdEmptyT"></p><p class="gdEmptyS"></p><div class="gdEmptyBtns"></div></div>
<aside class="gdLegal"><p>${esc(t("gd.legal"))}</p></aside>
</article>`;
}

// Taikyti būseną: kapsulės, skaičiai, kortelių tvarka ir matomumas, paryškinimas, tuščia būsena
function gdApply({ animate = true } = {}) {
  const root = $(".gd");
  if (!root) return;
  const words = gdWords(gd.q);
  const res = gdResults();
  const show = new Set(res.map(x => x.id));
  const list = $("#gdList", root);
  const items = new Map($$(".gdItem", list).map(li => [li.dataset.gd, li]));
  // Tvarka: paieškoje - pagal svarbą, be jos - kaip parduotuvėje (rank)
  const order = [...res, ...GUIDE().filter(x => !show.has(x.id))];
  let k = 0;
  const motion = animate && !reduceMotion();
  order.forEach(x => {
    const li = items.get(x.id);
    if (!li) return;
    list.appendChild(li);
    const was = !li.hidden;
    li.hidden = !show.has(x.id);
    if (!li.hidden) {
      // Paryškinimas tik pasikeitus užklausai
      if (li.dataset.q !== gd.q) {
        li.dataset.q = gd.q;
        $$("[data-gd-t]", li).forEach(el => (el.innerHTML = gdMark(el.dataset.gdT, words)));
      }
      if (motion && (!was || li.classList.contains("gdIn"))) {
        li.style.setProperty("--i", Math.min(k, 9));
        replayClass(li, "gdIn");
      }
      k++;
    }
  });
  $("#gdCount", root).textContent = tn("gd.count", res.length);
  // Kapsulės: pasirinkta - juoda; skaičius - kiek būtų rezultatų paspaudus (su ta pačia paieška ir kita grupe)
  $$("[data-gd-f]", root).forEach(b => {
    const f = b.dataset.gdF;
    const def = GD_PILLS.find(p => p[0] === f);
    const on = !f ? !gd.gender && !gd.acc : gd.gender === f || gd.acc === f;
    const n = !f ? gdResults({ gender: "", acc: "" }).length : gdResults(def[1] === "gender" ? { gender: f } : { acc: f }).length;
    b.setAttribute("aria-pressed", String(on));
    b.classList.toggle("zero", !n && !on);
    $("[data-gd-n]", b).textContent = n;
  });
  const qIn = $("#gdQ", root);
  if (qIn && document.activeElement !== qIn) qIn.value = gd.q;
  $("[data-gd-clear]", root).hidden = !gd.q;
  // Nieko nerasta: ką ieškojo, pasiūlymas („Gal turėjote omenyje …?“), išvalyti paiešką / filtrus, populiarūs originalai
  const empty = $("#gdEmpty", root);
  empty.hidden = res.length > 0;
  if (!res.length) {
    const sug = gd.q ? gdSuggest(gd.q) : "";
    const fil = gd.gender || gd.acc;
    $(".gdEmptyT", empty).textContent = gd.q ? t("gd.none", { q: gd.q.trim() }) : t("gd.noneF");
    $(".gdEmptyS", empty).innerHTML = sug ? `${esc(t("gd.didYou"))} <button class="gdLink" type="button" data-gd-try="${esc(sug)}">${esc(sug)}</button>?` : esc(t("gd.noneTip"));
    $(".gdEmptyBtns", empty).innerHTML = `${gd.q ? `<button class="btn primary" type="button" data-gd-clear>${esc(t("gd.clear"))}</button>` : ""}${
      fil ? `<button class="btn ghost" type="button" data-gd-reset>${esc(t("gd.clearF"))}</button>` : ""
    }<div class="gdTry">${GD_POPULAR.filter(p => GUIDE().some(x => x.orig && gdFold(x.orig).includes(gdFold(p))))
      .slice(0, 4)
      .map(p => `<button class="gdChip" type="button" data-gd-try="${esc(p)}">${esc(p)}</button>`)
      .join("")}</div>`;
  }
}
// Paieškos laukas: rašant - iškart (be perkrovimo), adresas atnaujinamas po 250 ms
function gdSetQ(v, { url = true } = {}) {
  gd.q = String(v || "").slice(0, 80);
  gdApply();
  clearTimeout(gd.t);
  if (url) gd.t = setTimeout(gdSync, 250);
}
// Prilipusi paieškos juosta: kai prilipusi - šešėlis; rašant toliau puslapyje - rezultatai pradedami nuo viršaus
let gdIO = null;
function gdBind(root) {
  const bar = $(".gdBar", root);
  const sen = $(".gdSentinel", root);
  gdIO?.disconnect();
  // Prilipimo riba - juostos „top“ (telefone - po header'iu, kompiuteryje - 0); matuojama po išdėstymo (v63)
  if (bar && sen && "IntersectionObserver" in window)
    measure(
      () => parseFloat(getComputedStyle(bar).top) || 0,
      top => {
        if (!sen.isConnected) return;
        gdIO = new IntersectionObserver(([e]) => bar.classList.toggle("stuck", !e.isIntersecting && e.boundingClientRect.top < top + 1), { rootMargin: `-${Math.round(top)}px 0px 0px 0px` });
        gdIO.observe(sen);
      }
    );
  const q = $("#gdQ", root);
  q.addEventListener("input", () => {
    gdSetQ(q.value);
    if (bar.classList.contains("stuck")) {
      const top = $("#gdList", root).getBoundingClientRect().top - bar.getBoundingClientRect().bottom - 12;
      if (top < 0) window.scrollBy(0, top);
    }
  });
  q.addEventListener("keydown", e => {
    if (e.key === "Escape" && q.value) {
      e.preventDefault();
      q.value = "";
      gdSetQ("");
    }
    // ↓ - į pirmą rezultatą
    if (e.key === "ArrowDown") {
      const first = $$("#gdList .gdItem:not([hidden]) .gdCard", root)[0];
      if (first) e.preventDefault(), first.focus();
    }
  });
  $("[data-gd-form]", root).addEventListener("submit", e => {
    e.preventDefault();
    q.blur(); // telefone - paslepiama klaviatūra, rezultatai matomi
    clearTimeout(gd.t);
    gdSync();
  });
}
function renderGuide() {
  const root = $("#infoRoot");
  gdFromUrl();
  root.innerHTML = guideHTML();
  gdApply({ animate: false });
  gdBind(root);
  document.title = `${t("gd.metaTitle")} | ${SET.shop}`;
}
document.addEventListener("click", e => {
  const tx = e.target instanceof Element ? e.target : null;
  if (!tx || !tx.closest(".gd")) return;
  const pill = tx.closest("[data-gd-f]");
  if (pill) {
    const f = pill.dataset.gdF;
    const def = GD_PILLS.find(p => p[0] === f);
    if (!f) (gd.gender = ""), (gd.acc = "");
    else if (def[1] === "gender") gd.gender = gd.gender === f ? "" : f;
    else gd.acc = gd.acc === f ? "" : f;
    gdApply();
    gdSync();
    return;
  }
  if (tx.closest("[data-gd-clear]")) {
    gdSetQ("");
    const q = $("#gdQ");
    q.value = "";
    q.focus();
    return;
  }
  if (tx.closest("[data-gd-reset]")) {
    gd.gender = gd.acc = "";
    gdApply();
    return gdSync();
  }
  const tr = tx.closest("[data-gd-try]");
  if (tr) {
    const q = $("#gdQ");
    q.value = tr.dataset.gdTry;
    gdSetQ(q.value);
  }
});
// „/“ - į paieškos lauką (kompiuteryje), kai nerašoma kitur
document.addEventListener("keydown", e => {
  if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey || ui.view !== "info" || ui.path !== "kvapu-gidas") return;
  const a = document.activeElement;
  if (a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) return;
  const q = $("#gdQ");
  if (q) e.preventDefault(), q.focus();
});

// ── Kitur parduotuvėje ──
// Gidas rodomas (meniu, poraštė, pradžia, prekės puslapis, paieška), kai turime bent 3 kvapus
function guideOn() {
  return GUIDE().length >= 3;
}
// Pradžios puslapis: kompaktiškas „Raskite savo kvapą“ - paieškos laukas ir populiarūs originalai (veda į gidą)
// v76b: kaip rinkinio blokas prekės puslapyje - antraštė centre, originalų buteliukai baltame fone (aukščiausias -
// centre), paieška, populiarūs originalai → VAIDORE kvapas (eilutės kaip rinkinio sąrašas), juoda kapsulė į gidą
function guideHomeHTML() {
  const list = GUIDE();
  if (!guideOn()) return "";
  const pop = [...new Set(GD_POPULAR.map(p => list.find(x => x.orig && gdFold(x.orig).includes(gdFold(p)))).filter(Boolean))];
  const rows = pop.slice(0, 4);
  const shelf = [...new Set([...pop, ...list])].filter(x => inspImg(x.lead)).slice(0, 5);
  // Populiariausias - centre (aukščiausias), kiti - šonuose
  const stage = [3, 1, 0, 2, 4].map(k => shelf[k]).filter(Boolean);
  // v76c: juoda satino juosta kaip kitų pradžios skyrių (bandHTML - 07-home.js), po ja - sakinys, buteliukai, paieška
  return `${bandHTML(t("gd.name"), t("gd.title"), "kvapu-gidas")}<div class="wrap"><div class="gdHome"><div class="gdHomeIntro"><p class="gdHomeLead">${esc(
    nb(t("gd.homeLead"))
  )}</p></div>${
    stage.length >= 3
      ? `<div class="gdHomeStage" aria-hidden="true">${stage.map((x, i) => `<img ${imgAttrs(inspImg(x.lead), "(min-width: 1024px) 130px, 22vw")} alt="" width="160" height="160" loading="lazy" decoding="async" style="--i:${i}" />`).join("")}</div>`
      : ""
  }<div class="gdHomeBody"><form class="gdSearch gdHomeForm" role="search" data-gd-home><span class="gdSIco" aria-hidden="true">${glyph("search")}</span><input type="search" name="q" maxlength="80" placeholder="${esc(
    t("gd.ph")
  )}" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" aria-label="${esc(t("gd.searchAria"))}" /><button class="gdGo" type="submit" aria-label="${esc(t("gd.go"))}">${glyph("arrow-right")}</button></form>${
    rows.length ? `<ul class="gdHomeList">${rows.map(x => `<li><a href="${esc(x.href)}" data-nav>${gdInspHTML(x, [])}<b>${esc(x.name)}</b>${glyph("chev-right")}</a></li>`).join("")}</ul>` : ""
  }<a class="gdHomeCta" href="kvapu-gidas" data-nav><span>${esc(t("gd.homeAll"))}</span>${glyph("arrow-right")}</a></div></div></div>`;
}
document.addEventListener("submit", e => {
  const f = e.target instanceof Element && e.target.closest("[data-gd-home]");
  if (!f) return;
  e.preventDefault();
  const v = f.elements.q.value.trim();
  navigate(v ? `kvapu-gidas?q=${encodeURIComponent(v)}` : "kvapu-gidas");
});
// Prekės puslapyje po rinkinio bloku: „Nežinote, kurį kvapą rinktis? Kvapų gidas →“
const guideLinkHTML = () =>
  guideOn() ? `<p class="gdPdLink"><a href="kvapu-gidas" data-nav><span>${esc(t("gd.pdAsk"))}</span><b>${esc(t("gd.name"))}</b>${glyph("arrow-right")}</a></p>` : "";
// Paieškos pasiūlymuose: įvedus originalo pavadinimą („Aventus“, „Dior“) - atitinkamas VAIDORE kvapas viršuje
function guideSuggHTML(q) {
  const words = gdWords(q);
  if (!words.length || gdFold(q).length < 3) return "";
  const hits = GUIDE()
    .filter(x => x.insp && words.every(w => `${x.brandF} ${x.origF} ${x.origF.replace(/ /g, "")}`.includes(w)))
    .slice(0, 2);
  return hits
    .map(
      x =>
        `<a class="sugg gdSugg" href="${esc(x.href)}" data-nav><span class="gdSuggArt" aria-hidden="true">${gdBottle(x)}</span><span><small>${esc(t("gd.suggFor", { q: x.orig }))}</small><b>${esc(x.name)}</b>${gdInspHTML(x, words)}</span>${glyph("chev-right")}</a>`
    )
    .join("");
}
