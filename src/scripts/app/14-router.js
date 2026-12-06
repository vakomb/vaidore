// 14 - maršrutai (tikri adresai, History API): „“ (Pradžia), kvepalai, moterims, vyrams, unisex, meginukai,
// kategorija/<id>, kvepalai/<id>, visos-prekes, bestselleriai, nuolaidos, krepselis, megstami, paskyra, admin, pagalba, apie-mus,
// atsiliepimai, verslui, naujienlaiskis (atsisakymas), testas, rinkinys; v36 - rinkiniai, rinkiniai/<kvapas>, originalai,
// kambariu-gidas (31-discover.js; v40 - originalai ir kambariu-gidas nukreipiami į rinkiniai). Be kvepalų (PERF - 03-catalog.js) kvepalų adresai nukreipiami į atitinkamus puslapius.
// Kiekvienam adresui build-site.mjs sukuria statinį HTML (paieškos sistemoms); nežinomus adresus aptarnauja 404.html -
// ta pati programėlė, kuri pati nusprendžia, ką rodyti (pvz. naujas kvapas, pridėtas administravimo skydelyje).
// Seni adresai #/… (iki v3) nukreipiami į naujus.
const ui = { view: null, path: null };
const STATIC_PAGES = new Set(["salygos", "privatumas", "aciu"]);
const OLD_HASH = { "#/": "", "#/katalogas": "kvepalai", "#/megstami": "megstami", "#/krepselis": "krepselis", "#/info": "pagalba", "#/testas": "testas", "#/rinkinys": "rinkinys" };

