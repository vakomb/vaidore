// 07 - Pradžia: skaidrės, karuselės, produktų plytelės, atsiliepimai (tik tikri).
// Pradžia: skaidrės → karuselės (naujienos, populiariausi moterims / vyrams / unisex) → „Produktai“ (plytelės)
// → nuolaidos (jei yra) → atsiliepimai. Bėgančios privalumų juostos nėra (savininko prašymu).
// Skyrių antraštės - tamsios juostos per visą plotį.
const sampleFrom = () => Math.min(...PRODUCTS.filter(hasSample).map(p => p.sample));
// Pradžios skaidrės ir plytelės - iš nustatymų (25-home-config.js, administravimo skydelis „Pradžia“):
// nuotrauka arba Vaidore scena (24-stage.js), trumpas tekstas ir VIENAS aiškus veiksmas.
// Aukštis fiksuotas (CSS) - keičiantis skaidrėms ir kraunantis nuotraukoms niekas nepasislenka.
// v50: stati ar kvadratinė skaidrės nuotrauka (pvz. plakatas su užrašais) kompiuteryje nebenukerpama - rodoma visa, centre,
// o šonuose - jos pačios kraštų spalva (.poster, 12-stage.css; matmenys ir spalvos - images.json, tools/optimize-images.py)
const hexLum = h => {
  const n = parseInt(String(h).slice(1), 16) || 0;
  return (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
};
function posterOf(x) {
  const e = x.image && imgEntry(x.image);
  if (!e || !e.c || e.w / e.h >= 1.6) return { cls: "", style: "" };
  // Abu kraštai tamsūs - vienoda tamsesnė spalva (be rudų / pilkų dėmių šonuose)
  let [l, r] = e.c;
  if (hexLum(l) < 0.3 && hexLum(r) < 0.3) l = r = hexLum(l) <= hexLum(r) ? l : r;
  return { cls: " poster", style: ` style="--pl:${l};--pr:${r}"` };
}
const slideBg = (x, i) => (x.image ? photoHTML(x, { eager: !i, cls: "heroStage" }) : stageHTML(x.stage, x.list, { eager: !i, cls: "heroStage" }));
function heroHTML() {
  const slides = homeSlides();
  if (!slides.length) return "";
  return `<section class="hero" aria-roledescription="carousel" aria-label="${t("home.heroAria")}"><div class="railWrap heroWrap"><div class="rail heroRail">${slides
    .map((x, i) => {
      const H = i ? "h2" : "h1";
      const ps = posterOf(x);
      // Tik nuotrauka: su nuoroda - visa skaidrė paspaudžiama, be nuorodos - tiesiog paveikslas; pavadinimas - skaitytuvams
      if (x.textless) {
        const tag = x.href ? "a" : "div";
        return `<${tag} class="slide hasPhoto textless${ps.cls}"${ps.style}${x.href ? ` href="${esc(x.href)}" data-nav` : ""} aria-roledescription="slide" aria-label="${t("common.nOfM", { i: i + 1, n: slides.length })}: ${esc(
          x.title
        )}">${slideBg(x, i)}<${H} class="sr">${esc(x.title)}</${H}></${tag}>`;
      }
      return `<a class="slide${x.dark ? " onDark" : ""}${x.image ? " hasPhoto" : ""}${/\n\s*\S/.test(x.text || "") ? " claims" : ""}${ps.cls}"${ps.style} href="${esc(x.href)}" data-nav aria-roledescription="slide" aria-label="${t("common.nOfM", { i: i + 1, n: slides.length })}: ${esc(x.title)}">${slideBg(x, i)}<div class="slideIn">
<div class="heroTxt">${x.eyebrow ? `<p class="eyebrow">${esc(x.eyebrow)}</p>` : ""}<${H} class="heroTitle">${esc(x.title)}</${H}>
${heroTextHTML(x.text)}
${x.cta ? `<span class="heroCta">${esc(x.cta)}${glyph("chev-right")}</span>` : ""}</div>
</div></a>`;
    })
    .join("")}</div></div>${
    slides.length > 1
      ? `<div class="heroDots" role="tablist" aria-label="${t("home.slides")}">${slides
          .map((x, i) => `<button type="button" role="tab" data-hero-go="${i}" aria-label="${esc(x.title)}" aria-selected="${!i}"></button>`)
          .join("")}</div>`
      : ""
  }</section>`;
}
// Skaidrės tekstas: viena eilutė - sakinys; kelios - teiginiai su auksinėmis linijomis (kaip parfumada.lt)
function heroTextHTML(text) {
  const lines = String(text || "")
    .split(/\n+/)
    .map(tx => tx.trim())
    .filter(Boolean);
  if (!lines.length) return "";
  return lines.length === 1 ? `<p class="heroLine">${esc(lines[0])}</p>` : `<ul class="heroClaims">${lines.map(tx => `<li>${esc(tx)}</li>`).join("")}</ul>`;
}
// Taškai po skaidrėmis: rodo aktyvią, paspaudus - pereina
function syncHeroDots() {
  const rail = $("#homeHero .heroRail");
  if (!rail) return;
  const i = Math.round(rail.scrollLeft / Math.max(1, rail.clientWidth));
  $$("#homeHero [data-hero-go]").forEach((b, n) => b.setAttribute("aria-selected", String(n === i)));
}
document.addEventListener("click", e => {
  const b = e.target instanceof Element && e.target.closest("[data-hero-go]");
  if (!b) return;
  const rail = $("#homeHero .heroRail");
  rail.scrollTo({ left: Number(b.dataset.heroGo) * rail.clientWidth, behavior: reduceMotion() ? "auto" : "smooth" });
});
// Skaidrės keičiasi pačios kas 6 s (sustoja palietus, užvedus pelę ar kai įjungtas „mažiau judesio“)
let heroTimer = 0;
function startHeroAuto() {
  clearInterval(heroTimer);
  const rail = $("#homeHero .heroRail");
  const secs = Number(SET.slideSeconds ?? 6);
  if (!rail || reduceMotion() || rail.children.length < 2 || !(secs > 0) || PREVIEW) return;
  let hold = false;
  const stop = () => {
    hold = true;
  };
  ["pointerdown", "touchstart", "wheel", "focusin"].forEach(ev => rail.addEventListener(ev, stop, { passive: true, once: true }));
  rail.addEventListener("scroll", () => requestAnimationFrame(syncHeroDots), { passive: true });
  rail.addEventListener("mouseenter", () => (hold = true));
  rail.addEventListener("mouseleave", () => (hold = false));
  heroTimer = setInterval(() => {
    if (hold || document.hidden || !rail.isConnected || !$("#view-home").classList.contains("active")) return;
    const end = rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - 4;
    rail.scrollTo({ left: end ? 0 : rail.scrollLeft + rail.clientWidth, behavior: "smooth" });
  }, secs * 1000);
}
// Kategorijos plytelė (kaip parfumada.lt): pavadinimas VIRŠ paveikslo (22,75 px / 700, didžiosiomis), po juo - paveikslas
// 4:5 su apvalintais kampais (nuotrauka arba scena su tos grupės buteliukais - 24-stage.js).
// v63: plytelės pločiai (05-products.css, 09-desktop.css): telefone ~52vw, planšetėje ~37vw, kompiuteryje iki 300 px
const TILE_SIZES = "(min-width: 1024px) 300px, (min-width: 700px) 37vw, 52vw";
function tileHTML({ name, href, list, stage, image, focus, dark, zoom }, i = 0) {
  // v50: kompozicijos ribos - iš surinkimo (imgBox, 36-img.js), plytelė išlygiuojama iškart, be drobės
  const box = image && imgBox(image);
  const attrs = `${box ? ` data-box="${[box.t, box.b, box.l, box.r, box.a, box.cut ? 1 : 0].join(",")}"` : ""}${zoom && zoom !== 1 ? ` data-zoom="${Number(zoom)}"` : ""}`;
  // v63: pirmos dvi plytelės matomos iškart (telefone - 1 ir dalis antros), kitos - tik priartėjus (loading="lazy")
  const bg = image ? photoHTML({ image, focus }, { cls: "tileStage", cors: true, lazy: i >= 2, sizes: TILE_SIZES, attrs }) : stageHTML(stage, list, { cls: "tileStage" });
  return `<a class="tile${dark ? " onDark" : ""}${image ? " hasPhoto" : ""}" href="${href}" data-nav><span class="tileName">${esc(name)}</span><span class="tileArt">${bg}</span></a>`;
}
// v49: kategorijų nuotraukos - vienodai, kaip lentynoje. Nuotraukoje randama visa kompozicija (prekė ir ingredientai aplink,
// baltas / permatomas fonas, sumažinta drobė), ji visa įtalpinama į tą patį rėmą (plotis ≤ bw, aukštis ≤ bh), per vidurį,
// o visų plytelių kompozicijų apačia - toje pačioje linijoje (base). Niekas nenukerpama, todėl prekės nebeatsiduria skirtinguose
// aukščiuose. `zoom` (settings.tiles) - rankinis patikslinimas. Kompozicija, siekianti nuotraukos apačią - apačia išblunka
// (.frCut). Ne baltas fonas ar nenuskaitoma - kaip anksčiau (cover).
const TILE_FRAME = { base: 0.93, bw: 0.9, bh: 0.84, ink: 236, white: 244, rowMin: 0.012, colMin: 0.012 };
function tileBox(img) {
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  if (!iw || !ih) return null;
  const W = 160;
  const H = Math.max(1, Math.round((W * ih) / iw));
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(img, 0, 0, W, H);
  const d = x.getImageData(0, 0, W, H).data; // nenuskaitoma (be CORS) - klaida, plytelė lieka kaip buvo
  const F = TILE_FRAME;
  const white = (px, py) => {
    const i = (py * W + px) * 4;
    return d[i + 3] < 16 || (d[i] > F.white && d[i + 1] > F.white && d[i + 2] > F.white); // permatomas - kaip baltas
  };
  if (![[1, 1], [W - 2, 1], [1, H >> 1], [W - 2, H >> 1]].every(([px, py]) => white(px, py))) return null;
  const rows = new Uint16Array(H);
  const cols = new Uint16Array(W);
  let n = 0;
  for (let py = 0; py < H; py++)
    for (let px = 0; px < W; px++) {
      const i = (py * W + px) * 4;
      if (d[i + 3] >= 16 && (d[i] < F.ink || d[i + 1] < F.ink || d[i + 2] < F.ink)) {
        rows[py]++;
        cols[px]++;
        n++;
      }
    }
  if (n < W) return null;
  const rMin = Math.max(1, W * F.rowMin);
  const cMin = Math.max(1, H * F.colMin);
  let t = 0;
  while (t < H && rows[t] < rMin) t++;
  let b = H - 1;
  while (b > t && rows[b] < rMin) b--;
  let l = 0;
  while (l < W && cols[l] < cMin) l++;
  let r = W - 1;
  while (r > l && cols[r] < cMin) r--;
  if (t >= b || l >= r) return null;
  return { t: t / H, b: (b + 1) / H, l: l / W, r: (r + 1) / W, a: iw / ih, cut: (b + 1) / H > 0.985 };
}
// R - plytelės aukštis / plotis (išmatuotas tileRatio per measure() - be priverstinio perskaičiavimo)
function placeTile(img, R) {
  const bb = img._tileBox;
  if (!bb || !img.closest(".tileArt")) return;
  R ||= 1.25; // v56: 4:5 visur
  const F = TILE_FRAME;
  const ph = bb.b - bb.t; // kompozicijos aukštis nuotraukos aukščiais
  const pw = (bb.r - bb.l) * bb.a; // kompozicijos plotis nuotraukos aukščiais
  const zoom = Number(img.dataset.zoom) > 0 ? Number(img.dataset.zoom) : 1;
  const k = Math.min(F.bh / ph, F.bw / R / pw) * zoom; // nuotraukos aukštis plytelės aukščiais
  const wPct = k * bb.a * R * 100;
  Object.assign(img.style, {
    height: `${(k * 100).toFixed(2)}%`,
    width: `${wPct.toFixed(2)}%`,
    top: `${((F.base - bb.b * k) * 100).toFixed(2)}%`,
    left: `${(50 - ((bb.l + bb.r) / 2) * wPct).toFixed(2)}%`
  });
  img.classList.toggle("frCut", bb.cut);
  img.classList.add("framed");
}
function frameTile(img) {
  if (img.classList.contains("fr")) return;
  try {
    img._tileBox = tileBox(img);
  } catch {
    img._tileBox = null; // nenuskaitoma - paliekama kaip buvo
  }
  if (!img._tileBox) return void img.classList.add("fr");
  const root = img.closest(".catTiles") || document;
  measure(
    () => tileRatio(root),
    R => {
      placeTile(img, R);
      img.classList.add("fr");
    }
  );
}
// Visų plytelių santykis vienodas - matuojama vieną kartą (be išdėstymo perskaičiavimo kiekvienai plytelei)
const tileRatio = root => {
  const art = $(".tileArt", root);
  return art && art.clientWidth ? art.clientHeight / art.clientWidth : 0;
};
// v63: santykis išmatuojamas po naršyklės išdėstymo (measure, 01-util.js) - plytelės išlygiuojamos tame pačiame kadre
function frameTiles(root) {
  const boxed = [];
  $$(".tile.hasPhoto .tileArt img", root).forEach(img => {
    if (img.dataset.box) {
      const [t, b, l, r, a, cut] = img.dataset.box.split(",").map(Number);
      img._tileBox = { t, b, l, r, a, cut: !!cut };
      boxed.push(img);
    } else if (img.complete) frameTile(img);
    else {
      img.addEventListener("load", () => frameTile(img), { once: true });
      img.addEventListener("error", () => img.classList.add("fr"), { once: true });
    }
  });
  if (boxed.length)
    measure(
      () => tileRatio(root),
      R =>
        boxed.forEach(img => {
          placeTile(img, R);
          img.classList.add("fr");
        })
    );
}
window.addEventListener("resize", () => {
  clearTimeout(window.__vdTileT);
  window.__vdTileT = setTimeout(() => {
    const root = $("#homeTiles");
    if (root) measure(() => tileRatio(root), R => $$("#homeTiles img.framed").forEach(img => placeTile(img, R)));
  }, 150);
});
// Skyrius su juosta ir karusele (rodyklės ir „1/3“, kaip parfumada.lt)
function railHTML(cards) {
  return `<div class="railWrap"><div class="rail">${cards}</div><div class="railNav" hidden><button class="railBtn" type="button" data-rail-step="-1" aria-label="${t("common.prev")}">${glyph(
    "chev-left"
  )}</button><span class="railPage" aria-live="polite"></span><button class="railBtn" type="button" data-rail-step="1" aria-label="${t("common.next")}">${glyph("chev-right")}</button></div></div>`;
}
// Skyriaus antraštė (v31f, kaip parfumada.lt): pavadinimas - juodoje juostoje, po ja baltame fone tarp plonų linijų -
// paantraštė ir „Peržiūrėti viską“ su judančiu pabraukimu (.bandMore)
function bandHTML(title, line, href) {
  const more = href ? `<a class="bandMore" href="${esc(href)}" data-nav><span>${t("home.viewAll")}</span>${glyph("chev-right")}</a>` : "";
  const sub = line || href ? `<div class="bandSub">${line ? `<p class="bandLine">${esc(line)}</p>` : ""}${more}</div>` : "";
  return `<div class="bandBox"><h2 class="band">${esc(title)}</h2>${sub}</div>`;
}
function railSecHTML({ id, title, line, href, list }) {
  return `<section class="hsec"${id ? ` data-rail="${esc(id)}"` : ""}>${bandHTML(title, line, href)}<div class="wrap">${railHTML(list.map(p => cardHTML(p, { heart: false, top: true })).join(""))}</div></section>`;
}
// Karuselės (v21): visur matosi dalis kitos kortelės (telefone ~2,3, planšetėje ~3,4, kompiuteryje ~4,5) - aišku,
// kad galima slinkti. Rodyklės (nuo 700 px) slenka per visas matomas korteles; „1/N“ - puslapiai.
const railCardStep = rail => (rail.children.length > 1 ? rail.children[1].offsetLeft - rail.children[0].offsetLeft : rail.clientWidth);
function railPageStep(rail) {
  const c = railCardStep(rail);
  // v37b: + tarpas po paskutine matoma kortele - kai matosi lygiai 4 visos kortelės, slenkama per 4 (ne 3)
  const gap = Math.max(0, c - (rail.children[0]?.offsetWidth || c));
  return Math.max(1, c * Math.max(1, Math.floor((rail.clientWidth + gap + 2) / c)));
}
// v50: matavimas (skaitymas) ir pakeitimai (rašymas) atskirai - daug karuselių sutvarkomos per vieną išdėstymą
function measureRail(wrap) {
  const rail = $(".rail", wrap);
  const nav = $(".railNav", wrap);
  if (!rail || !nav) return null;
  const max = Math.max(0, rail.scrollWidth - rail.clientWidth);
  const step = railPageStep(rail);
  // v48: paklaida - telefone (kortelė centre) šoninės paraštės prideda kelis px, todėl 24 kortelės nebetampa „1/25“
  const pages = max < 4 ? 1 : Math.ceil((max - Math.max(4, step * 0.12)) / step) + 1;
  const end = rail.scrollLeft >= max - 4;
  const cur = end ? pages : Math.min(pages, Math.round(rail.scrollLeft / step) + 1);
  return { nav, pages, cur };
}
function applyRail(wrap, m) {
  if (!m) return;
  const { nav, pages, cur } = m;
  const page = $(".railPage", nav);
  if (nav.hidden !== pages < 2) nav.hidden = pages < 2;
  if (wrap.hasAttribute("data-fit") !== pages < 2) wrap.toggleAttribute("data-fit", pages < 2);
  const txt = `${cur}/${pages}`;
  if (page.textContent !== txt) {
    // v51: pasikeitęs puslapio numeris švelniai „įšoka“ (Web Animations - be išdėstymo perskaičiavimo)
    if (page.textContent && !reduceMotion()) page.animate?.([{ opacity: 0.25, transform: "translateY(4px)" }, { opacity: 1, transform: "none" }], { duration: 320, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
    page.textContent = txt;
    page.setAttribute("aria-label", t("common.nOfM", { i: cur, n: pages }));
  }
  $('[data-rail-step="-1"]', nav).disabled = cur <= 1;
  $('[data-rail-step="1"]', nav).disabled = cur >= pages;
}
// v63: „1/N“ ir rodyklės - po naršyklės išdėstymo (measure), ne iškart po nupiešimo
const syncRailsLater = wraps => wraps.length && measure(() => wraps.map(measureRail), ms => wraps.forEach((w, i) => applyRail(w, ms[i])));
function bindRails(root = document) {
  const wraps = $$(".railWrap", root);
  syncRailsLater(wraps);
  wraps.forEach(w => {
    if (w.dataset.bound) return;
    w.dataset.bound = "1";
    let tx = 0;
    $(".rail", w).addEventListener(
      "scroll",
      () => {
        cancelAnimationFrame(tx);
        tx = requestAnimationFrame(() => syncRailsLater([w]));
      },
      { passive: true }
    );
  });
  bindStages(root); // v40: kvapo rinkinių bendros nuotraukos (31-discover.js)
  bindEdges(root); // v37: rodyklės kairėje / dešinėje kompiuteryje (32-edges.js)
  railFx(root); // v51: įslinkimas, užuomina telefone, tempimas pele (37-rails.js)
  warmScrollers(root); // v70: kitų kortelių nuotraukos iš anksto (41-warm.js)
}
document.addEventListener("click", e => {
  const b = e.target instanceof Element && e.target.closest("[data-rail-step]");
  if (!b) return;
  const rail = $(".rail", b.closest(".railWrap"));
  rail.scrollBy({ left: Number(b.dataset.railStep) * railPageStep(rail), behavior: reduceMotion() ? "auto" : "smooth" });
});
window.addEventListener("resize", () => {
  clearTimeout(window.__vdRailT);
  window.__vdRailT = setTimeout(() => syncRailsLater($$(".view.active .railWrap")), 150);
});

function renderHome() {
  $("#homeHero").innerHTML = heroHTML();
  renderGrowthHome(); // v71: vertės eilutė po skaidre (42-growth.js)
  const tiles = homeTiles();
  // v45: kategorijos - iškart po header'iu, be juostos; nuotraukose prekės išlygiuojamos vienoje linijoje (frameTiles)
  $("#homeTiles").innerHTML = tiles.map((x, i) => tileHTML(x, i)).join("");
  $("#homeTiles").closest(".hsec").hidden = !tiles.length;
  frameTiles($("#homeTiles"));

  // Skyriai su produktais (v15: settings.rails - administravime „Pradžia“; numatytieji - naujienos, moterims, vyrams,
  // unisex, nuolaidos). Skyrius rodomas, jei jame yra bent vienas produktas.
  const sec = homeRails()
    .filter(r => r && r.on !== false && r.title)
    .map(r => ({ id: r.id, title: r.title, line: r.line || railLine(r), href: railHref(r), list: railProducts(r) }))
    .filter(x => x.list.length);
  $("#homeRails").innerHTML = sec.map(railSecHTML).join("");
  $("#homeRailsMore").innerHTML = "";
  const disc = PERF ? "" : discoverHomeHTML();
  $("#homeDiscover").innerHTML = disc;
  $("#homeDiscover").hidden = !disc;
  const guide = guideHomeHTML(); // v76: „Raskite savo kvapą“ (44-guide.js)
  $("#homeGuide").innerHTML = guide;
  $("#homeGuide").hidden = !guide;
  renderReviews($("#homeReviews"), PRODUCTS, { band: true, title: t("reviews.homeTitle"), line: t("reviews.homeLine") });
  bindRails($("#view-home"));
  fitInspLines();
  startHeroAuto();
}
// Pardavėjo rekvizitai (settings.company) - neužpildyti laukai „[…]“ nerodomi
const filled = v => v && !/^\[.*\]$/.test(String(v).trim());
function companyParts() {
  const c = SET.company;
  return [
    filled(c.name) ? c.name : SET.shop,
    filled(c.code) && t("company.code", { code: c.code }),
    filled(c.vat) && t("company.vat", { code: c.vat }),
    filled(c.address) && c.address,
    filled(c.phone) && c.phone
  ].filter(Boolean);
}
const companyLine = () => `© ${new Date().getFullYear()} ${companyParts().map(esc).join(" · ")}`;
// Atsiliepimai - rodomi TIK tikri (patvirtinti duomenų bazėje arba products[].reviews kataloge); jei nėra - sekcijos nėra
function reviewsOf(list) {
  return list.flatMap(p => (p.reviews || []).filter(r => r?.text && r?.name).map(r => ({ ...r, p })));
}
// v56: skyriaus paantraštė telefone - visada vienoje eilutėje, kaip kitų skyrių: ilga - šriftas sumažinamas tiek, kiek
// reikia (ne mažiau 15 px). Pirma visi matavimai, tada keitimai (be persiskaičiavimų cikle)
// v63: dabar - tik pakeitimai (pradinis dydis), matavimai - po naršyklės išdėstymo (measure, 01-util.js), tada sumažinamas
// šriftas. Jokio skaitymo iškart po rašymo - išdėstymas neperskaičiuojamas priverstinai.
const BAND_MIN_FS = 15;
function fitBandLines(root = document) {
  const els = $$(".bandLine", root);
  if (!els.length) return;
  const wide = matchMedia("(min-width: 700px)").matches;
  els.forEach(el => {
    if (el.style.fontSize) el.style.fontSize = "";
    const ws = wide ? "" : "nowrap";
    if (el.style.whiteSpace !== ws) el.style.whiteSpace = ws;
  });
  if (wide) return;
  measure(
    () =>
      els
        .filter(el => el.isConnected && el.offsetParent)
        .map(el => {
          const par = el.parentElement;
          const cs = getComputedStyle(par);
          return [el, par.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), el.scrollWidth, parseFloat(getComputedStyle(el).fontSize)];
        }),
    m =>
      m.forEach(([el, avail, need, fs]) => {
        if (!(avail > 0) || need <= avail) return;
        const to = Math.floor(((fs * avail) / need) * 10) / 10;
        el.style.fontSize = `${Math.max(BAND_MIN_FS, to)}px`;
        if (to < BAND_MIN_FS) el.style.whiteSpace = "";
      })
  );
}
// v75e: pradžios karuselėse telefone originalas („Įkvėpta Prekės ženklas Kvapas“) - visada vienoje eilutėje, pilnu
// pavadinimu; netelpantis - šriftas sumažinamas tiek, kad tilptų (ne mažiau INSP_MIN_FS, toliau - daugtaškis)
const INSP_MIN_FS = 13;
// v75g: katalogo tinklelyje telefone (2 prekės eilėje) - teksto blokas siaurinamas iki ilgiausios eilutės, kad buteliukas
// ir tekstas būtų centruoti kartu (laužytas tekstas kitaip užima visą plotį ir blokas atrodo pasislinkęs į kairę)
let gridInspMO = null;
function fitGridInsp(root = document) {
  if (!gridInspMO && window.MutationObserver) {
    let gt = 0;
    gridInspMO = new MutationObserver(() => {
      clearTimeout(gt);
      gt = setTimeout(() => fitGridInsp(), 30);
    });
    $$(".grid").forEach(g => gridInspMO.observe(g, { childList: true }));
  }
  const els = $$(".grid .cardInsp .inspTxt", root);
  if (!els.length) return;
  els.forEach(el => {
    if (el.style.width) el.style.width = "";
  });
  if (matchMedia("(min-width: 700px)").matches) return;
  measure(
    () =>
      els
        .filter(el => el.isConnected && el.offsetParent)
        .map(el => {
          const rg = document.createRange();
          rg.selectNodeContents(el);
          let lo = Infinity;
          let hi = -Infinity;
          for (const q of rg.getClientRects()) {
            if (q.width) {
              lo = Math.min(lo, q.left);
              hi = Math.max(hi, q.right);
            }
          }
          return [el, hi > lo ? hi - lo : 0, el.clientWidth];
        }),
    m =>
      m.forEach(([el, w, avail]) => {
        if (w > 0 && w < avail - 1) el.style.width = `${Math.ceil(w) + 1}px`;
      })
  );
}
function fitInspLines(root = document) {
  fitGridInsp(root);
  const els = $$("#view-home .rail .cardHead .inspTxt", root);
  if (!els.length) return;
  els.forEach(el => {
    if (el.style.fontSize) el.style.fontSize = "";
  });
  if (matchMedia("(min-width: 700px)").matches) return;
  measure(
    () => els.filter(el => el.isConnected && el.offsetParent).map(el => [el, el.clientWidth, el.scrollWidth, parseFloat(getComputedStyle(el).fontSize)]),
    m =>
      m.forEach(([el, avail, need, fs]) => {
        if (!(avail > 0) || need <= avail + 0.5) return;
        el.style.fontSize = `${Math.max(INSP_MIN_FS, Math.floor(((fs * avail) / need) * 10) / 10 - 0.1)}px`;
      })
  );
}
let bandFitT = 0;
addEventListener("resize", () => {
  clearTimeout(bandFitT);
  bandFitT = setTimeout(() => {
    fitBandLines($(".view.active") || document);
    fitInspLines();
  }, 100);
});
document.fonts?.ready?.then(() => {
  fitBandLines($(".view.active") || document);
  fitInspLines();
});
// Grįžus atgal iš naršyklės talpyklos (bfcache) - brūkšnio animacija iš naujo
addEventListener("pageshow", e => {
  const v = e.persisted && $(".view.active");
  if (v) v.dataset.sweep = v.dataset.sweep === "a" ? "b" : "a";
});
function starsHTML(n) {
  const r = Math.max(0, Math.min(5, Math.round(n)));
  return `<span class="stars" role="img" aria-label="${t("reviews.stars", { r })}">${"★".repeat(r)}<i>${"★".repeat(5 - r)}</i></span>`;
}
function renderReviews(el, list, { title = t("reviews.title"), showProduct = true, band = false, line = "" } = {}) {
  if (!el) return;
  const all = reviewsOf(list).sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  el.hidden = !all.length;
  if (!all.length) return (el.innerHTML = "");
  const head = band
    ? `<h2 class="band">${esc(title)}</h2><div class="wrap">${line ? `<p class="revLine">${esc(line)}</p>` : ""}`
    : `<div class="secHead"><h2>${esc(title)}</h2></div>`;
  el.innerHTML = `${head}<div class="reviews">${all
    .slice(0, 9)
    .map(
      r =>
        `<figure class="review">${showProduct ? `<a class="art revArt" href="${productUrl(r.p)}" data-nav tabindex="-1" aria-hidden="true" style="--tint:${r.p.look.tint}">${artImg(r.p, { sizes: "(min-width: 1024px) 300px, 80vw" })}</a>` : ""}${r.rating ? starsHTML(r.rating) : ""}<blockquote>${esc(r.text)}</blockquote>${
          r.photos?.length ? `<div class="revPics" data-pv-set>${r.photos.slice(0, 5).map((u, i, a) => revPicHTML(u, revCap(r), i, a.length)).join("")}</div>` : ""
        }<figcaption>${esc(shortName(r.name))}${
          showProduct ? ` · <a href="${productUrl(r.p)}" data-nav>${esc(r.p.name)}</a>` : ""
        }${r.verified ? ` · ${verifiedHTML()}` : ""}${(r.lang || "lt") !== LANG ? ` · <span class="revLang">${t(`reviews.lang.${["en", "pl"].includes(r.lang) ? r.lang : "lt"}`)}</span>` : ""}</figcaption></figure>`
    )
    .join("")}</div>${band ? "</div>" : ""}`;
}
