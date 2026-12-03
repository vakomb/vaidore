// v37: rodyklės horizontalioms eilėms kompiuteryje (pelė / jutiklinis kilimėlis). Pradžioje ir kitur: prekių
// karuselės (.rail), kategorijų plytelės (.catTiles), atsiliepimai (.reviews), kvapo rinkiniai (.setRail, v40).
// v37c: juodos apvalios rodyklės tuščiame krašte šalia eilės (kortelių dydžiai nekeičiami),
// paveikslų vidurio aukštyje; pradžioje kairė, pabaigoje dešinė - blyškios (disabled). Slenka per visas matomas
// korteles (railPageStep, 07-home.js), švelniai (be judesio - iškart).
// Telefone ir planšetėje (liečiamas ekranas) - nerodomos, eilės slenkamos pirštu kaip anksčiau (CSS .edgeBtn).
const EDGE_SEL = ".rail:not(.heroRail), .catTiles, .reviews, .setRail";
const EDGE_ART = ".art, .tileArt, .setStage";

// v50: rodyklės matomos tik valdant pele / kilimėliu - telefone ir planšetėje jų nematuojame (mažiau darbo slenkant)
const EDGE_MQ = matchMedia("(hover: hover) and (pointer: fine)");
function measureEdges(el) {
  const host = el.parentElement;
  if (!host || !el.__edges || !el.isConnected || !EDGE_MQ.matches) return null;
  const max = el.scrollWidth - el.clientWidth;
  const on = max > 4;
  const m = { host, on, prev: !on || el.scrollLeft <= 4, next: !on || el.scrollLeft >= max - 4 };
  if (!on) return m;
  const hr = host.getBoundingClientRect();
  const er = el.getBoundingClientRect();
  const art = $(EDGE_ART, el);
  const ar = art && art.offsetHeight ? art.getBoundingClientRect() : er;
  m.y = Math.round(ar.top + ar.height / 2 - hr.top);
  // v37d: rodyklė - tik tuščiame krašte (nuo ekrano krašto iki eilės), niekada ant kortelių: dydis pagal krašto plotį
  // (48 px, siaurame krašte - mažesnė, ne mažiau 32 px), centras - krašto viduryje. Kortelių dydžiai nekeičiami.
  const vw = document.documentElement.clientWidth;
  const gut = Math.min(er.left, vw - er.right);
  m.size = Math.max(32, Math.min(48, Math.floor(gut - 8)));
  const half = m.size / 2;
  m.px = Math.round(Math.max(half + 2, er.left / 2) - hr.left);
  m.nx = Math.round(Math.min(vw - half - 2, er.right + (vw - er.right) / 2) - hr.left);
  return m;
}
function applyEdges(el, m) {
  if (!m) return;
  const { host } = m;
  host.toggleAttribute("data-edges", m.on);
  el.__edges[0].disabled = m.prev;
  el.__edges[1].disabled = m.next;
  if (!m.on) return;
  host.style.setProperty("--edgeY", `${m.y}px`);
  host.style.setProperty("--edgeSz", `${m.size}px`);
  host.style.setProperty("--edgePX", `${m.px}px`);
  host.style.setProperty("--edgeNX", `${m.nx}px`);
}
// v63: matuojama po naršyklės išdėstymo (measure / watchSize, 01-util.js) - pirma visi skaitymai, tada pakeitimai
const syncEdges = el => measure(() => measureEdges(el), m => applyEdges(el, m));
function syncEdgesAll(els) {
  if (els.length) measure(() => els.map(measureEdges), ms => els.forEach((el, i) => applyEdges(el, ms[i])));
}
// v37: karuselė, nupiešta dar nematomame ekrane, „1/N“ ir rodykles gauna, kai tik įgauna dydį (ir pasikeitus dydžiui)
function watchEdges(el) {
  const wrap = el.closest(".railWrap");
  watchSize(
    el,
    () => [wrap && measureRail(wrap), measureEdges(el)],
    ([mr, me]) => {
      if (wrap) applyRail(wrap, mr);
      applyEdges(el, me);
    }
  );
}

function bindEdges(root = document) {
  const all = $$(EDGE_SEL, root);
  all.forEach(el => {
    if (el.__edges && el.__edges[0].isConnected) return;
    const host = el.parentElement;
    if (!host) return;
    host.classList.add("edgeHost");
    const btn = dir =>
      `<button class="edgeBtn edge${dir < 0 ? "Prev" : "Next"}" type="button" data-edge="${dir}" aria-label="${t(dir < 0 ? "common.prev" : "common.next")}">${glyph(dir < 0 ? "chev-left" : "chev-right")}</button>`;
    el.insertAdjacentHTML("afterend", btn(-1) + btn(1));
    el.__edges = [el.nextElementSibling, el.nextElementSibling.nextElementSibling];
    el.__edges.forEach(b => (b.__edgeFor = el));
    let raf = 0;
    el.addEventListener(
      "scroll",
      () => {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => syncEdges(el));
      },
      { passive: true }
    );
    // Pirmas matavimas - kai tik eilė išdėstoma (watchSize praneša ir pradinį dydį)
    watchEdges(el);
  });
}

document.addEventListener("click", e => {
  const b = e.target instanceof Element && e.target.closest("[data-edge]");
  if (!b || !b.__edgeFor) return;
  const el = b.__edgeFor;
  el.scrollBy({ left: Number(b.dataset.edge) * railPageStep(el), behavior: reduceMotion() ? "auto" : "smooth" });
});
// Kai rodyklė išjungiama (pasiekta pradžia / pabaiga), fokusas pereina į kitą - klaviatūra nepasimeta
document.addEventListener(
  "scroll",
  e => {
    const el = e.target;
    if (!(el instanceof Element) || !el.__edges) return;
    const f = document.activeElement;
    const i = el.__edges.indexOf(f);
    if (i < 0) return;
    requestAnimationFrame(() => {
      if (f.disabled && !el.__edges[1 - i].disabled) el.__edges[1 - i].focus({ preventScroll: true });
    });
  },
  { capture: true, passive: true }
);
// Ekrano pločio pokytis keičia kraštus, nors eilės plotis (max 1360 px) lieka tas pats
let edgeT = 0;
window.addEventListener("resize", () => {
  clearTimeout(edgeT);
  edgeT = setTimeout(() => syncEdgesAll($$(".edgeHost > .edgeBtn.edgePrev").map(b => b.__edgeFor).filter(Boolean)), 120);
});
