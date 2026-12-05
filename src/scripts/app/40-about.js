// 40 - „Apie Vaidore“ (/apie-mus, v69): vientisas pasakojimas be išgalvotų faktų - viskas iš nustatymų ir katalogo.
//   1. Pradžia: „Mūsų istorija“ (settings.story.title), pagrindinė mintis, istorijos tekstas (settings.story.text) ir
//      gyva kvapų vitrina - tikrų to paties kvapo gaminių studijinė nuotrauka (setStageHTML, 31-discover.js), kvapų kapsulės
//      (keičiasi pačios kas --ab-dwell, kol vitrina matoma; paspaudus - sustoja), originalas „Įkvėpti …“, „Peržiūrėti rinkinį“.
//   2. Skaičiai (juodas satinas): kvapai, kategorijos, išsiuntimas, grąžinimas - iš katalogo ir nustatymų, skaičiuojami
//      nuo nulio pasirodžius ekrane.
//   3. Trys idėjos kortelėmis: originalai (tikros originalų nuotraukos), viena kvapo linija visomis formomis (rinkinio
//      nuotrauka), natos be žargono (tikros natų nuotraukos - pasirinkto kvapo viršutinės, širdies ir bazinės natos).
//   4. Kategorijos (tos pačios plytelės kaip pradžioje), 5. Pažadai (pristatymas, nemokamai nuo, grąžinimas, apmokėjimas,
//      atsiliepimai), 6. Kvietimas (satinas), 7. Rekvizitai. Telefone - kaip iOS programėlė, kompiuteryje - stulpeliai.
// Judesys - tik transform / opacity; be judesio - viskas iškart, vitrina nesikeičia pati.
const AB_SETS = 8;
// Pažaduose vidurkis rodomas tik nuo tiek atsiliepimų (vienas ar du - dar ne įrodymas)
const AB_REV_MIN = 5;
const abSets = () => [...SCENT_SETS().values()].filter(s => s.items.some(inStock)).slice(0, AB_SETS);
const abLead = s => s.items.find(x => inspImg(x)) || s.items[0];
const abState = { i: 0, manual: false };

// Natos: po vieną kiekvieno lygio - pirmiausia su tikra nuotrauka
function abNotesHTML(s) {
  const n = s?.notes || {};
  const tiers = [
    ["top", t("story.top")],
    ["heart", t("story.heart")],
    ["base", t("story.base")]
  ].filter(([k]) => (n[k] || []).length);
  if (!tiers.length) return "";
  return tiers
    .map(([k, label]) => {
      const list = n[k].filter(Boolean);
      const x = list.find(v => noteImg(v)) || list[0];
      const img = noteImg(x);
      return `<li class="abNote"><span class="abNoteArt">${
        img ? `<img src="${esc(img)}" alt="" loading="lazy" decoding="async" />` : `<i aria-hidden="true">${esc(noteName(x).trim().charAt(0).toUpperCase())}</i>`
      }</span><small>${esc(label)}</small><b>${esc(noteName(x))}</b></li>`;
    })
    .join("");
}
// Vitrinos apačia: originalas, kiek gaminių, nuoroda į rinkinį
function abMetaHTML(s) {
  const lead = abLead(s);
  const n = s.items.filter(inStock).length;
  return `<b class="abName">${esc(s.name)}</b>${inspiredOf(lead) ? `<span class="abInsp">${inspiredHTML(lead, "pd")}</span>` : ""}<a class="abGo" href="rinkiniai/${esc(s.id)}" data-nav><span>${esc(
    tn("dc.forms", n)
  )}</span><span class="abGoCta">${esc(t("kit.cta"))}${glyph("chev-right")}</span></a>`;
}
const abLayerHTML = (s, on) =>
  `<div class="abLayer${on ? " on" : ""}" data-ab-layer="${esc(s.id)}"${on ? "" : ' aria-hidden="true"'}>${setStageHTML(s, { all: true, eager: on, fit: true })}</div>`;