// Vidinis (lietuviškas) kelias: anglų versijoje „en/perfumes/rasa“ → „kvepalai/rasa“ (v33)
function currentPath() {
  const p = pathRel().replace(/\.html$/, "").replace(/\/+$/, "").replace(/^index$/, "");
  // v71: rinkos numatytoji kalba - be priešdėlio („candles/x“ vaidore.com), kita - su („lt/zvakes/x“)
  return pubToRel(p).replace(/[?#].*$/, "");
}
function matchRoute(path) {
  if (path === "") return { view: "home" };
  if (TYPE.has(path) || ["visos-prekes", "moterims", "vyrams", "unisex", "meginukai", "bestselleriai", "nuolaidos"].includes(path)) return { view: "shop", base: path };
  let m = path.match(/^kategorija\/([a-z0-9-]+)$/);
  if (m) return CATEGORY.get(m[1]) ? { view: "shop", base: path } : { view: "404" };
  // Prekė: <tipas>/<id> (kvepalai/rasa, difuzoriai/…); senas adresas su kitu tipu - pataisomas (renderProduct)
  m = path.match(/^([a-z-]+)\/([a-z0-9-]+)$/);
  if (m && TYPE.has(m[1])) return { view: "product", id: m[2] };
  if (path === "krepselis") return { view: "cart" };
  if (path === "megstami") return { view: "fav" };
  if (path === "paskyra" || path.startsWith("paskyra/")) return { view: "account", sub: path.split("/")[1] || "" };
  if (path === "admin" || path.startsWith("admin/")) return { view: "admin", sub: path.slice(6) };
  if (["pagalba", "apie-mus", "atsiliepimai", "verslui", "naujienlaiskis"].includes(path)) return { view: "info", kind: path };
  if (path === "testas" || path === "rinkinys") return { view: "home", open: path };
  // v36/v40: kvapo rinkiniai (31-discover.js); „Pagal originalą“ ir „Kambarių gidas“ (v36) - nukreipiami į rinkinius
  if (path === "rinkiniai") return { view: "info", kind: path };
  // v76: kvapų gidas (44-guide.js)
  if (path === "kvapu-gidas") return { view: "info", kind: path };
  m = path.match(/^rinkiniai\/([a-z0-9-]+)$/);
  if (m) return SCENT_SETS().has(m[1]) ? { view: "info", kind: "rinkinys1", id: m[1] } : { view: "404" };
  return { view: "404" };
}
function showView(name) {
  $$(".view").forEach(v => v.classList.toggle("active", v.dataset.view === name));
  ui.view = name;
  const v = $(`.view[data-view="${name}"]`);
  if (!v) return;
  // v56: „Peržiūrėti viską“ brūkšnys - iš naujo kiekvieną kartą atidarius puslapį (iOS Safari po paslėpto rodinio
  // animacijos nepaleisdavo - brūkšnys stovėdavo kairėje); keičiamas animacijos vardas - naršyklė ją paleidžia iš naujo
  v.dataset.sweep = v.dataset.sweep === "a" ? "b" : "a";
  // v63: paantraštės matuojamos po naršyklės išdėstymo (measure) - nebereikia requestAnimationFrame
  fitBandLines(v);
  fitInspLines(v);
}
const TITLES = { home: null, cart: t("cart.title"), fav: t("fav.title"), account: t("acc.title"), admin: "Administravimas", 404: t("nf.title") };
function route({ restoreY = null } = {}) {
  const path = currentPath();
  const params = urlParams();
  // v36: be kvepalų - seni kvepalų adresai nukreipiami (paieška ir filtrai išlieka)
  const moved = { originalai: "rinkiniai", "kambariu-gidas": "rinkiniai", ...(!PERF && { kvepalai: "visos-prekes", meginukai: "rinkiniai", testas: "rinkiniai", rinkinys: "rinkiniai" }) }[path];
  if (moved) {
    const qs = path === "kvepalai" ? params.toString() : "";
    return navigate(moved + (qs ? `?${qs}` : ""), { replace: true });
  }
  let r = matchRoute(path);
  if (r.view === "product" && !renderProduct(r.id, params)) r = { view: "404" };
  // 404.html - vienas abiem kalboms (GitHub Pages): tekstai kalba nustatomi čia
  if (r.view === "404") [["nfTitle", "nf.title"], ["nfText", "nf.text"], ["nfBtn", "cart.continue"]].forEach(([id, k]) => document.getElementById(id) && (document.getElementById(id).textContent = t(k)));
  ui.path = path;
  if (r.view === "shop") {
    shopFromRoute(r.base, params);
    renderShop();
    document.title = `${shopTitle()} | ${SET.shop}`;
  }
  if (r.view === "home") renderHome();
  if (r.view === "cart") renderCart();
  if (r.view === "fav") renderFav();
  if (r.view === "info") renderInfo(r.kind, urlHash(), r.id);
  if (r.view === "account") renderAccount(r.sub);
  if (r.view === "admin") openAdmin(r.sub);
  if (r.view !== "admin") document.documentElement.classList.remove("isAdmin");
  showView(r.view);
  if (TITLES[r.view] !== undefined) document.title = TITLES[r.view] ? `${TITLES[r.view]} | ${SET.shop}` : t(PERF ? "meta.homeTitle" : "meta.homeTitleH", { shop: SET.shop });
  updateNavCurrent(path);
  updateLangSwitch();
  // v66: slinkimas atkuriamas tame pačiame kadre (be tarpinio kadro puslapio viršuje); turinys dar žemesnis - dar kartą kitame kadre
  if (restoreY != null) {
    window.scrollTo(0, restoreY);
    if (window.scrollY < restoreY - 2) requestAnimationFrame(() => window.scrollTo(0, restoreY));
  }
  if (r.open === "testas") openQuiz();
  if (r.open === "rinkinys") openDiscovery();
}
// navigate("kvepalai/rasa") - be puslapio perkrovimo; replace - be naujo įrašo istorijoje
function navigate(path, { replace = false, keepScroll = false } = {}) {
  const url = absUrl(path);
  history.replaceState({ ...(history.state || {}), y: window.scrollY }, "", location.href);
  const fromOverlay = !!overlay.kind && overlay.pushed;
  if (overlay.kind) hideOverlayNow();
  overlay.pushed = false;
  if (url === location.href && !fromOverlay) return;
  history[replace || fromOverlay ? "replaceState" : "pushState"]({ y: 0 }, "", url);
  route();
  if (!keepScroll) {
    const hash = new URL(url).hash;
    if (!hash) window.scrollTo(0, 0);
    $("#main").focus({ preventScroll: true });
  }
}
window.addEventListener("popstate", e => {
  if (overlay.kind) return finishOverlay();
  if (e.state?.vdOverlay) return history.back(); // atgal per jau uždaryto lango įrašą
  route({ restoreY: e.state?.y ?? 0 });
});
// Vidinės nuorodos su data-nav - be perkrovimo (naujame skirtuke - įprastai)
document.addEventListener("click", e => {
  const a = e.target instanceof Element && e.target.closest("a[data-nav]");
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === "_blank") return;
  const url = new URL(a.href);
  if (url.origin !== location.origin || !url.pathname.startsWith(BASE_PATH)) return;
  let rel = url.pathname.slice(BASE_PATH.length) + url.search + url.hash;
  // Kitos kalbos puslapis (ir administravimas iš anglų versijos) - įprastas perėjimas: kitas žodynas (v33)
  // v71: administravimas - atskiras puslapis (be rinkos); iš parduotuvės - įprastas perėjimas
  const ltOnly = /^admin(\/|$)/.test(rel);
  if (langOfRel(rel) !== LANG || (ltOnly && (MARKET.code || LANG !== "lt")) || a.hasAttribute("data-lang-link")) return;
  rel = pubToRel(rel);
  if (STATIC_PAGES.has(rel.replace(/[?#].*$/, ""))) return;
  e.preventDefault();
  navigate(rel);
});
function renderFav() {
  const list = PRODUCTS.filter(p => state.fav.has(p.id));
  $("#favSub").textContent = list.length ? tn("fav.count", list.length) : "";
  $("#favGrid").innerHTML = list.length
    ? list.map(p => cardHTML(p)).join("")
    : `<div class="empty" style="grid-column:1/-1"><svg viewBox="0 0 84 84" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><path d="M42 68S16 53 16 34a13.5 13.5 0 0 1 26-5 13.5 13.5 0 0 1 26 5c0 19-26 34-26 34z"/></svg><h3>${t("fav.empty")}</h3><p>${t(auth.user ? "fav.emptyText" : "fav.emptyTextGuest")}${
        ""
      }</p><a class="btn primary" href="${shopHome()}" data-nav>${t("fav.toCatalog")}</a></div>`;
}
function updateBadges() {
  const n = cartCount();
  $$('[data-badge="cart"]').forEach(b => {
    const was = b.textContent;
    b.hidden = !n;
    b.textContent = n > 99 ? "99+" : String(n);
    // v63: animacija iš naujo be priverstinio perskaičiavimo (replayClass, 01-util.js)
    if (n && was !== b.textContent) replayClass(b, "bump");
  });
  const f = state.fav.size;
  $$('[data-badge="fav"]').forEach(b => {
    b.hidden = !f;
    b.textContent = String(f);
  });
  // v50: mygtuko „Į mėgstamus“ prekės puslapyje nebėra (v48) - mėgstamų nuoroda rodoma tik turint pažymėtų
  $$(".favBtn").forEach(a => (a.hidden = !f));
  $("#cartBtn").setAttribute("aria-label", n ? `${t("cart.title")}, ${tn("shop.count.items", n)}` : t("cart.title"));
}
// Seni #/… adresai → nauji (vieną kartą paleidžiant)
function redirectOldHash() {
  const h = location.hash;
  if (!h.startsWith("#/")) return;
  const m = h.match(/^#\/kvepalai\/([a-z0-9-]+)/);
  const to = m ? `kvepalai/${m[1]}` : OLD_HASH[h];
  if (to != null) history.replaceState(null, "", absUrl(to));
}
