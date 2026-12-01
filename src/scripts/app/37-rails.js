// 37 - gyvos karuselės (v51): kortelės įslenka, kai skyrius pasirodo ekrane; telefone vieną kartą per apsilankymą eilė
// „pajuda“ (aišku, kad galima slinkti); kompiuteryje eilę galima tempti pele - su inercija ir sustojimu ties kortele.
// Judesys - CSS (05-products.css: .rvWait / .rvIn, .peek, .dragging; slinkimo animacijos pagal kortelės padėtį).
// Sumažinto judesio režime - tik tempimas pele (be inercijos).
let railIO = null;
let railPeeked = false;
const RAIL_PEEK_KEY = "vd_rail_peek";
const RAIL_PHONE = matchMedia("(max-width: 699.98px)");
const RAIL_MOUSE = matchMedia("(hover: hover) and (pointer: fine)");

function railFx(root = document) {
  $$(".rail", root).forEach(railDrag);
  if (reduceMotion() || !("IntersectionObserver" in window)) return;
  railIO ||= new IntersectionObserver(onRailSeen, { threshold: [0, 0.45] });
  $$(".hsec", root).forEach(sec => {
    if (sec.dataset.rv || !$(".rail > .card", sec)) return;
    sec.dataset.rv = "new";
    $$(".rail > .card", sec).forEach((c, i) => c.style.setProperty("--i", String(Math.min(i, 6))));
    railIO.observe(sec);
  });
}
// Pirmas pranešimas - dabartinė būsena: matomas skyrius lieka kaip yra, nematomas (žemiau) - kortelės paslepiamos ir
// įslenka, kai skyrius pasirodo (paslepiama tik tai, kas už ekrano - nieko nemirgteli)
function onRailSeen(ents) {
  ents.forEach(e => {
    const sec = e.target;
    if (!sec.isConnected) return railIO.unobserve(sec);
    if (sec.dataset.rv === "new" && !e.isIntersecting) {
      sec.dataset.rv = "wait";
      sec.classList.add("rvWait");
      return;
    }
    if (!e.isIntersecting) return;
    if (sec.dataset.rv === "wait") {
      sec.classList.add("rvIn");
      sec.classList.remove("rvWait");
      setTimeout(() => sec.classList.remove("rvIn"), 1600);
    }
    sec.dataset.rv = "done";
    // užuomina - tik kai skyrius gerai matomas (ne vos įlindęs apačioje)
    if (e.intersectionRatio < 0.45 && RAIL_PHONE.matches && !railPeeked) return;
    railIO.unobserve(sec);
    railPeek(sec);
  });
}
// Telefone: pirmoji matoma karuselė vieną kartą per apsilankymą šiek tiek pajuda į kairę ir grįžta
function railPeek(sec) {
  if (railPeeked || !RAIL_PHONE.matches) return;
  const rail = $(".rail", sec);
  if (!rail || rail.scrollLeft > 4 || rail.closest("[data-fit]")) return;
  railPeeked = true;
  try {
    if (sessionStorage.getItem(RAIL_PEEK_KEY)) return;
    sessionStorage.setItem(RAIL_PEEK_KEY, "1");
  } catch {}
  let touched = false;
  rail.addEventListener("pointerdown", () => (touched = true), { once: true, passive: true });
  setTimeout(() => {
    if (touched || !rail.isConnected || rail.scrollLeft > 4) return;
    rail.classList.add("peek");
    setTimeout(() => rail.classList.remove("peek"), 1300);
  }, 900);
}
// Kompiuteryje: tempimas pele. Paleidus - inercija, tada švelniai iki artimiausios kortelės (kaip pirštu telefone).
// Patempus - paspaudimas nepereina į nuorodą.
function railDrag(rail) {
  if (rail.dataset.drag) return;
  rail.dataset.drag = "1";
  let id = null;
  let x0 = 0;
  let s0 = 0;
  let lx = 0;
  let lt = 0;
  let vx = 0;
  let moved = false;
  let raf = 0;
  const done = () => {
    rail.classList.remove("dragging");
    rail.removeEventListener("scrollend", done);
  };
  rail.addEventListener("pointerdown", e => {
    if (e.pointerType !== "mouse" || e.button !== 0 || !RAIL_MOUSE.matches) return;
    cancelAnimationFrame(raf);
    id = e.pointerId;
    x0 = lx = e.clientX;
    lt = e.timeStamp;
    s0 = rail.scrollLeft;
    vx = 0;
    moved = false;
  });
  rail.addEventListener("pointermove", e => {
    if (e.pointerId !== id || !(e.buttons & 1)) return;
    const dx = e.clientX - x0;
    if (!moved) {
      if (Math.abs(dx) < 6) return;
      moved = true;
      rail.classList.add("dragging");
      rail.setPointerCapture?.(id);
    }
    rail.scrollLeft = s0 - dx;
    const dt = Math.max(1, e.timeStamp - lt);
    vx = 0.75 * ((lx - e.clientX) / dt) + 0.25 * vx; // px / ms, į kairę - teigiama
    lx = e.clientX;
    lt = e.timeStamp;
  });
  const end = e => {
    if (e.pointerId !== id) return;
    id = null;
    if (!moved) return;
    if (e.timeStamp - lt > 90) vx = 0; // sustojo prieš paleisdamas
    const max = rail.scrollWidth - rail.clientWidth;
    const pad = parseFloat(getComputedStyle(rail).scrollPaddingLeft) || 0;
    const rl = rail.getBoundingClientRect().left;
    const aim = Math.min(max, Math.max(0, rail.scrollLeft + (reduceMotion() ? 0 : vx * 320)));
    let best = aim;
    let dist = Infinity;
    for (const c of rail.children) {
      const pos = Math.min(max, Math.max(0, rail.scrollLeft + c.getBoundingClientRect().left - rl - pad));
      if (Math.abs(pos - aim) < dist) {
        dist = Math.abs(pos - aim);
        best = pos;
      }
    }
    if (Math.abs(best - rail.scrollLeft) < 1) return done();
    rail.addEventListener("scrollend", done);
    rail.scrollTo({ left: best, behavior: reduceMotion() ? "auto" : "smooth" });
    setTimeout(done, 900); // jei naršyklė „scrollend“ neperduoda
  };
  rail.addEventListener("pointerup", end);
  rail.addEventListener("pointercancel", end);
  rail.addEventListener(
    "click",
    e => {
      if (!moved) return;
      e.preventDefault();
      e.stopPropagation();
      moved = false;
    },
    true
  );
  rail.addEventListener("dragstart", e => e.preventDefault());
}