function abHeroHTML(sets) {
  const st = SET.story || {};
  const s = sets[0];
  const text = L(st, "text") || L(SET, "tagline") || "";
  const show = s
    ? `<div class="abShow" data-ab-show><div class="abStage" data-ab-stage>${abLayerHTML(s, true)}</div>
<div class="abChips" role="tablist" aria-label="${esc(t("ab.pick"))}">${sets
        .map(
          (x, i) =>
            `<button class="abChip${i ? "" : " on"}" type="button" role="tab" aria-selected="${!i}" data-ab-chip="${i}"><span>${esc(x.name)}</span><i class="abProg" aria-hidden="true"></i></button>`
        )
        .join("")}</div>
<div class="abMeta" data-ab-meta aria-live="polite">${abMetaHTML(s)}</div></div>`
    : `<div class="abShow"><div class="abStage abStill">${stageHTML("collection", [...PRODUCTS].sort((a, b) => a.rank - b.rank).slice(0, 3), { cls: "storyStage" })}</div></div>`;
  return `<section class="abHero" aria-labelledby="abH1">
<div class="abIntro"><p class="abEye">${esc(L(st, "title") || t("about.title"))}</p><h1 id="abH1" class="abH1"><span>${esc(t("ab.h1a"))}</span> <span class="abH1b">${esc(t("ab.h1b"))}</span></h1>${text ? `<p class="abLeadTxt">${esc(nb(text))}</p>` : ""}
<div class="abCtas"><a class="btn primary" href="rinkiniai" data-nav>${t("ab.ctaSets")}</a><a class="btn ghost" href="visos-prekes" data-nav>${t("ab.ctaAll")}</a></div></div>
${show}</section>`;
}

// Skaičiai - tik tai, ką rodo katalogas ir nustatymai
function abStatsHTML() {
  const scents = new Set(PRODUCTS.filter(inStock).map(p => p.scent || "").filter(Boolean)).size;
  const types = typesInUse().length;
  const days = SET.returnDays || 14;
  const num = (n, unit = "") => `<b class="abNum"><span data-ab-count="${n}">${n}</span>${unit ? `<small>${esc(nb(unit))}</small>` : ""}</b>`;
  const items = [
    scents > 1 && [num(scents), tn("ab.stScents", scents)],
    types > 1 && [num(types), tn("ab.stTypes", types)],
    [`<b class="abNum">${esc(nb(dispatchText()))}</b>`, t("ab.stDispatch")],
    [num(days, t("ab.days")), t("ab.stReturn")]
  ].filter(Boolean);
  return `<section class="abStats" aria-label="${esc(t("ab.statsAria"))}"><ul class="abStatsIn">${items.map(([v, l]) => `<li class="abStat">${v}<span>${esc(l)}</span></li>`).join("")}</ul></section>`;
}

const abHeadHTML = (eye, title, line = "") =>
  `<header class="abHead"><p class="abEye">${esc(eye)}</p><h2 class="abH2">${esc(nb(title))}</h2>${line ? `<p class="abLine">${esc(nb(line))}</p>` : ""}</header>`;

// Trys idėjos
function abIdeasHTML(sets) {
  const s0 = sets[0];
  const origs = sets.filter(s => s.image).slice(0, 3);
  const pct = s0 ? maxSetPct(s0) : 0;
  const v1 = origs.length
    ? `<div class="abArt abOrigs" data-n="${origs.length}">${origs
        .map(
          s =>
            `<a class="abOrig" href="rinkiniai/${esc(s.id)}" data-nav aria-label="${esc(t("ab.origAria", { name: s.name, orig: s.inspired }))}"><span class="abOrigPh"><img ${imgAttrs(
              s.image,
              "160px"
            )} alt="" loading="lazy" decoding="async" /></span><small>${esc(inspText(splitInspired(s.inspired).brand || s.inspired))}</small></a>`
        )
        .join("")}</div>`
    : "";
  const v2 = s0 ? `<div class="abArt abForms">${setStageHTML(sets[1] || s0, { all: true, link: false, fit: true })}</div>` : "";
  const notes = abNotesHTML(s0);
  const v3 = notes ? `<div class="abArt abNotesArt"><ul class="abNotes" data-ab-notes>${notes}</ul><p class="abNotesOf" data-ab-notes-of>${esc(s0.name)}</p></div>` : "";
  const card = (no, art, title, text, href, cta) =>
    `<article class="abIdea" data-ab-rv>${art}<div class="abIdeaTxt"><span class="abNo">${no}</span><h3>${esc(nb(title))}</h3><p>${esc(nb(text))}</p>${
      href ? `<a class="abMore" href="${href}" data-nav>${esc(cta)}${glyph("chev-right")}</a>` : ""
    }</div></article>`;
  return `<section class="abSec abIdeasSec">${abHeadHTML(t("ab.ideasEye"), t("ab.ideasTitle"))}<div class="abIdeas">
${card("01", v1, t("ab.i1"), t("ab.i1Text"), "rinkiniai", t("ab.i1Cta"))}
${card("02", v2, t("ab.i2"), pct ? `${t("ab.i2Text")} ${t("ab.i2Save", { pct })}` : t("ab.i2Text"), "rinkiniai", t("ab.i2Cta"))}
${card("03", v3, t("ab.i3"), t("ab.i3Text"), s0 ? `rinkiniai/${esc(s0.id)}` : "", t("ab.i3Cta"))}
</div></section>`;
}

