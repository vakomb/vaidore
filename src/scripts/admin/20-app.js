// 20 - Kaip programėlė telefone (v61): „Patraukite žemyn, kad atnaujintumėte“ (sąrašų talpykla išvaloma, ekranas perpiešiamas),
// atskiras administravimo manifestas („Į pradžios ekraną“ - „Vaidore Admin“, atsidaro /admin), naršyklės juostos spalva.
const PTR_MAX = 86; // kiek toli traukiama
const PTR_GO = 64; // nuo kiek - atnaujinama
function freshAll() {
  ordersState.at = 0;
  prodState.at = 0;
  scentState.at = 0;
  promoState.at = 0;
}
function refreshView() {
  if (A.dirty) return false;
  freshAll();
  render(A.path.replace(/^admin\/?/, ""));
  return true;
}
(() => {
  let ptr = null;
  const el = () => {
    let x = $("#axPtr");
    if (!x) {
      document.body.insertAdjacentHTML("beforeend", `<div class="axPtr" id="axPtr" aria-hidden="true"><span>${glyph("refresh")}</span></div>`);
      x = $("#axPtr");
      hydrateIcons(x);
    }
    return x;
  };
  const ok = t =>
    document.documentElement.classList.contains("isAdmin") &&
    window.innerWidth < 1024 &&
    !document.documentElement.classList.contains("axNoScroll") &&
    t instanceof Element &&
    t.closest("#admMain") &&
    !t.closest("input, textarea, select, .axGrip, .axCell.open, [data-no-ptr], .hePrev") &&
    !($("#backdrop") && !$("#backdrop").hidden);
  document.addEventListener(
    "touchstart",
    e => {
      if (e.touches.length !== 1 || (document.scrollingElement?.scrollTop || 0) > 0 || !ok(e.target)) return;
      ptr = { y: e.touches[0].clientY, x: e.touches[0].clientX, d: 0, on: false };
    },
    { passive: true }
  );
  document.addEventListener(
    "touchmove",
    e => {
      if (!ptr) return;
      const dy = e.touches[0].clientY - ptr.y;
      const dx = Math.abs(e.touches[0].clientX - ptr.x);
      if (!ptr.on) {
        if (dy < 8 || dx > dy || (document.scrollingElement?.scrollTop || 0) > 0) {
          if (dy < -4 || dx > 12) ptr = null;
          return;
        }
        ptr.on = true;
        el().classList.add("on");
      }
      ptr.d = Math.min(PTR_MAX, Math.max(0, (dy - 8) * 0.55));
      const x = el();
      x.style.setProperty("--ptr", `${ptr.d}px`);
      x.style.setProperty("--ptrK", String(Math.min(1, ptr.d / PTR_GO)));
      x.classList.toggle("ready", ptr.d >= PTR_GO);
    },
    { passive: true }
  );
  const end = () => {
    if (!ptr) return;
    const go = ptr.on && ptr.d >= PTR_GO;
    ptr = null;
    const x = $("#axPtr");
    if (!x) return;
    if (go && refreshView()) {
      x.classList.add("spinning");
      x.style.setProperty("--ptr", `${PTR_GO * 0.8}px`);
      setTimeout(() => x.classList.remove("on", "ready", "spinning"), 700);
    } else x.classList.remove("on", "ready");
    x.style.setProperty("--ptr", "0px");
  };
  document.addEventListener("touchend", end, { passive: true });
  document.addEventListener("touchcancel", end, { passive: true });
})();

// Administravimo manifestas ir spalvos (kai į /admin ateinama iš parduotuvės be perkrovimo); išėjus - kaip buvo
const ADM_HEAD = [
  ['link[rel="manifest"]', "href", "manifest.admin.webmanifest"],
  ['meta[name="apple-mobile-web-app-title"]', "content", "Vaidore Admin"],
  ['meta[name="theme-color"]', "content", "#F2F2F7"]
];
function syncAdminHead(on) {
  for (const [q, at, v] of ADM_HEAD) {
    const n = document.head.querySelector(q);
    if (!n) continue;
    if (on) {
      if (n.dataset.shop == null) n.dataset.shop = n.getAttribute(at) || "";
      n.setAttribute(at, v);
    } else if (n.dataset.shop != null) {
      n.setAttribute(at, n.dataset.shop);
      delete n.dataset.shop;
    }
  }
}
new MutationObserver(() => syncAdminHead(document.documentElement.classList.contains("isAdmin"))).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
syncAdminHead(document.documentElement.classList.contains("isAdmin"));
