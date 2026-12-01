// 07 - Pradžia: skaidrės, karuselės, produktų plytelės, atsiliepimai (tik tikri).
// Pradžia: skaidrės → karuselės (naujienos, populiariausi moterims / vyrams / unisex) → „Produktai“ (plytelės)
// → nuolaidos (jei yra) → atsiliepimai. Bėgančios privalumų juostos nėra (savininko prašymu).
// Skyrių antraštės - tamsios juostos per visą plotį.
const sampleFrom = () => Math.min(...PRODUCTS.filter(hasSample).map(p => p.sample));
// Pradžios skaidrės ir plytelės - iš nustatymų (25-home-config.js, administravimo skydelis „Pradžia“):
// nuotrauka arba Vaidore scena (24-stage.js), trumpas tekstas ir VIENAS aiškus veiksmas.
// Aukštis fiksuotas (CSS) - keičiantis skaidrėms ir kraunantis nuotraukoms niekas nepasislenka.
const slideBg = (x, i) => (x.image ? photoHTML(x, { eager: !i, cls: "heroStage" }) : stageHTML(x.stage, x.list, { eager: !i, cls: "heroStage" }));
function heroHTML() {
  const slides = homeSlides();
  if (!slides.length) return "";
  return `<section class="hero" aria-roledescription="carousel" aria-label="${t("home.heroAria")}"><div class="railWrap heroWrap"><div class="rail heroRail">${slides
    .map((x, i) => {
      const H = i ? "h2" : "h1";
      // Tik nuotrauka: su nuoroda - visa skaidrė paspaudžiama, be nuorodos - tiesiog paveikslas; pavadinimas - skaitytuvams
      if (x.textless) {
        const tag = x.href ? "a" : "div";
        return `<${tag} class="slide hasPhoto textless"${x.href ? ` href="${esc(x.href)}" data-nav` : ""} aria-roledescription="slide" aria-label="${t("common.nOfM", { i: i + 1, n: slides.length })}: ${esc(
          x.title
        )}">${slideBg(x, i)}<${H} class="sr">${esc(x.title)}</${H}></${tag}>`;
      }
      return `<a class="slide${x.dark ? " onDark" : ""}${x.image ? " hasPhoto" : ""}${/\n\s*\S/.test(x.text || "") ? " claims" : ""}" href="${esc(x.href)}" data-nav aria-roledescription="slide" aria-label="${t("common.nOfM", { i: i + 1, n: slides.length })}: ${esc(x.title)}">${slideBg(x, i)}<div class="slideIn">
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
function tileHTML({ name, href, list, stage, image, focus, dark, zoom }) {
  let bg = image ? photoHTML({ image, focus }, { cls: "tileStage", cors: true, lazy: false }) : stageHTML(stage, list, { cls: "tileStage" });
  if (image && zoom && zoom !== 1) bg = bg.replace("<img ", `<img data-zoom="${Number(zoom)}" `);
  return `<a class="tile${dark ? " onDark" : ""}${image ? " hasPhoto" : ""}" href="${href}" data-nav><span class="tileName">${esc(name)}</span><span class="tileArt">${bg}</span></a>`;
}
// v45 / v45d: kategorijų nuotraukos - vienodai, kaip studijoje. Prekė nuotraukoje randama automatiškai (baltas / permatomas
// fonas, sumažinta drobė): aukštis - pagal tankią juostą per prekės vidurį (plonos difuzoriaus lazdelės ir smulkmenos aplink
// nesiskaito - lazdelės nukerpamos viršuje), plotis - stulpeliai, kur prekė užima didžiąją aukščio dalį (gėlės, pupelės
// šonuose nesiskaito). Tada visos prekės ant tos pačios linijos (apačia - base), aukštis - pagal formą (lieknos - aukštesnės,
// plačios - žemesnės, kad vizualiai būtų vienodo dydžio), plotis - ne daugiau wc plytelės pločio; `zoom` (settings.tiles) -
// rankinis patikslinimas. Nukirpta nuotraukos apačia - išblunka (.frCut). Ne baltas fonas / nenuskaitoma - kaip anksčiau (cover).
const TILE_FRAME = { base: 0.95, h0: 0.86, hs: 0.2, wc: 0.8, ink: 236, white: 244, band: 0.08, rowMin: 0.3, colMin: 0.6 };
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
  const ink = new Uint8Array(W * H);
  let sx = 0;
  let n = 0;
  for (let py = 0; py < H; py++)
    for (let px = 0; px < W; px++) {
      const i = (py * W + px) * 4;
      if (d[i + 3] >= 16 && (d[i] < F.ink || d[i + 1] < F.ink || d[i + 2] < F.ink)) {
        ink[py * W + px] = 1;
        sx += px;
        n++;
      }
    }
  if (n < W) return null;
  const cx = Math.round(sx / n); // prekės vidurys (masės centras)
  const half = Math.round(W * F.band);
  const b0 = Math.max(0, cx - half);
  const b1 = Math.min(W - 1, cx + half);
  const rowOk = py => {
    let k = 0;
    for (let px = b0; px <= b1; px++) k += ink[py * W + px];
    return k / (b1 - b0 + 1) >= F.rowMin;
  };
  let t = 0;
  while (t < H && !rowOk(t)) t++;
  let b = H - 1;
  while (b > t && !rowOk(b)) b--;
  if (t >= b) return null;
  const colOk = px => {
    let k = 0;
    for (let py = t; py <= b; py++) k += ink[py * W + px];
    return k / (b - t + 1) >= F.colMin;
  };
  let l = 0;
  while (l < W && !colOk(l)) l++;
  let r = W - 1;
  while (r > l && !colOk(r)) r--;
  if (l >= r) return null;
  let last = H - 1; // ar kas nors (ir smulkmenos) siekia nuotraukos apačią - tada apačia išblunka
  const rowAny = py => {
    let k = 0;
    for (let px = 0; px < W; px++) k += ink[py * W + px];
    return k >= W * 0.012;
  };
  while (last > 0 && !rowAny(last)) last--;
  return { t: t / H, b: (b + 1) / H, l: l / W, r: (r + 1) / W, a: iw / ih, cut: (last + 1) / H > 0.985 };
}
function placeTile(img) {
  const bb = img._tileBox;
  const art = img.closest(".tileArt");
  if (!bb || !art) return;
  const R = art.clientHeight / art.clientWidth || 1.1; // plytelės aukštis / plotis (telefone 10:11, kompiuteryje 4:5)
  const F = TILE_FRAME;
  const ph = bb.b - bb.t;
  const pw = (bb.r - bb.l) * bb.a; // prekės plotis nuotraukos aukščiais
  const h = F.h0 - F.hs * Math.min(1, pw / ph);
  const zoom = Number(img.dataset.zoom) > 0 ? Number(img.dataset.zoom) : 1;
  const k = Math.min(h / ph, F.wc / R / pw) * zoom; // nuotraukos aukštis plytelės aukščiais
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
    placeTile(img);
  } catch {
    img._tileBox = null; // nenuskaitoma - paliekama kaip buvo
  }
  img.classList.add("fr");
}
function frameTiles(root) {
  $$(".tile.hasPhoto .tileArt img", root).forEach(img => {
    if (img.complete) frameTile(img);
    else {
      img.addEventListener("load", () => frameTile(img), { once: true });
      img.addEventListener("error", () => img.classList.add("fr"), { once: true });
    }
  });
}
window.addEventListener("resize", () => {
  clearTimeout(window.__vdTileT);
  window.__vdTileT = setTimeout(() => $$("#homeTiles img.framed").forEach(placeTile), 150);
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
function syncRail(wrap) {
  const rail = $(".rail", wrap);
  const nav = $(".railNav", wrap);
  if (!rail || !nav) return;
  const max = Math.max(0, rail.scrollWidth - rail.clientWidth);
  const step = railPageStep(rail);
  // v48: paklaida - telefone (kortelė centre) šoninės paraštės prideda kelis px, todėl 24 kortelės nebetampa „1/25“
  const pages = max < 4 ? 1 : Math.ceil((max - Math.max(4, step * 0.12)) / step) + 1;
  nav.hidden = pages < 2;
  wrap.toggleAttribute("data-fit", pages < 2);
  const end = rail.scrollLeft >= max - 4;
  const cur = end ? pages : Math.min(pages, Math.round(rail.scrollLeft / step) + 1);
  $(".railPage", nav).textContent = `${cur}/${pages}`;
  $(".railPage", nav).setAttribute("aria-label", t("common.nOfM", { i: cur, n: pages }));
  $('[data-rail-step="-1"]', nav).disabled = cur <= 1;
  $('[data-rail-step="1"]', nav).disabled = cur >= pages;
}
function bindRails(root = document) {
  $$(".railWrap", root).forEach(w => {
    syncRail(w);
    if (w.dataset.bound) return;
    w.dataset.bound = "1";
    let tx = 0;
    $(".rail", w).addEventListener(
      "scroll",
      () => {
        cancelAnimationFrame(tx);
        tx = requestAnimationFrame(() => syncRail(w));
      },
      { passive: true }
    );
  });
  bindStages(root); // v40: kvapo rinkinių bendros nuotraukos (31-discover.js)
  bindEdges(root); // v37: rodyklės kairėje / dešinėje kompiuteryje (32-edges.js)
}
document.addEventListener("click", e => {
  const b = e.target instanceof Element && e.target.closest("[data-rail-step]");
  if (!b) return;
  const rail = $(".rail", b.closest(".railWrap"));
  rail.scrollBy({ left: Number(b.dataset.railStep) * railPageStep(rail), behavior: reduceMotion() ? "auto" : "smooth" });
});
window.addEventListener("resize", () => {
  clearTimeout(window.__vdRailT);
  window.__vdRailT = setTimeout(() => $$(".view.active .railWrap").forEach(syncRail), 150);
});

function renderHome() {
  $("#homeHero").innerHTML = heroHTML();
  const tiles = homeTiles();
  // v45: kategorijos - iškart po header'iu, be juostos; nuotraukose prekės išlygiuojamos vienoje linijoje (frameTiles)
  $("#homeTiles").innerHTML = tiles.map(tileHTML).join("");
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
  renderReviews($("#homeReviews"), PRODUCTS, { band: true, title: t("reviews.homeTitle"), line: t("reviews.homeLine") });
  bindRails($("#view-home"));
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
        `<figure class="review">${showProduct ? `<a class="art revArt" href="${productUrl(r.p)}" data-nav tabindex="-1" aria-hidden="true" style="--tint:${r.p.look.tint}">${artImg(r.p)}</a>` : ""}${r.rating ? starsHTML(r.rating) : ""}<blockquote>${esc(r.text)}</blockquote><figcaption>${esc(r.name)}${
          showProduct ? ` · <a href="${productUrl(r.p)}" data-nav>${esc(r.p.name)}</a>` : ""
        }${r.verified ? ` · <span class="verified">${t("reviews.verified")}</span>` : ""}${(r.lang || "lt") !== LANG ? ` · <span class="revLang">${t(`reviews.lang.${r.lang === "en" ? "en" : "lt"}`)}</span>` : ""}</figcaption></figure>`
    )
    .join("")}</div>${band ? "</div>" : ""}`;
}