function abTilesHTML() {
  const tiles = homeTiles();
  if (tiles.length < 2) return "";
  return `<section class="abSec abCats">${abHeadHTML(t("ab.catsEye"), t("ab.catsTitle"))}<nav class="catTiles" data-ab-tiles aria-label="${esc(t("home.tiles"))}">${tiles
    .map((x, i) => tileHTML(x, i + 2))
    .join("")}</nav></section>`;
}

function abPromisesHTML() {
  const days = SET.returnDays || 14;
  const st = revStats(reviewsOf(PRODUCTS));
  const rows = [
    ["truck", t("ab.p1", { d: nb(dispatchText()) }), t("ab.p1Sub"), "pagalba#pristatymas"],
    ["gift", t("ab.p2", { price: eurShort(freeFrom()) }), t("ab.p2Sub"), "pagalba#pristatymas"],
    ["return", t("ab.p3", { n: days }), t("ab.p3Sub"), "pagalba#grazinimas"],
    ["lock", t("ab.p4"), t("ab.p4Sub"), "pagalba#apmokejimas"],
    ["star", t("ab.p5"), st.n >= AB_REV_MIN ? `${avgTxt(st.avg)} ★ · ${tn("ab.revN", st.n)}` : t("ab.p5Sub"), "atsiliepimai"]
  ];
  return `<section class="abSec abPromSec">${abHeadHTML(t("ab.promEye"), t("ab.promTitle"))}<div class="group abProm">${rows
    .map(
      ([ico, ti, sub, href]) =>
        `<a class="row abPr" href="${href}" data-nav data-ab-rv><span class="rowIco">${glyph(ico)}</span><span class="rowTxt">${esc(nb(ti))}<small>${esc(nb(sub))}</small></span><span class="chev">${glyph("chev-right")}</span></a>`
    )
    .join("")}</div></section>`;
}

function abCtaHTML() {
  return `<section class="abCta" data-ab-rv><p class="abEye">${esc(t("ab.ctaEye"))}</p><h2 class="abH2">${esc(nb(t("ab.ctaTitle")))}</h2><p class="abLine">${esc(nb(t("ab.ctaLine")))}</p><div class="abCtas"><a class="btn light" href="rinkiniai" data-nav>${t(
    "ab.ctaSets"
  )}</a><a class="btn outlineLight" href="visos-prekes" data-nav>${t("ab.ctaAll")}</a></div></section>`;
}

function abCompanyHTML() {
  const c = SET.company || {};
  const rows = [
    ["doc", filled(c.name) ? c.name : SET.shop, filled(c.code) ? t("company.code", { code: c.code }) + (filled(c.vat) ? ` · ${t("company.vat", { code: c.vat })}` : "") : "", ""],
    filled(c.address) && ["pin", c.address, t("ab.address"), ""],
    filled(c.email) && ["mail", c.email, nb(t("help.replyIn")), `mailto:${c.email}`],
    filled(c.phone) && ["phone", c.phone, nb(t("help.hours")), `tel:${String(c.phone).replace(/\s/g, "")}`]
  ].filter(Boolean);
  const row = ([ico, ti, sub, href]) => {
    const inner = `<span class="rowIco">${glyph(ico)}</span><span class="rowTxt">${esc(ti)}${sub ? `<small>${esc(sub)}</small>` : ""}</span>`;
    return href ? `<a class="row" href="${esc(href)}">${inner}<span class="chev">${glyph("chev-right")}</span></a>` : `<div class="row">${inner}</div>`;
  };
  return `<section class="abSec abCo">${abHeadHTML(t("ab.coEye"), t("about.company"))}<div class="group">${rows.map(row).join("")}</div></section>`;
}

function infoAboutHTML() {
  const sets = abSets();
  abState.i = 0;
  abState.manual = false;
  return `<div class="ab">${abHeroHTML(sets)}${abStatsHTML()}${abIdeasHTML(sets)}${abTilesHTML()}${abPromisesHTML()}${abCtaHTML()}${abCompanyHTML()}</div>`;
}

