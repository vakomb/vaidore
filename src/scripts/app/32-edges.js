// v37: rodyklės horizontalioms eilėms kompiuteryje (pelė / jutiklinis kilimėlis). Pradžioje ir kitur: prekių
// karuselės (.rail), kategorijų plytelės (.catTiles), atsiliepimai (.reviews), „Atrasti“ kortelės (.dcHomeGrid,
// kai slenka). v37c: juodos apvalios rodyklės tuščiame krašte šalia eilės (kortelių dydžiai nekeičiami),
// paveikslų vidurio aukštyje; pradžioje kairė, pabaigoje dešinė - blyškios (disabled). Slenka per visas matomas
// korteles (railPageStep, 07-home.js), švelniai (be judesio - iškart).
// Telefone ir planšetėje (liečiamas ekranas) - nerodomos, eilės slenkamos pirštu kaip anksčiau (CSS .edgeBtn).
const EDGE_SEL = ".rail:not(.heroRail), .catTiles, .reviews, .dcHomeGrid";
const EDGE_ART = ".art, .tileArt";

function syncEdges(el) {
  const host = el.parentElement;
  const btns = el.__edges;
  if (!host || !btns || !el.isConnected) return;
  const max = el.scrollWidth - el.clientWidth;
  const on = max > 4;
  host.toggleAttribute("data-edges", on);
  btns[0].disabled = !on || el.scrollLeft <= 4;
  btns[1].disabled = !on || el.scrollLeft >= max - 4;
  if (!on) return;
  const hr = host.getBoundingClientRect();
  const er = el.getBoundingClientRect();
  const art = $(EDGE_ART, el);
  const ar = art && art.offsetHeight ? art.getBoundingClientRect() : er;
  host.style.setProperty("--edgeY", `${Math.round(ar.top + ar.height / 2 - hr.top)}px`);
  // v37d: rodyklė - tik tuščiame krašte (nuo ekrano krašto iki eilės), niekada ant kortelių: dydis pagal krašto plotį
  // (48 px, siaurame krašte - mažesnė, ne mažiau 32 px), centras - krašto viduryje. Kortelių dydžiai nekeičiami.
  const vw = document.documentElement.clientWidth;
  const gut = Math.min(er.left, vw - er.right);
  const size = Math.max(32, Math.min(48, Math.floor(gut - 8)));
  host.style.setProperty("--edgeSz", `${size}px`);
  const half = size / 2;
  const px = Math.max(half + 2, er.left / 2);
  const nx = Math.min(vw - half - 2, er.right + (vw - er.right) / 2);
  host.style.setProperty("--edgePX", `${Math.round(px - hr.left)}px`);
  host.style.setProperty("--edgeNX", `${Math.round(nx - hr.left)}px`);
}

const edgeRO = "ResizeObserver" in window ? new ResizeObserver(list =>
        list.forEach(x => {
          // v37: karuselė, nupiešta dar nematomame ekrane, „1/N“ ir rodykles gauna, kai tik įgauna dydį
          const w = x.target.closest(".railWrap");
          if (w) syncRail(w);
          syncEdges(x.target);
        })
      ) : null;

function bindEdges(root = document) {
  $$(EDGE_SEL, root).forEach(el => {
    if (el.__edges && el.__edges[0].isConnected) return syncEdges(el);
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
    edgeRO?.observe(el);
    syncEdges(el);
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
  edgeT = setTimeout(() => $$(".edgeHost > .edgeBtn.edgePrev").forEach(b => b.__edgeFor && syncEdges(b.__edgeFor)), 120);
});
