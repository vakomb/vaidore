// 99 - paleidimas (visada paskutinis: visų 01-98 failų reikšmės jau paruoštos): prisijungimo grįžimas, katalogo kopija,
// header'is, poraštė, klausytojai, maršrutas, šviežias katalogas ir paskyra iš duomenų bazės, PWA (service worker).
function boot() {
  // v38 (SEO): statinis turinys paieškos robotams (tools/build-site.mjs) - programėlė puslapį piešia pati
  document.getElementById("ssr")?.remove();
  history.scrollRestoration = "manual";
  handleAuthRedirect();
  redirectOldHash();
  useCachedCatalog();
  state.cart = sanitizeCart(state.cart);
  hydrateIcons();
  bindHeader();
  renderFooter();
  growthBoot(); // v71: augimo įrankiai - matavimas, slapukų sutikimas (42-growth.js)
  bindShop();
  bindProduct();
  bindOverlays();
  bindCart();
  bindPay();
  updateBadges();
  renderHeaderAccount();
  onChange(what => {
    updateBadges();
    if ((what === "cart" || what === "ship" || what === "gift" || what === "promo") && ui.view === "cart") renderCart();
    if ((what === "cart" || what === "promo") && overlay.kind === "mini") renderMini();
    if (what === "fav") {
      syncHearts();
      if (ui.view === "fav") renderFav();
    }
    if (what === "auth") renderHeaderAccount();
    if (what === "catalog") {
      renderHeaderNav();
      renderFooter();
      renderTopNote();
      // Paskyra (įvedamos formos) ir administravimas katalogo nenaudoja - jų nepersipiešiame, kad nedingtų įvesti duomenys
      if (ui.view !== "admin" && ui.view !== "account") route({ restoreY: window.scrollY });
    }
  });
  route();
  document.documentElement.classList.add("ready");
  bindMarket(); // v71: pasiūlymas pereiti į savo šalies parduotuvę, peržiūros juosta (43-market.js)
  // Duomenų bazė - po pirmo vaizdo (nestabdo puslapio)
  if (SB) {
    const later = window.requestIdleCallback || (fn => setTimeout(fn, 200));
    later(() => {
      if (auth.session) loadMe().then(() => auth.isAdmin && refreshCatalog());
      refreshCatalog();
    });
  }
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
    navigator.serviceWorker.register("sw.js").catch(err => logError("sw", err));
  }
}
try {
  boot();
} catch (err) {
  logError("boot", err);
  document.documentElement.classList.add("ready");
}