// ── Elgsena ──
function abSelect(root, i, { user = false } = {}) {
  const sets = abSets();
  const s = sets[i];
  if (!s) return;
  abState.i = i;
  if (user) {
    abState.manual = true;
    $("[data-ab-show]", root)?.classList.add("manual");
  }
  $$("[data-ab-chip]", root).forEach(b => {
    const on = Number(b.dataset.abChip) === i;
    b.classList.toggle("on", on);
    b.setAttribute("aria-selected", on);
    if (on && b.parentElement) {
      // aktyvi kapsulė - matoma eilėje (be puslapio slinkimo)
      const row = b.parentElement;
      measure(
        () => [b.offsetLeft, b.offsetWidth, row.clientWidth, row.scrollLeft],
        ([l, w, rw, sl]) => {
          if (l < sl + 8 || l + w > sl + rw - 8) row.scrollTo({ left: Math.max(0, l - (rw - w) / 2), behavior: reduceMotion() ? "auto" : "smooth" });
        }
      );
    }
  });
  const stage = $("[data-ab-stage]", root);
  if (stage) {
    // Sluoksniai: dabartinis ir kitas (iš anksto, kad nuotraukos būtų įsikėlusios); seni - pašalinami
    const want = [s, sets[(i + 1) % sets.length]];
    want.forEach((x, k) => {
      if (!$(`[data-ab-layer="${x.id}"]`, stage)) stage.insertAdjacentHTML("beforeend", abLayerHTML(x, false));
    });
    $$("[data-ab-layer]", stage).forEach(l => {
      const on = l.dataset.abLayer === s.id;
      l.classList.toggle("on", on);
      l.toggleAttribute("aria-hidden", !on);
      if (!want.some(x => x.id === l.dataset.abLayer)) setTimeout(() => !l.classList.contains("on") && l.remove(), 700);
    });
    bindStages(stage);
  }
  const meta = $("[data-ab-meta]", root);
  if (meta) {
    meta.innerHTML = abMetaHTML(s);
    replayClass(meta, "swap");
  }
  const notes = $("[data-ab-notes]", root);
  if (notes) {
    const html = abNotesHTML(s);
    if (html) {
      notes.innerHTML = html;
      $("[data-ab-notes-of]", root).textContent = s.name;
      replayClass(notes, "swap");
    }
  }
  const go = $(".abNotesArt", root)?.closest(".abIdea")?.querySelector(".abMore");
  if (go) go.setAttribute("href", `rinkiniai/${s.id}`);
}

let abObs = null;
function bindAbout(root) {
  abObs?.disconnect();
  bindStages(root);
  frameTiles(root);
  bindEdges(root);
  const show = $("[data-ab-show]", root);
  const still = reduceMotion() || !("IntersectionObserver" in window);
  if (show && !still) {
    show.classList.add("auto");
    // Kapsulės juostelė pasipildo (CSS animacija) - pasibaigus, kitas kvapas. Nematoma vitrina - sustoja.
    show.addEventListener("animationend", e => {
      if (!e.target.classList?.contains("abProg") || abState.manual) return;
      const n = abSets().length;
      if (n > 1) abSelect(root, (abState.i + 1) % n);
    });
  }
  if (still) {
    $$("[data-ab-count]", root).forEach(el => (el.textContent = el.dataset.abCount));
    return;
  }
  abObs = new IntersectionObserver(
    ents =>
      ents.forEach(en => {
        const el = en.target;
        if (el === show) return void show.classList.toggle("paused", !en.isIntersecting);
        if (!en.isIntersecting) return;
        el.classList.add("in");
        abObs.unobserve(el);
        $$("[data-ab-count]", el).forEach(abCount);
      }),
    { rootMargin: "0px 0px -8% 0px", threshold: 0.12 }
  );
  if (show) abObs.observe(show);
  $$("[data-ab-rv], .abStats", root).forEach(el => {
    el.classList.add("rv");
    abObs.observe(el);
  });
}
// Skaičius nuo 0 iki n per ~0,9 s (tik textContent - išdėstymas nesikeičia: tabular-nums)
function abCount(el) {
  const n = Number(el.dataset.abCount) || 0;
  const t0 = performance.now();
  const step = now => {
    const k = Math.min(1, (now - t0) / 900);
    el.textContent = Math.round(n * (1 - Math.pow(1 - k, 3)));
    if (k < 1) requestAnimationFrame(step);
  };
  el.textContent = "0";
  requestAnimationFrame(step);
}
document.addEventListener("click", e => {
  const b = e.target instanceof Element && e.target.closest("[data-ab-chip]");
  if (!b) return;
  abSelect(b.closest(".ab"), Number(b.dataset.abChip), { user: true });
});
